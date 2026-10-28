#!/usr/bin/env node
// PreToolUse guard for Edit/Write/MultiEdit/NotebookEdit by wms-* agents.
// Usage (from agent frontmatter): node "<repo>/.claude/hooks/wms-scope-guard.cjs" <agent-name>
// Exit 0 = allow, exit 2 = block (stderr is shown to the agent). Fails closed.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const OWNERSHIP = path.join(ROOT, '.claude', 'team', 'ownership.json');

function block(msg) {
  process.stderr.write(`[wms-scope-guard] BLOCKED: ${msg}\n`);
  process.exit(2);
}

// Glob -> RegExp. Supports **, *, ?, {a,b}. Case-insensitive, forward slashes.
function globToRegex(glob) {
  let re = '';
  let i = 0;
  let inBrace = false;
  while (i < glob.length) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        // "**/" matches zero or more directories; trailing "**" matches anything.
        if (glob[i + 2] === '/') { re += '(?:.*/)?'; i += 3; continue; }
        re += '.*'; i += 2; continue;
      }
      re += '[^/]*'; i += 1; continue;
    }
    if (c === '?') { re += '[^/]'; i += 1; continue; }
    if (c === '{') { inBrace = true; re += '(?:'; i += 1; continue; }
    if (c === '}' && inBrace) { inBrace = false; re += ')'; i += 1; continue; }
    if (c === ',' && inBrace) { re += '|'; i += 1; continue; }
    re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
    i += 1;
  }
  return new RegExp(`^${re}$`, 'i');
}

const matchesAny = (rel, globs) => (globs || []).some((g) => globToRegex(g).test(rel));

function ownersOf(rel, agents) {
  return Object.entries(agents)
    .filter(([, cfg]) => matchesAny(rel, cfg.allow) && !matchesAny(rel, cfg.deny))
    .map(([name]) => name);
}

function decide(agent, input, cfg) {
  const ti = input.tool_input || {};
  let target = ti.file_path || ti.notebook_path || ti.path;
  if (!target) return null; // nothing path-shaped to check
  // Git Bash / MSYS style "/d/WMS_Project/..." -> "D:/WMS_Project/..." on Windows.
  if (process.platform === 'win32') {
    target = String(target).replace(/^\/([a-zA-Z])(\/|$)/, (_, d, s) => `${d.toUpperCase()}:${s || '/'}`);
  }

  const base = input.cwd || ROOT;
  const abs = path.resolve(base, target);
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');

  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    const tmp = path.resolve(os.tmpdir()).toLowerCase();
    if (abs.toLowerCase().startsWith(tmp)) return null; // scratch files are fine
    return `${abs} is outside the project. Agents may write only inside the repo (or the OS temp dir).`;
  }
  if (matchesAny(rel, cfg.protected)) {
    return `${rel} is a protected file (env, dependencies, build/deploy config, guardrails, legacy or reference data). Report the change you need to wms-lead; the user must approve it.`;
  }
  const me = cfg.agents[agent];
  if (!me) return `unknown agent "${agent}" — not listed in .claude/team/ownership.json.`;

  const owners = ownersOf(rel, cfg.agents);
  const ownerHint = owners.length ? `Owner: ${owners.join(', ')}.` : 'No agent owns this path.';
  if (matchesAny(rel, me.deny) || !matchesAny(rel, me.allow)) {
    return `${agent} may not write ${rel}. ${ownerHint} Stop and hand this change back to wms-lead with the exact edit you need.`;
  }
  if (matchesAny(rel, cfg.createOnly) && fs.existsSync(abs)) {
    return `${rel} already exists and is create-only (applied migrations are history). Add a new, higher-numbered file instead.`;
  }
  return null;
}

module.exports = { globToRegex, decide };

if (require.main === module) {
  const agent = process.argv[2] || 'unknown';
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => { raw += d; });
  process.stdin.on('end', () => {
    try {
      const cfg = JSON.parse(fs.readFileSync(OWNERSHIP, 'utf8'));
      const input = JSON.parse(raw || '{}');
      const reason = decide(agent, input, cfg);
      if (reason) block(reason);
      process.exit(0);
    } catch (err) {
      block(`guard error (${err.message}) — failing closed.`);
    }
  });
}
