/**
 * The outbox's decision table.
 *
 * expo-sqlite cannot run under node, so the SQL itself is exercised on a device
 * (see docs/OFFLINE.md). What is tested here is the part that must never be
 * wrong: turning the server's answer into a row status. Getting it wrong either
 * marks unfinished work as done — the one thing the spec forbids outright — or
 * re-sends work that already landed.
 *
 * It imports the real module, so it cannot drift from the implementation.
 *
 * Run: node --experimental-strip-types qa/unit-outbox.mjs
 */
import { classify, matchResult } from '../src/services/outbox-rules.ts';

const out = [];
const ok = (n, c, d) => { out.push([n, c]); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${d ? '  ' + d : ''}`); };

// ── classify ───────────────────────────────────────────────────────────────
ok('a SUCCESS is done', classify({ result: 'SUCCESS' }) === 'DONE');
ok('a duplicate is DUPLICATE, not a failure — the first attempt landed',
  classify({ duplicate: true, result: 'SUCCESS' }) === 'DUPLICATE');
ok('a duplicate carrying no result code is still DUPLICATE',
  classify({ duplicate: true }) === 'DUPLICATE');

for (const code of ['NOT_FOUND', 'FORBIDDEN', 'OUT_OF_SCOPE', 'RETIRED', 'ERROR']) {
  ok(`a ${code} is FAILED and left for the worker`, classify({ result: code }) === 'FAILED');
}

// The ones that matter most: silence must never be read as success.
ok('no answer for a row is FAILED, never DONE', classify(undefined) === 'FAILED');
ok('an empty answer for a row is FAILED, never DONE', classify({}) === 'FAILED');
ok('a null result is FAILED, never DONE', classify({ result: null }) === 'FAILED');

// ── matchResult ────────────────────────────────────────────────────────────
const results = [
  { event: { clientScanId: 'a' }, result: 'SUCCESS' },
  { event: { clientScanId: 'b' }, result: 'NOT_FOUND' },
];
ok('an answer is matched by its clientScanId, not its position',
  matchResult(results, 'b', 0)?.result === 'NOT_FOUND');
ok('the id wins even when the positions are swapped',
  matchResult(results, 'a', 1)?.result === 'SUCCESS');
ok('position is the fallback when the id is not echoed back',
  matchResult([{ result: 'SUCCESS' }, { result: 'ERROR' }], 'anything', 1)?.result === 'ERROR');
ok('a short answer list gives undefined, which classify turns into FAILED',
  matchResult([{ result: 'SUCCESS' }], 'x', 3) === undefined &&
    classify(matchResult([{ result: 'SUCCESS' }], 'x', 3)) === 'FAILED');

const bad = out.filter(([, c]) => !c);
console.log(`\n${out.length - bad.length}/${out.length} passed`);
if (bad.length) console.log('failed: ' + bad.map(([n]) => n).join('; '));
process.exit(bad.length ? 1 : 0);
