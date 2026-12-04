/**
 * Runs every integration suite against the LOCAL QA API with ONE login.
 *
 * POST /auth/login is throttled to 5 attempts a minute per IP, so a suite that
 * signs in for itself cannot be run back to back with the others. This signs in
 * once and hands the token down through QA_TOKEN.
 *
 * The suites CONSUME seed data — they complete receipts, declare stock DOA and
 * close tasks — so reseed before a run you intend to compare:
 *
 *   cd ../backend && set -a && . ./.env.qa && set +a  *     && node -r ./pool1.qa.cjs node_modules/ts-node/dist/bin.js  *        -r tsconfig-paths/register prisma/seed-demo.ts
 *
 * Never point this at production: the suites declare DOA, raise RTV cases,
 * raise relocation requests, pack tasks and confirm handovers.
 */
import { spawnSync } from 'node:child_process';

const B = process.env.QA_API ?? 'http://127.0.0.1:3001/api';
if (!/127\.0\.0\.1|localhost/.test(B)) {
  console.error(`Refusing to run against ${B} — these suites write. Local QA API only.`);
  process.exit(2);
}

/** Signs in, waiting out the 5-per-minute throttle rather than failing on it. */
async function login(username, password) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(`${B}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (res.ok) return (await res.json()).accessToken;
    if (res.status !== 429) {
      console.error(`login as ${username} failed: http=${res.status} ${await res.text()}`);
      process.exit(2);
    }
    console.log(`login throttled (429) — waiting 20s for the window`);
    await new Promise((r) => setTimeout(r, 20_000));
  }
  console.error(`login as ${username} stayed throttled`);
  process.exit(2);
}

const accessToken = await login('admin', 'Admin@123');
const managerToken = await login('wm_manager', 'Manager@123');

const suites = [
  'integration-contracts.mjs',
  'integration-screens.mjs',
  'integration-rbac-and-writes.mjs',
  'integration-pr3.mjs',
  'integration-scan.mjs',
];
let failed = 0;
let total = suites.length + 1;

// The outbox decision table needs no server. --experimental-strip-types lets
// node import the TypeScript module directly, so the test cannot drift from it.
console.log('\n===== unit-outbox.mjs');
if (spawnSync(process.execPath, ['--experimental-strip-types', 'qa/unit-outbox.mjs'], { stdio: 'inherit' }).status !== 0) {
  failed++;
}

for (const s of suites) {
  console.log(`\n===== ${s}`);
  const r = spawnSync(process.execPath, [`qa/${s}`], {
    stdio: 'inherit',
    env: { ...process.env, QA_TOKEN: accessToken, QA_TOKEN_MANAGER: managerToken },
  });
  if (r.status !== 0) failed++;
}
console.log(`\n${total - failed}/${total} suites green`);
process.exit(failed ? 1 : 0);
