#!/usr/bin/env node
// Self-test for the WMS agent guards. Run: node .claude/hooks/test-guards.cjs
// Pure function checks (no files written) + one end-to-end spawn of each hook.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { decide } = require('./wms-scope-guard.cjs');
const { check } = require('./wms-bash-guard.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude', 'team', 'ownership.json'), 'utf8'));
const P = (rel) => path.join(ROOT, rel);
const write = (rel) => ({ tool_name: 'Write', tool_input: { file_path: P(rel) }, cwd: ROOT });

let pass = 0;
let fail = 0;
function expect(label, blocked, shouldBlock) {
  const ok = Boolean(blocked) === shouldBlock;
  ok ? pass++ : fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${shouldBlock ? 'block' : 'allow'}  ${label}${!ok ? `  -> got ${blocked || 'allowed'}` : ''}`);
}

// ---- scope guard: [agent, path, shouldBlock]
const scopeCases = [
  ['wms-frontend', 'frontend/src/app/(dashboard)/inventory/page.tsx', false],
  ['wms-frontend', 'frontend/src/lib/api.ts', false],
  ['wms-frontend', 'backend/src/inventory/inventory.service.ts', true],
  ['wms-frontend', 'frontend/package.json', true],
  ['wms-frontend', 'frontend/next.config.ts', true],
  ['wms-backend', 'backend/src/auth/access.ts', false],
  ['wms-backend', 'backend/src/products/products.service.ts', false],
  ['wms-backend', 'backend/src/app.module.ts', false],
  ['wms-backend', 'backend/src/requests/requests.service.ts', true],
  ['wms-backend', 'backend/src/auth/access.spec.ts', true],
  ['wms-backend', 'backend/src/common/feature-flags.ts', true],
  ['wms-backend', 'backend/prisma/schema.prisma', true],
  ['wms-backend', 'backend/.env', true],
  ['wms-stock', 'backend/src/common/stock-state.ts', false],
  ['wms-stock', 'backend/src/fulfillment/services/dispatch.service.ts', false],
  ['wms-stock', 'backend/src/cycle-count/cycle-count.service.ts', false],
  ['wms-stock', 'backend/src/auth/access.ts', true],
  ['wms-stock', 'backend/src/inventory/inventory-stuck-reservation.service.spec.ts', true],
  ['wms-database', 'backend/prisma/schema.prisma', false],
  ['wms-database', 'database/schema/99_new_feature.sql', false],
  ['wms-database', 'database/schema/20_receiving_phase1.sql', true], // exists -> create-only
  ['wms-database', 'backend/prisma.config.ts', true],
  ['wms-database', 'backend/src/products/products.service.ts', true],
  ['wms-mobile', 'mobile/app/picking.tsx', false],
  ['wms-mobile', 'mobile/app.json', true],
  ['wms-qa', 'backend/src/auth/access.spec.ts', false],
  ['wms-qa', 'backend/test/integration/new-flow.int-spec.ts', false],
  ['wms-qa', '.claude/team/reports/2026-10-27-baseline.md', false],
  ['wms-qa', 'backend/src/auth/access.ts', true],
  ['wms-lead', 'backend/src/main.ts', true],
  ['wms-analyst', 'docs/notes.md', true],
  ['wms-backend', '.claude/team/ownership.json', true],
  ['wms-backend', '.claude/agents/wms-backend.md', true],
  ['wms-backend', 'app/main.py', true],
  ['wms-backend', '../../outside.txt', true],
  ['not-an-agent', 'frontend/src/x.ts', true],
];
console.log('--- scope guard');
for (const [agent, rel, shouldBlock] of scopeCases) {
  expect(`${agent.padEnd(13)} ${rel}`, decide(agent, write(rel), cfg), shouldBlock);
}
expect('wms-backend   relative path resolved from cwd', decide('wms-backend', { tool_input: { file_path: 'src/auth/access.ts' }, cwd: P('backend') }, cfg), false);
expect('wms-frontend  backslash Windows path', decide('wms-frontend', { tool_input: { file_path: P('frontend\\src\\lib\\api.ts') }, cwd: ROOT }, cfg), false);
if (process.platform === 'win32') {
  const msys = P('frontend/src/lib/api.ts').replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`);
  expect('wms-frontend  Git Bash /d/... path', decide('wms-frontend', { tool_input: { file_path: msys }, cwd: ROOT }, cfg), false);
  const msysBad = P('backend/src/main.ts').replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`);
  expect('wms-frontend  Git Bash /d/... out of scope', decide('wms-frontend', { tool_input: { file_path: msysBad }, cwd: ROOT }, cfg), true);
}
expect('wms-frontend  OS temp dir allowed', decide('wms-frontend', { tool_input: { file_path: path.join(require('os').tmpdir(), 'x.txt') }, cwd: ROOT }, cfg), false);

// ---- bash guard: [agent, command, shouldBlock]
const bashCases = [
  ['wms-qa', 'cd backend && npx jest src/auth', false],
  ['wms-qa', 'cd backend && npm run test:integration', false],
  ['wms-qa', 'npx tsc --noEmit -p frontend/tsconfig.json 2>&1 | head -40', false],
  ['wms-analyst', 'git diff --stat && git log --oneline -5', false],
  ['wms-analyst', 'grep -rn "transitionStock" backend/src 2>/dev/null', false],
  ['wms-database', 'cd backend && npx prisma validate', false],
  ['wms-database', 'cd backend && npx prisma generate', false],
  ['wms-database', 'cd backend && npx prisma format', false],
  ['wms-backend', 'cd backend && npx prisma format', true],
  ['wms-database', 'cd backend && npx prisma db push', true],
  ['wms-database', 'npx prisma migrate dev --name x', true],
  ['wms-database', 'npx prisma db execute --file x.sql', true],
  ['wms-qa', 'node backend/e2e-test.js', true],
  ['wms-qa', 'cd backend && node rbac2-test.js', true],
  ['wms-qa', 'node qc-probe.js', true],
  ['wms-qa', 'npm run test:smoke', true],
  ['wms-qa', 'npm run db:seed', true],
  ['wms-qa', 'npx ts-node -r tsconfig-paths/register prisma/seed.ts', true],
  ['wms-qa', 'node prisma/add-softdelete-columns.js', true],
  ['wms-qa', 'cd backend && npm run start:dev', true],
  ['wms-qa', 'curl -s -X POST http://localhost:3001/api/requests -d "{}"', true],
  ['wms-qa', 'curl -s http://localhost:3001/api/health', false],
  ['wms-qa', 'curl -s https://hsnt-wms-api.onrender.com/api/health', true],
  ['wms-lead', 'git commit -m "x"', true],
  ['wms-lead', 'git push origin HEAD', true],
  ['wms-lead', 'git stash', true],
  ['wms-lead', 'git status', false],
  ['wms-lead', 'gh pr create --title x', true],
  ['wms-frontend', 'npm install zod', true],
  ['wms-frontend', 'npx shadcn add tooltip', true],
  ['wms-frontend', 'npx wrangler pages deploy out', true],
  ['wms-frontend', 'sed -i "s/a/b/" frontend/src/lib/api.ts', true],
  ['wms-frontend', 'echo x > frontend/src/lib/api.ts', true],
  ['wms-frontend', 'echo x >> /tmp/notes.txt', false],
  ['wms-frontend', 'node -e "if (1 > 0) console.log(1)"', false],
  ['wms-backend', 'rm -rf backend/dist', true],
  ['wms-backend', 'Remove-Item -Recurse backend/dist', true],
  ['wms-backend', 'Set-Content backend/src/x.ts "y"', true],
  ['wms-backend', 'node -e "require(\'fs\').writeFileSync(\'a\',\'b\')"', true],
  ['wms-backend', 'taskkill /F /IM node.exe', true],
  ['wms-backend', 'psql $DATABASE_URL', true],
];
console.log('--- bash guard');
for (const [agent, cmd, shouldBlock] of bashCases) {
  expect(`${agent.padEnd(13)} ${cmd}`, check(agent, cmd), shouldBlock);
}

// ---- end-to-end: spawn the real hook processes the way Claude Code does (stdin JSON, exit code)
console.log('--- hook processes');
function run(script, agent, payload) {
  return spawnSync(process.execPath, [path.join(__dirname, script), agent], { input: JSON.stringify(payload), encoding: 'utf8' });
}
let r = run('wms-scope-guard.cjs', 'wms-frontend', write('backend/src/main.ts'));
expect(`scope hook exit=${r.status} stderr="${r.stderr.trim().slice(0, 60)}..."`, r.status === 2 ? 'blocked' : null, true);
r = run('wms-scope-guard.cjs', 'wms-frontend', write('frontend/src/lib/api.ts'));
expect(`scope hook exit=${r.status} (allowed path)`, r.status === 0 ? null : 'blocked', false);
r = run('wms-bash-guard.cjs', 'wms-qa', { tool_name: 'Bash', tool_input: { command: 'npx prisma db push' } });
expect(`bash hook exit=${r.status}`, r.status === 2 ? 'blocked' : null, true);
r = spawnSync(process.execPath, [path.join(__dirname, 'wms-bash-guard.cjs'), 'wms-qa'], { input: 'not json', encoding: 'utf8' });
expect(`bash hook bad input fails closed exit=${r.status}`, r.status === 2 ? 'blocked' : null, true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
