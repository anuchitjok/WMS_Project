#!/usr/bin/env node
// PreToolUse guard for Bash/PowerShell by wms-* agents.
// Blocks anything that can touch the live shared database, git history, deployments,
// dependencies, or write files behind the scope guard's back.
// Usage: node "<repo>/.claude/hooks/wms-bash-guard.cjs" <agent-name>
// Exit 0 = allow, exit 2 = block. Fails closed.
'use strict';

const LIVE_DB = 'backend/.env points at the LIVE shared Supabase database';

const RULES = [
  // --- Git: history and branches belong to the user / main session
  [/\bgit\s+(push|commit|merge|rebase|reset|restore|clean|stash|cherry-pick|revert|tag|checkout|switch|am|apply|worktree|branch\s+-[dDmM])\b/i,
    'git write operations are reserved for the user (agents only read: status, diff, log, show, blame).'],
  [/\bgh\s+(pr\s+(create|merge|close|edit|comment|review)|release|workflow\s+run|repo\s+(create|delete|edit)|issue\s+(create|close|edit|comment)|api\b)/i,
    'GitHub write actions are reserved for the user.'],

  // --- Live database
  [/\bprisma\s+(db\s+(push|execute|seed|pull)|migrate)\b/i, `prisma db push/execute/seed/pull and migrate are forbidden: ${LIVE_DB}.`],
  [/\bnpm\s+run\s+(db:|seed|test:smoke|test:hardening)/i, `db:*, seed* and the smoke/hardening scripts write to data: ${LIVE_DB}.`],
  [/\b(e2e|hardening|io|rbac2?|scan|phase|enterprise)-test\.js\b|\bqc-probe\.js\b/i,
    `the legacy backend/*-test.js scripts write to the live shared DB. Use npm run test:integration (in-memory PGlite) or npx jest instead.`],
  [/\b(ts-node|node|tsx)\b[^|;&]*prisma[\\/][\w.-]+\.(ts|js)\b/i, `prisma/*.ts|js scripts (seed, reset, add-*, migrate-*) mutate data: ${LIVE_DB}.`],
  [/\b(psql|pg_dump|pg_restore)\b|\bsupabase\s+(db|link|start|stop|migration|functions)\b/i, `direct database clients are forbidden: ${LIVE_DB}.`],
  [/(supabase\.co|supabase\.com|pooler\.supabase|onrender\.com|pages\.dev)/i, 'agents must not contact production hosts (Supabase, Render, Cloudflare Pages).'],
  [/\b(start:dev|start:debug|start:prod|nest\s+start)\b|dist[\\/]src[\\/]main|\bnpm\s+(run\s+)?start\b/i,
    `starting the backend connects to the live DB (${LIVE_DB}). Ask wms-lead; the user runs servers.`],
  [/\bcurl\b[^|;&]*(\s-X\s*(POST|PUT|PATCH|DELETE)|\s--request\s+(POST|PUT|PATCH|DELETE)|\s-d\s|\s--data)|Invoke-(RestMethod|WebRequest)[^|;&]*-Method\s+(Post|Put|Patch|Delete)/i,
    `mutating HTTP calls are forbidden — a local backend writes to the live DB (${LIVE_DB}).`],

  // --- Deploy / publish
  [/\b(wrangler|vercel|netlify|flyctl|heroku)\b|\beas\s+(build|submit|update)\b|\bexpo\s+publish\b|\bdocker\s+(push|build|compose|run)\b|\bdocker-compose\b/i,
    'deploy/publish commands are forbidden for agents.'],

  // --- Dependencies
  [/\bnpm\s+(install|i|ci|add|uninstall|remove|rm|update|up|link)\b|\bnpx\s+(shadcn|expo\s+install)\b|\b(yarn|pnpm|bun)\s+(add|install|remove)\b|\bpip\s+install\b/i,
    'dependency changes need the user\'s approval (package.json/lock are protected). Report the package you need to wms-lead.'],

  // --- File system writes that would bypass the scope guard
  [/\bsed\s+-[a-z]*i|\bperl\s+-[a-z]*i|\b(Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Rename-Item|Remove-Item|Clear-Content)\b|\b(mv|cp|tee|touch|truncate|rm|rmdir|mklink|del|erase)\s|writeFileSync|appendFileSync|createWriteStream|unlinkSync|rmSync/i,
    'write/delete files only with the Edit/Write tools so the ownership guard can check them.'],
  [/\b(taskkill|Stop-Process|pkill|killall)\b|\bkill\s+-9\b/i, 'killing processes is reserved for wms-lead / the user.'],
  [/\b(chmod|chown|icacls|attrib|reg\s+(add|delete)|setx|git\s+config)\b/i, 'system or repo configuration changes are forbidden for agents.'],
];

// `prisma format` rewrites schema.prisma, so only the schema owner may run it.
const ONLY_FOR = [
  [/\bprisma\s+format\b/i, ['wms-database'], 'prisma format rewrites schema.prisma — only wms-database may run it.'],
];

// Redirection into a file (outside quotes) other than null devices / temp.
function badRedirect(cmd) {
  const unquoted = cmd.replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/'[^']*'/g, "''");
  const re = /(\d?)>>?\s*([^\s|&;<>)]+)/g;
  let m;
  while ((m = re.exec(unquoted))) {
    const target = m[2];
    if (target.startsWith('&')) continue; // 2>&1
    if (/^(\/dev\/null|\$null|nul)$/i.test(target)) continue;
    if (/(^|[\\/])(tmp|temp)([\\/]|$)|scratchpad|\$env:TEMP|\$TMPDIR|%TEMP%/i.test(target)) continue;
    return target;
  }
  return null;
}

function check(agent, command) {
  const cmd = String(command || '');
  if (!cmd.trim()) return null;
  for (const [re, allowed, why] of ONLY_FOR) {
    if (re.test(cmd) && !allowed.includes(agent)) return why;
  }
  for (const [re, why] of RULES) {
    if (re.test(cmd)) return why;
  }
  const target = badRedirect(cmd);
  if (target) return `shell redirection into "${target}" — write files with the Edit/Write tools (temp dir and /dev/null are fine).`;
  return null;
}

module.exports = { check, badRedirect };

if (require.main === module) {
  const agent = process.argv[2] || 'unknown';
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => { raw += d; });
  process.stdin.on('end', () => {
    try {
      const input = JSON.parse(raw || '{}');
      const why = check(agent, (input.tool_input || {}).command);
      if (why) {
        process.stderr.write(`[wms-bash-guard] BLOCKED for ${agent}: ${why}\n`);
        process.exit(2);
      }
      process.exit(0);
    } catch (err) {
      process.stderr.write(`[wms-bash-guard] BLOCKED: guard error (${err.message}) — failing closed.\n`);
      process.exit(2);
    }
  });
}
