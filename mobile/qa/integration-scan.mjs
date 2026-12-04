/**
 * The scan contracts PR 4 is built on, against the LOCAL QA API.
 *
 *   POST /scan/validate      parse + resolve, no write
 *   GET  /barcode/resolve/:r the same answer as a GET
 *   POST /scan               a workflow scan — 200 WITH A RESULT CODE even when
 *                            it refuses, which is the contract the UI reads
 *   POST /scan/batch         offline replay, idempotent per clientScanId
 *   GET  /scan/history
 *
 * Never point this at production: PICK scans move stock.
 */
const B = 'http://127.0.0.1:3001/api';
let token = process.env.QA_TOKEN ?? '';
async function call(method, path, body) {
  const res = await fetch(B + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const t = await res.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; }
  return { status: res.status, data: d };
}
const out = [];
const ok = (n, c, d) => { out.push([n, c]); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${d ? '  ' + d : ''}`); };
const id = () => `qa-${Math.random().toString(16).slice(2)}${Date.now().toString(16)}`;

if (!token) {
  const r = await call('POST', '/auth/login', { username: 'admin', password: 'Admin@123' });
  token = r.data?.accessToken ?? '';
  ok('login', !!token, `http=${r.status}`);
} else {
  ok('login (token supplied by the runner)', true);
}

// ── validate: the parser's own vocabulary ──────────────────────────────────
const inv = await call('GET', '/inventory?limit=200');
const rows = inv.data?.data ?? [];
const serialRow = rows.find((r) => r.serialNumber);
const productCode = rows[0]?.product?.code;

const plain = await call('POST', '/scan/validate', { rawValue: productCode });
ok('validate: a bare product code resolves to the product',
  plain.status === 201 || plain.status === 200,
  `${productCode} -> ${plain.data?.entityType} found=${plain.data?.found}`);
ok('validate: it answers { parsed, found, entityType, entity }',
  !!plain.data?.parsed && 'found' in (plain.data ?? {}) && 'entityType' in (plain.data ?? {}),
  `symbology=${plain.data?.parsed?.symbology} type=${plain.data?.parsed?.type}`);

const canonical = await call('POST', '/scan/validate', { rawValue: `SKU|${productCode}` });
ok('validate: the canonical SKU| prefix is read as a product',
  canonical.data?.parsed?.type === 'product' && canonical.data?.found === true,
  `type=${canonical.data?.parsed?.type} symbology=${canonical.data?.parsed?.symbology}`);

if (serialRow) {
  const bySerial = await call('POST', '/scan/validate', { rawValue: serialRow.serialNumber });
  ok('validate: a serial resolves to its stock row',
    bySerial.data?.entityType === 'stockItem' && bySerial.data?.entity?.id === serialRow.id,
    `${serialRow.serialNumber} -> ${bySerial.data?.entity?.id === serialRow.id ? 'same row' : 'other'}`);
  const gs1 = await call('POST', '/scan/validate', { rawValue: `(01)09506000134352(21)${serialRow.serialNumber}` });
  ok('validate: GS1 application identifiers are parsed, serial preferred',
    gs1.data?.parsed?.symbology === 'GS1' && gs1.data?.parsed?.gs1?.serial === serialRow.serialNumber,
    `gtin=${gs1.data?.parsed?.gs1?.gtin} serial=${gs1.data?.parsed?.gs1?.serial}`);
}

const nothing = await call('POST', '/scan/validate', { rawValue: '__NO_SUCH_LABEL__' });
ok('validate: an unknown code is found:false, not an error',
  (nothing.status === 200 || nothing.status === 201) && nothing.data?.found === false,
  `http=${nothing.status} entityType=${nothing.data?.entityType}`);

const viaGet = await call('GET', `/barcode/resolve/${encodeURIComponent(productCode)}`);
ok('resolve (GET) agrees with validate (POST)',
  viaGet.status === 200 && viaGet.data?.entityType === plain.data?.entityType,
  `${viaGet.data?.entityType}`);

// ── scan: refusals arrive as 200 with a result code ───────────────────────
const retired = await call('POST', '/scan', {
  workflow: 'COUNT', rawValue: productCode, clientScanId: id(), context: { sessionId: 'x' },
});
ok('scan: a retired workflow answers 200 RETIRED, not 410',
  (retired.status === 200 || retired.status === 201) && retired.data?.result === 'RETIRED',
  `http=${retired.status} result=${retired.data?.result}`);

const missing = await call('POST', '/scan', { workflow: 'LOOKUP', rawValue: '__NO_SUCH_LABEL__', clientScanId: id() });
ok('scan: an unknown code answers 200 NOT_FOUND',
  (missing.status === 200 || missing.status === 201) && missing.data?.result === 'NOT_FOUND',
  `result=${missing.data?.result}`);

const lookupId = id();
const look = await call('POST', '/scan', { workflow: 'LOOKUP', rawValue: productCode, clientScanId: lookupId, deviceId: 'qa-device' });
ok('scan: LOOKUP succeeds and writes a ScanEvent',
  look.data?.result === 'SUCCESS' && !!look.data?.event?.id,
  `event=${look.data?.event?.id} workflow=${look.data?.event?.workflow}`);

// Idempotency: the SAME clientScanId must not be applied twice.
const replay = await call('POST', '/scan', { workflow: 'LOOKUP', rawValue: productCode, clientScanId: lookupId });
ok('scan: replaying one clientScanId returns duplicate, applying nothing',
  replay.data?.duplicate === true && replay.data?.event?.id === look.data?.event?.id,
  `duplicate=${replay.data?.duplicate} same event=${replay.data?.event?.id === look.data?.event?.id}`);

// PICK without a task or request is refused outright, which is why the screen
// always sends taskId.
const noCtx = await call('POST', '/scan', { workflow: 'PICK', rawValue: productCode, clientScanId: id() });
ok('scan: PICK with no task context is refused',
  noCtx.data?.result === 'ERROR' || noCtx.status >= 400,
  `http=${noCtx.status} result=${noCtx.data?.result} ${JSON.stringify(noCtx.data?.message ?? '').slice(0, 70)}`);

// PICK of a product code rather than a unit must be refused, not guessed at.
const tasks = (await call('GET', '/fulfillment?status=PICKING')).data ?? [];
const task = tasks[0];
if (task) {
  const byProduct = await call('POST', '/scan', {
    workflow: 'PICK', rawValue: productCode, clientScanId: id(), context: { taskId: task.id },
  });
  ok('scan: PICK of a product code is refused — it must be the unit',
    byProduct.data?.result !== 'SUCCESS',
    `result=${byProduct.data?.result} ${JSON.stringify(byProduct.data?.message ?? '').slice(0, 80)}`);

  // The unit label: a serial where the row has one, otherwise the canonical
  // ITM| code, which every unit has. Not every demo row carries a serial.
  const line = (task.items ?? []).find((i) => i.stockItemId);
  const unit = line ? (await call('GET', `/inventory/${line.stockItemId}`)).data : null;
  if (unit?.id) {
    const label = unit.serialNumber ? unit.serialNumber : `ITM|${unit.id}`;
    const picked = await call('POST', '/scan', {
      workflow: 'PICK', rawValue: label, clientScanId: id(), context: { taskId: task.id },
    });
    // An open line answers SUCCESS. A line already picked answers DUPLICATE
    // when FulfillmentTaskItem.pickedAt is set — but the demo seed leaves
    // pickedAt null while the stock row is already PICKED, so there the stock
    // state check fires first and the answer is ERROR naming that state.
    // Either way the unit is NOT picked twice, which is the invariant.
    const r = picked.data?.result;
    ok('scan: PICK of a reserved unit confirms it, or refuses — never picks it twice',
      ['SUCCESS', 'DUPLICATE'].includes(r) ||
        (r === 'ERROR' && /is PICKED|already/i.test(String(picked.data?.message))),
      `${label.slice(0, 24)} result=${r} ${JSON.stringify(picked.data?.message ?? '').slice(0, 60)}`);
  } else {
    ok('scan: a PICKING task has a reserved unit to scan', false, 'no line carries a stock row');
  }
}

// RECEIVE needs its receipt, which is why the screen sends grId.
const rcv = (await call('GET', '/receiving')).data ?? [];
const open = rcv.find((r) => r.status === 'pending_inspection' && r.items?.length);
if (open) {
  const noGr = await call('POST', '/scan', { workflow: 'RECEIVE', rawValue: productCode, clientScanId: id() });
  ok('scan: RECEIVE with no receipt context is refused',
    noGr.data?.result === 'ERROR' || noGr.status >= 400, `result=${noGr.data?.result}`);
  const wrong = await call('POST', '/scan', {
    workflow: 'RECEIVE', rawValue: '__NOT_ON_THIS_RECEIPT__', clientScanId: id(), context: { grId: open.id },
  });
  ok('scan: RECEIVE of a unit not on the receipt is reported, not accepted',
    wrong.data?.result !== 'SUCCESS', `result=${wrong.data?.result}`);
}

// ── batch: the offline replay path ────────────────────────────────────────
const batchId = id();
const first = await call('POST', '/scan/batch', {
  scans: [
    { workflow: 'LOOKUP', rawValue: productCode, clientScanId: batchId },
    { workflow: 'LOOKUP', rawValue: '__NO_SUCH_LABEL__', clientScanId: id() },
  ],
});
ok('batch: reports total / applied / duplicates per scan',
  (first.status === 200 || first.status === 201) && first.data?.total === 2 && first.data?.applied === 2,
  `total=${first.data?.total} applied=${first.data?.applied} duplicates=${first.data?.duplicates}`);
const again = await call('POST', '/scan/batch', {
  scans: [{ workflow: 'LOOKUP', rawValue: productCode, clientScanId: batchId }],
});
ok('batch: replaying a queued scan is a duplicate, not a second scan',
  again.data?.duplicates === 1 && again.data?.applied === 0,
  `applied=${again.data?.applied} duplicates=${again.data?.duplicates}`);

// The offline queue's whole safety argument: replaying a queued scan leaves
// ONE event, so the work was applied exactly once.
const once = await call('GET', '/scan/history?limit=100');
ok('batch: a replayed scan left exactly one event — applied once, not twice',
  (once.data ?? []).filter((e) => e.clientScanId === batchId).length === 1,
  `events for that id = ${(once.data ?? []).filter((e) => e.clientScanId === batchId).length}`);

const hist = await call('GET', '/scan/history?limit=10');
ok('history: recent scans readable', hist.status === 200 && Array.isArray(hist.data) && hist.data.length > 0,
  `${hist.data?.length} events, newest=${hist.data?.[0]?.workflow}/${hist.data?.[0]?.result}`);
ok('history: the device id the app generates is stored on the event',
  (hist.data ?? []).some((e) => e.deviceId === 'qa-device'),
  `deviceId recorded=${(hist.data ?? []).some((e) => e.deviceId === 'qa-device')}`);

const bad = out.filter(([, c]) => !c);
console.log(`\n${out.length - bad.length}/${out.length} passed`);
if (bad.length) console.log('failed: ' + bad.map(([n]) => n).join('; '));
process.exit(bad.length ? 1 : 0);
