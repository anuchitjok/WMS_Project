#!/usr/bin/env node
/**
 * Design-system guard. Zero dependencies, same shape as check-i18n.mjs.
 *
 * Without a guard the codebase drifts back: the audit found 5,991 raw palette
 * classes against 239 token uses, in a project that already had a complete
 * token sheet. This script makes that regression a build failure.
 *
 * Run: npm run check:design
 */
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.join(process.cwd(), 'src');
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    // Test files are skipped: they are not UI. utils.test.ts deliberately feeds
    // cn() raw palette classes like text-red-500 to prove that ordinary
    // tailwind-merge still works, and those fixtures are the point of the test,
    // not a design-system violation.
    else if (/\.(tsx|ts)$/.test(e.name) && !/\.test\.(tsx|ts)$/.test(e.name)) files.push(p);
  }
})(SRC);

const PALETTE =
  '(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)';

/** rule: { id, re, message, level, allow?: (rel) => boolean } */
const RULES = [
  {
    id: 'raw-palette-class',
    re: new RegExp(`\\b(?:bg|text|border|ring|divide|fill|stroke|from|to|via|outline|decoration|shadow|accent|caret)-${PALETTE}-\\d{2,3}\\b`, 'g'),
    message: 'Raw Tailwind palette class. Use a semantic token (WMS-DESIGN-SYSTEM.md §2).',
    level: 'error',
  },
  {
    // The P5 codemod rewrote `py-2` inside `py-2.5` and left `py-cell.5`, a
    // class Tailwind never generates - 64 table cells across 11 files rendered
    // with no vertical padding, and nothing caught it: tsc does not read class
    // strings, the build does not validate them, and this guard only looked for
    // classes that were banned, not for ones that do not exist.
    id: 'malformed-token-class',
    re: /\b(?:py-cell|px-cell|h-control(?:-sm|-lg)?|h-row|text-label|text-body)\.[0-9]/g,
    message: 'Design-token utility with a fractional suffix. No such class exists, so it applies nothing.',
    level: 'error',
  },
  {
    id: 'raw-white-surface',
    re: /\bbg-white\b/g,
    message: 'Use bg-card for surfaces (identical colour, themeable).',
    level: 'error',
  },
  {
    id: 'unstyled-table-header',
    re: /<thead(?![^>]*(?:table-head|THEAD))[^>]*>/g,
    message:
      'Table header must carry the one header treatment: className="table-head" (globals.css) or the THEAD constant.',
    level: 'error',
    allow: (rel) => rel.startsWith('components/ui/'),
  },
  {
    id: 'local-status-colour-map',
    re: /^\s*[A-Za-z_]+:\s*'[^']*\b(?:bg|text)-(?:accent|primary|danger|warning|info|success)[-\w]*\s+[^']*',?\s*$/gm,
    message:
      'Status colour belongs in lib/status.ts. Use statusClasses(value) or <StatusBadge>, not a per-file map.',
    level: 'warn',
    allow: (rel) => rel === 'lib/status.ts' || rel.startsWith('components/ui/'),
  },
  {
    id: 'arbitrary-font-size',
    re: /\btext-\[\d+px\]/g,
    message: 'Arbitrary font size. Use the type scale: text-xs | text-sm | text-base | text-lg | text-xl | text-2xl.',
    level: 'error', // owned by P5 (type scale)
  },
  {
    id: 'native-confirm',
    re: /\bwindow\.(confirm|alert|prompt)\s*\(/g,
    message: 'Native dialog breaks out of the app and cannot be translated. Use <ConfirmDialog>.',
    level: 'error', // owned by P3 (feedback)
  },
  {
    id: 'hardcoded-dialog-copy',
    re: /\b(?:window\.confirm|window\.alert)\s*\(\s*['"`][A-Z]/g,
    message: 'Hardcoded English in a dialog. Use the i18n catalogue.',
    level: 'error',
  },
  {
    id: 'dark-variant',
    re: /\bdark:[a-z-]+/g,
    message: 'Dark mode was removed (no ThemeProvider exists). Remove the dark: variant.',
    level: 'warn',
    allow: (rel) => rel.startsWith('components/ui/'),
  },
];

// A CSS @import of a package is invisible to any scan that reads JS/TS imports.
// Removing `shadcn` on the strength of "0 imports" passed every local check and
// broke the CI build, because globals.css imports its stylesheet and node_modules
// still held the package locally. A fresh install is the only thing that fails.
// This rule makes that a build failure here instead.
const declared = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
    return new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]);
  } catch {
    return null;
  }
})();

const cssImportProblems = [];
if (declared) {
  const cssFiles = [];
  (function walkCss(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p2 = path.join(d, e.name);
      if (e.isDirectory()) walkCss(p2);
      else if (e.name.endsWith('.css')) cssFiles.push(p2);
    }
  })(SRC);
  for (const file of cssFiles) {
    const rel = path.relative(SRC, file).replace(/\\/g, '/');
    fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      const m = /@import\s+["']([^"']+)["']/.exec(line);
      if (!m) return;
      const spec = m[1];
      if (spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('url(')) return;
      const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
      if (!declared.has(name)) cssImportProblems.push({ rel, line: i + 1, spec, name });
    });
  }
}

// `files` is .ts/.tsx only, but @apply means a stylesheet can carry a utility
// class too. Run the malformed-token rule - and only that one - over CSS as
// well, so there is no file in src/ where `py-cell.5` could hide.
const cssClassProblems = [];
{
  const cssFiles2 = [];
  (function walkCss2(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p3 = path.join(d, e.name);
      if (e.isDirectory()) walkCss2(p3);
      else if (e.name.endsWith('.css')) cssFiles2.push(p3);
    }
  })(SRC);
  const rule = RULES.find((r) => r.id === 'malformed-token-class');
  for (const file of cssFiles2) {
    const rel = path.relative(SRC, file).replace(/\\/g, '/');
    fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      rule.re.lastIndex = 0;
      let m;
      while ((m = rule.re.exec(line))) cssClassProblems.push({ rel, line: i + 1, match: m[0] });
    });
  }
}

const results = [];
for (const file of files) {
  const rel = path.relative(SRC, file).replace(/\\/g, '/');
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');
  for (const rule of RULES) {
    if (rule.allow?.(rel)) continue;
    lines.forEach((line, i) => {
      // skip comment-only lines so documentation can mention the banned token
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      rule.re.lastIndex = 0;
      let m;
      while ((m = rule.re.exec(line))) {
        results.push({ rule, rel, line: i + 1, match: m[0] });
      }
    });
  }
}

const errors = results.filter((r) => r.rule.level === 'error');
const warns = results.filter((r) => r.rule.level === 'warn');

const byRule = (list) => {
  const m = new Map();
  for (const r of list) m.set(r.rule.id, [...(m.get(r.rule.id) ?? []), r]);
  return m;
};

for (const [id, list] of byRule(warns)) {
  console.log(`\n  warn  ${id} — ${list[0].rule.message}`);
  console.log(`        ${list.length} occurrence(s)`);
}

for (const p of cssClassProblems) {
  console.log(`\n  error malformed-token-class — ${p.rel}:${p.line} uses "${p.match}", which generates no CSS.`);
}

for (const p of cssImportProblems) {
  console.log(`\n  error css-import-not-declared — ${p.rel}:${p.line} imports "${p.spec}" but "${p.name}" is not in package.json.`);
  console.log('        It builds here only because node_modules still has it; a clean install will fail.');
}

if (errors.length === 0 && cssImportProblems.length === 0 && cssClassProblems.length === 0) {
  console.log(`\n  design-system check passed — ${files.length + 2} files, 0 errors${warns.length ? `, ${warns.length} warning(s)` : ''}\n`);
  process.exit(0);
}

for (const [id, list] of byRule(errors)) {
  console.error(`\n  error  ${id} — ${list[0].rule.message}`);
  for (const r of list.slice(0, 20)) console.error(`         src/${r.rel}:${r.line}  ${r.match}`);
  if (list.length > 20) console.error(`         … and ${list.length - 20} more`);
}
console.error(`\n  design-system check FAILED — ${errors.length + cssImportProblems.length + cssClassProblems.length} error(s) in ${files.length} files\n`);
process.exit(1);
