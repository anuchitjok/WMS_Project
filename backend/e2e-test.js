// End-to-end API test for HSNT WMS — full workflow + all new modules
const BASE = 'http://localhost:3001/api';
let token = '';
const results = [];

// Every call made since the last log(), so a failure can report what the server
// actually said. Without this the output is a bare "FAIL", which cannot tell a
// broken endpoint from a test sending the wrong body — and that ambiguity is
// exactly what let 13 failures sit unexamined.
let recent = [];

async function call(method, path, body, expectFail = false) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* no body */ }
  const r = { ok: res.ok, status: res.status, data, method, path };
  recent.push(r);
  return r;
}

function log(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
  if (!ok) {
    // HTTP failures first. If every call came back 2xx then the assertion was
    // about the body, so show the last response instead — "expected AVAILABLE,
    // got RECEIVED" is a different problem from a 400.
    const bad = recent.filter((r) => !r.ok);
    for (const r of (bad.length ? bad : recent.slice(-1))) {
      const m = r.data?.message;
      const msg = Array.isArray(m) ? m.join('; ') : m || JSON.stringify(r.data ?? null).slice(0, 200);
      console.log(`          ${r.method} ${r.path} -> ${r.status}  ${msg}`);
    }
  }
  recent = [];
}

/**
 * Run one call as the seeded warehouse manager, then switch back.
 *
 * Needed because separation of duties forbids approving your own request, so a
 * single-account script can never get a request past SUBMITTED — and every
 * fulfillment step after it then fails with "FulfillmentTask not found",
 * which reads like four broken endpoints rather than one working control.
 */
let approverToken = null;

/** Log in, waiting out the brute-force throttle once if it answers 429. */
async function login_(username, password) {
  let r = await call('POST', '/auth/login', { username, password });
  if (r.status === 429) {
    console.log('          login throttled (5/min per IP) — waiting 60s, this is the limit working');
    await new Promise((res) => setTimeout(res, 61_000));
    r = await call('POST', '/auth/login', { username, password });
  }
  return r;
}

async function asApprover(fn) {
  const saved = token;
  // Log in once and keep the token. Logging in per approval trips the per-user
  // login throttler (429), which then breaks whichever test next needs a fresh
  // login — the rate limit is doing its job, so don't provoke it.
  if (!approverToken) {
    const login = await login_('wm_manager', 'Manager@123');
    if (!login.data?.accessToken) {
      return { ok: false, status: login.status, data: login.data, method: 'POST', path: '/auth/login (wm_manager)' };
    }
    approverToken = login.data.accessToken;
  }
  token = approverToken;
  try { return await fn(); } finally { token = saved; }
}

/**
 * Drive a task to one of `until`.
 *
 * Advance alone cannot get there: at PACKED the API answers "Goods issue cannot
 * be skipped - create the shipment and confirm dispatch (Ship)". That gate is
 * the point, since dispatch is what deducts the stock, so go through it.
 */
async function advanceUntil(taskId, until, max = 8) {
  let steps = 0, status = null;
  for (let i = 0; i < max; i++) {
    const r = await call('PATCH', `/fulfillment/${taskId}/advance`);
    if (r.ok) {
      steps++;
      status = r.data?.status;
      if (until.includes(status)) return { steps, status, shipped: false };
      continue;
    }
    // Blocked at the goods-issue gate: ship, dispatch, then carry on.
    const ship = await call('POST', `/fulfillment/${taskId}/shipment`, {
      carrier: 'E2E Carrier', trackingNumber: 'E2E-' + Date.now().toString().slice(-8), receiverName: 'E2E Tester',
    });
    if (!ship.ok) break;
    const disp = await call('POST', `/fulfillment/shipments/${ship.data?.id}/dispatch`);
    if (!disp.ok) break;
    steps++;
    status = disp.data?.status ?? disp.data?.task?.status;
    if (until.includes(status)) return { steps, status, shipped: true };
  }
  return { steps, status, shipped: false };
}

async function main() {
  console.log('\n========== HSNT WMS — END-TO-END TEST ==========\n');

  // 1. AUTH
  console.log('[ Auth ]');
  const login = await login_('admin', 'Admin@123');
  token = login.data?.accessToken;
  log('Login admin', login.ok && !!token);

  // 2. MASTER DATA
  console.log('\n[ Master Data ]');
  const brands = await call('GET', '/warehouse/brands');
  const whs = await call('GET', '/warehouse');
  const prodCode = 'TEST-' + Date.now().toString().slice(-6);
  const createProd = await call('POST', '/products', {
    code: prodCode, name: 'E2E Test Product', category: 'Spare Part',
    brandId: brands.data?.[0]?.id, unitCost: 100, minStock: 2,
  });
  log('Create product master', createProd.ok, prodCode);
  const productId = createProd.data?.id;
  const warehouseId = whs.data?.[0]?.id;
  log('Product list', (await call('GET', '/products')).ok);

  // 3. RECEIVING -> VERIFY -> PUTAWAY
  console.log('\n[ Receiving → Putaway ]');
  const recv = await call('POST', '/receiving', {
    sourceType: 'Vendor',
    items: [{ productId, quantity: 10, condition: 'good', warehouseId }],
  });
  log('Create goods receiving', recv.ok, recv.data?.refNumber);
  const grId = recv.data?.id;
  const verify = await call('PATCH', `/receiving/${grId}/verify`);
  log('Verify receiving', verify.ok);
  const putawayPending = await call('GET', '/putaway/pending');
  log('Putaway pending list', putawayPending.ok, `${putawayPending.data?.length} items`);
  const toPutaway = putawayPending.data?.find((i) => i.product?.code === prodCode);
  // Putaway needs a destination down to the slot — warehouse alone is refused
  // with "Choose a destination slot (Warehouse → Rack → Slot)". Take a real
  // triple from the master tree rather than hard-coding ids.
  const tree = await call('GET', '/warehouse-master');
  const wTree = (Array.isArray(tree.data) ? tree.data : tree.data?.data || [])
    .find((w) => (w.racks || []).some((r) => (r.slots || []).length));
  const rack = wTree?.racks?.find((r) => (r.slots || []).length);
  const slot = rack?.slots?.[0];
  if (toPutaway && slot) {
    const conf = await call('PATCH', `/putaway/${toPutaway.id}/confirm`, {
      warehouseId: wTree.id, rackId: rack.id, slotId: slot.id,
    });
    log('Confirm putaway → AVAILABLE', conf.ok && conf.data?.status === 'AVAILABLE',
      conf.ok ? `${slot.code}` : '');
  } else log('Confirm putaway → AVAILABLE', false, toPutaway ? 'no slot available' : 'item not found in queue');

  // 4. REQUEST -> APPROVE -> FULFILLMENT -> HANDOVER
  console.log('\n[ Request → Approve → Fulfillment → Handover ]');
  const req = await call('POST', '/requests', {
    department: 'RMA Service', purpose: 'E2E test', rmaCaseNumber: 'RMA-E2E-001',
    items: [{ productId, quantity: 1 }],
  });
  log('Create withdrawal request', req.ok, req.data?.refNumber);
  const reqId = req.data?.id;
  log('Submit request', (await call('PATCH', `/requests/${reqId}/submit`)).ok);
  // Maker is not checker: the admin who raised this request may not approve it
  // ("Separation of duties: you cannot approve a request you raised or
  // performed yourself"). That control is the point, so approve as someone
  // else — the seeded warehouse manager, who holds request.approve.
  const approve = await asApprover(() => call('PATCH', `/requests/${reqId}/approve`, { approved: true }));
  log('Approve request (as warehouse manager)', approve.ok);
  // An approved request has no FulfillmentTask until it is allocated — that is
  // what reserves the stock. Skipping it is why every advance answered
  // "FulfillmentTask not found", which looked like four broken endpoints.
  const alloc = await call('POST', `/fulfillment/allocate/${reqId}`);
  log('Allocate fulfillment task', alloc.ok);
  const taskId = alloc.data?.id ?? reqId;
  const READY = ['READY_TO_SHIP', 'SHIPPED', 'DELIVERED'];
  const run = await advanceUntil(taskId, READY);
  log('Fulfillment advance → ready for handover', READY.includes(run.status),
    `${run.steps} steps${run.shipped ? ' (incl. goods issue)' : ''}, now ${run.status}`);
  const board = await call('GET', '/fulfillment/board');
  log('Fulfillment board', board.ok);
  const hoQueue = await call('GET', '/fulfillment/handover-queue');
  log('Handover queue', hoQueue.ok, `${hoQueue.data?.length} items`);
  // The route is POST :id/handover/rma — PATCH :id/handover has not existed for
  // a while, which is why this read as a missing feature rather than a stale path.
  const ho = await call('POST', `/fulfillment/${taskId}/handover/rma`, { receiver: 'E2E Tester' });
  const reqAfter = await call('GET', `/requests/${reqId}`);
  log('Confirm handover → task CLOSED, request ISSUED_TO_RMA',
    ho.ok && ho.data?.status === 'CLOSED' && reqAfter.data?.status === 'ISSUED_TO_RMA',
    `task ${ho.data?.status}, request ${reqAfter.data?.status}`);

  // 5. RMA USAGE
  console.log('\n[ RMA Usage ]');
  const usageQueue = await call('GET', '/rma/pending-usage');
  log('RMA pending usage list', usageQueue.ok);
  const usage = await call('PATCH', `/rma/${reqId}/usage`, { usage: 'USED', notes: 'E2E consumed' });
  log('Confirm RMA usage USED → Completed', usage.ok && usage.data?.status === 'COMPLETED');

  // 6. DOA + RTV (separate stock item via receiving DOA)
  console.log('\n[ DOA → RTV ]');
  const doaRecv = await call('POST', '/receiving', { sourceType: 'Vendor', items: [{ productId, quantity: 1, condition: 'doa', warehouseId }] });
  log('Receive DOA item', doaRecv.ok);
  // Unverified goods never reach the DOA queue, so without this the test's own
  // item is absent and it would fall back to seeded demo stock.
  log('Verify DOA receiving', (await call('PATCH', `/receiving/${doaRecv.data?.id}/verify`)).ok);
  const doaList = await call('GET', '/doa');
  log('DOA list', doaList.ok, `${doaList.data?.length} items`);
  // Pick the DOA item this run just created, not simply the first in the list:
  // list[0] is seeded demo stock that already carries an open RTV case, so the
  // old test reported "already has an open RTV case" as a failure of the code.
  const doaItem = doaList.data?.find((d) => (d.product?.code ?? d.stockItem?.product?.code) === prodCode);
  let ownRtvId = null;
  if (doaItem) {
    const rtv = await call('POST', `/doa/${doaItem.id}/rtv`, {});
    ownRtvId = rtv.data?.id;
    log('Create RTV from DOA', rtv.ok, rtv.data?.refNumber);
  } else log('Create RTV from DOA', false, `own DOA item (${prodCode}) not in queue`);
  const rtvList = await call('GET', '/rtv');
  log('RTV case list', rtvList.ok, `${rtvList.data?.length} cases`);
  // Advance the case this run opened. Advancing a seeded one is not idempotent:
  // it succeeds on a clean database and then fails with "already PENDING_REVIEW"
  // on every later run, which made the suite report different totals each time.
  if (ownRtvId) {
    const adv = await call('PATCH', `/rtv/${ownRtvId}/status`, { status: 'PENDING_REVIEW' });
    log('Advance RTV status', adv.ok);
  } else log('Advance RTV status', false, 'no RTV case created by this run');

  // 7. UNUSED RETURN (full cycle)
  console.log('\n[ Unused Return ]');
  const req2 = await call('POST', '/requests', { department: 'RMA Service', purpose: 'unused test', rmaCaseNumber: 'RMA-E2E-002', items: [{ productId, quantity: 1 }] });
  const req2Id = req2.data?.id;
  await call('PATCH', `/requests/${req2Id}/submit`);
  await asApprover(() => call('PATCH', `/requests/${req2Id}/approve`, { approved: true }));
  const alloc2 = await call('POST', `/fulfillment/allocate/${req2Id}`);
  const task2 = alloc2.data?.id ?? req2Id;
  await advanceUntil(task2, ['READY_TO_SHIP', 'SHIPPED', 'DELIVERED']);
  await call('POST', `/fulfillment/${task2}/handover/rma`, { receiver: 'E2E Tester' }); // → ISSUED_TO_RMA
  const unusedSet = await call('PATCH', `/rma/${req2Id}/usage`, { usage: 'UNUSED' });
  log('Mark request UNUSED', unusedSet.ok);
  const unusedPending = await call('GET', '/unused/pending');
  log('Unused return queue', unusedPending.ok, `${unusedPending.data?.length} items`);
  const ret = await call('PATCH', `/unused/${req2Id}/return`);
  log('Return unused to stock', ret.ok && ret.data?.status === 'COMPLETED');

  // 8. ADJUSTMENT — retired. Stock moves only through receiving, requests and
  // returns now, and the module answers 410 by design. Asserting that it still
  // works would be asserting a feature that was deliberately withdrawn, so the
  // test checks the retirement is actually enforced instead.
  console.log('\n[ Stock Adjustment — retired ]');
  const adj = await call('POST', '/adjustment', { productLabel: prodCode, reason: 'Cycle count', quantityBefore: 10, quantityAfter: 9 });
  log('Create adjustment is refused with 410', adj.status === 410, `got ${adj.status}`);
  // Reading history still works — only the write paths are withdrawn.
  const adjList = await call('GET', '/adjustment');
  log('Adjustment history still readable', adjList.ok, `${adjList.data?.length ?? 0} rows`);

  // 9. TRANSFER — retired, same as adjustment.
  console.log('\n[ Stock Transfer — retired ]');
  const trf = await call('POST', '/transfer', { productLabel: prodCode, quantity: 2, fromLocation: 'WH-MAIN/R-01/S-A1', toLocation: 'WH-MAIN/R-02/S-B1' });
  log('Create transfer is refused with 410', trf.status === 410, `got ${trf.status}`);

  // 10. SETTINGS + REPORTS + DASHBOARD + AUDIT
  console.log('\n[ Settings / Reports / Dashboard / Audit ]');
  const settings = await call('GET', '/settings');
  log('Settings list (auto-seed)', settings.ok, `${settings.data?.length} settings`);
  // Settings are typed now — each one carries accepts/min/max/options, and the
  // API rejects a value of the wrong kind. The old test sent the string
  // 'updated' to every setting, which for stock.lowThreshold (a whole number
  // 1–100000) is correctly a 400. Send the value back unchanged instead: it is
  // valid by construction whatever the setting's type, and still proves the
  // write path works.
  const target = settings.data?.find((s) => s.editable !== false) ?? settings.data?.[0];
  if (target) {
    const upd = await call('PATCH', `/settings/${target.key}`, { value: target.value });
    log('Update setting', upd.ok, `${target.key} = ${JSON.stringify(target.value)}`);
  }
  log('Reports summary', (await call('GET', '/reports/summary')).ok);
  log('Dashboard stats', (await call('GET', '/dashboard/stats')).ok);
  log('Audit trail', (await call('GET', '/audit')).ok);

  // 11. RBAC negative test — requester cannot create product
  console.log('\n[ RBAC Enforcement ]');
  const rLogin = await login_('requester01', 'Staff@123');
  const savedToken = token;
  token = rLogin.data?.accessToken;
  const forbidden = await call('POST', '/products', { code: 'HACK', name: 'x' });
  log('Requester BLOCKED from creating product (403)', forbidden.status === 403, `got ${forbidden.status}`);
  token = savedToken;

  // SUMMARY
  const pass = results.filter((r) => r.ok).length;
  const fail = results.length - pass;
  console.log('\n========== RESULT ==========');
  console.log(`  TOTAL: ${results.length}   PASS: ${pass}   FAIL: ${fail}`);
  if (fail > 0) {
    console.log('\n  Failed tests:');
    results.filter((r) => !r.ok).forEach((r) => console.log(`   - ${r.name}`));
  }
  console.log('============================\n');
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
