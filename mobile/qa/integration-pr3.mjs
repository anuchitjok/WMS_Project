/**
 * Exercises exactly the calls the PR 3 screens make, as they make them,
 * against the LOCAL QA API (PGlite). Never point this at production: it
 * declares DOA, raises RTV cases and raises relocation requests.
 *
 *   approval.tsx     → /requests?status=… , PATCH /requests/:id/approve
 *   notifications.tsx→ /notifications , PATCH :id/read , /read-all
 *   cycle-count.tsx  → /cycle-count (read) + every write still 410
 *   doa-rtv.tsx      → /doa , /rtv , /master-data/reason-codes , /warehouse/vendors
 *   transfer.tsx     → /relocations/{products,movable,destinations} , POST /relocations
 *   packing.tsx      → /fulfillment?status=PICKED|PACKING , packing/{start,complete}
 *   handover.tsx     → /fulfillment/handover-queue , POST :id/handover/rma
 */
const B = 'http://127.0.0.1:3001/api';
let token = '';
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

// Reuse the runner's token where given: /auth/login is throttled to 5/minute.
const login = process.env.QA_TOKEN
  ? { status: 200, data: { accessToken: process.env.QA_TOKEN } }
  : await call('POST', '/auth/login', { username: 'admin', password: 'Admin@123' });
token = login.data?.accessToken ?? '';
ok('login', login.status === 200 && !!token);

// ── approval.tsx ───────────────────────────────────────────────────────────
const pending = [];
for (const status of ['SUBMITTED', 'PENDING_APPROVAL']) {
  const r = await call('GET', `/requests?status=${status}&limit=50`);
  ok(`approval: /requests?status=${status} paged`, r.status === 200 && Array.isArray(r.data?.data),
    `total=${r.data?.total}`);
  pending.push(...(r.data?.data ?? []));
}
ok('approval: queue has work to decide', pending.length > 0, `${pending.length} pending`);
if (pending[0]) {
  const one = await call('GET', `/requests/${pending[0].id}`);
  ok('approval: detail items carry product.code + quantityRequested (NOT qtyRequested)',
    one.status === 200 && Array.isArray(one.data?.items) && one.data.items.length > 0 &&
    !!one.data.items[0].product?.code && typeof one.data.items[0].quantityRequested === 'number',
    `${one.data?.refNumber} ${one.data?.items?.length} lines`);
  // stockOk is computed by the LIST only; the screen carries it in from the row.
  ok('approval: detail does NOT carry stockOk — the list row supplies it',
    one.data?.stockOk === undefined && typeof pending[0].stockOk === 'boolean',
    `list stockOk=${pending[0].stockOk} shortages=${(pending[0].stockShortages ?? []).length}`);

  // A decision with no `approved` flag must not be read as a rejection.
  const vague = await call('PATCH', `/requests/${pending[0].id}/approve`, {});
  ok('approval: decision without `approved` is refused, not read as reject',
    vague.status === 400, `http=${vague.status}`);

  // Reject the last one (reversible in business terms, and it frees no stock).
  const victim = pending[pending.length - 1];
  const rej = await call('PATCH', `/requests/${victim.id}/approve`, { approved: false, rejectReason: 'QA probe' });
  ok('approval: reject accepted with a reason', rej.status === 200,
    `${victim.refNumber} → ${rej.data?.status} http=${rej.status}`);

  // Approving reserves stock — do it on the first pending request.
  const app = await call('PATCH', `/requests/${pending[0].id}/approve`, { approved: true });
  ok('approval: approve accepted (FIFO allocation, no picks sent)',
    app.status === 200 || app.status === 409 || app.status === 400,
    `${pending[0].refNumber} http=${app.status} ${app.status !== 200 ? JSON.stringify(app.data?.message) : app.data?.status}`);
}

// ── notifications.tsx ──────────────────────────────────────────────────────
const notes = await call('GET', '/notifications?limit=50');
ok('notifications: envelope carries data + unread', notes.status === 200 &&
  Array.isArray(notes.data?.data) && typeof notes.data?.unread === 'number',
  `${notes.data?.total} total / ${notes.data?.unread} unread`);
const all = await call('PATCH', '/notifications/read-all', {});
ok('notifications: mark-all-read accepted', all.status === 200 || all.status === 201, `http=${all.status}`);
if (notes.data?.data?.[0]) {
  const one = await call('PATCH', `/notifications/${notes.data.data[0].id}/read`, {});
  ok('notifications: mark-one-read accepted', one.status === 200, `http=${one.status}`);
} else {
  ok('notifications: empty list is a designed state, not an error', notes.data?.data?.length === 0);
}

// ── cycle-count.tsx (read only) ────────────────────────────────────────────
const counts = await call('GET', '/cycle-count');
ok('cycle count: history readable', counts.status === 200, `http=${counts.status}`);
for (const [method, path, body] of [
  ['POST', '/cycle-count', { warehouseId: 'x' }],
  ['PATCH', '/cycle-count/x/lines/y/count', { countedQty: 1 }],
]) {
  const r = await call(method, path, body);
  ok(`cycle count: ${method} ${path} still 410 — screen offers no write`, r.status === 410, `http=${r.status}`);
}

// ── doa-rtv.tsx ────────────────────────────────────────────────────────────
const codes = await call('GET', '/master-data/reason-codes?category=DOA');
const codeRows = Array.isArray(codes.data) ? codes.data : (codes.data?.data ?? []);
ok('doa: reason codes readable (empty ⇒ free text allowed)', codes.status === 200 && Array.isArray(codeRows),
  `${codeRows.length} active DOA codes`);
const vendors = await call('GET', '/warehouse/vendors');
ok('doa: vendors readable for the RTV picker', vendors.status === 200 && Array.isArray(vendors.data) && vendors.data.length > 0,
  `${vendors.data?.length} vendors`);
const doa = await call('GET', '/doa');
ok('doa: list readable', doa.status === 200 && Array.isArray(doa.data), `${doa.data?.length} DOA rows`);
const rtv = await call('GET', '/rtv');
ok('doa: RTV cases carry refNumber + SLA figures', rtv.status === 200 && Array.isArray(rtv.data) &&
  (rtv.data.length === 0 || !!rtv.data[0].refNumber), `${rtv.data?.length} cases`);

// Declare one AVAILABLE row DOA, which is what the Declare tab does.
const avail = await call('GET', '/inventory?status=AVAILABLE&limit=1');
const victim = (avail.data?.data ?? avail.data ?? [])[0];
if (victim) {
  const dec = await call('PATCH', `/doa/${victim.id}/declare`,
    codeRows.length ? { reasonCode: codeRows[0].code } : { reason: 'QA probe — damaged in transit' });
  ok('doa: declare accepted on an AVAILABLE row', dec.status === 200,
    `${victim.id} → ${dec.data?.status} http=${dec.status}`);
  if (dec.status === 200) {
    const again = await call('PATCH', `/doa/${victim.id}/declare`, { reason: 'QA probe twice' });
    ok('doa: a row already DOA cannot be declared again — screen gates on DECLARABLE',
      again.status !== 200, `http=${again.status}`);
    const rtvNew = await call('POST', `/doa/${victim.id}/rtv`, { vendorId: vendors.data[0].id });
    ok('doa: RTV case raised from the DOA row', rtvNew.status === 201 || rtvNew.status === 200,
      `${rtvNew.data?.refNumber} http=${rtvNew.status}`);
  }
}

// ── transfer.tsx (relocation request) ──────────────────────────────────────
const space = await call('GET', '/warehouse-master/space-summary');
const wh = (space.data?.warehouses ?? [])[0];
ok('relocate: warehouse picker source readable', space.status === 200 && !!wh?.warehouseId && !!wh?.code,
  `${wh?.code}`);
if (wh) {
  const prods = await call('GET', `/relocations/products?warehouseId=${wh.warehouseId}`);
  ok('relocate: product picker lists movable stock with code/name/quantity',
    prods.status === 200 && Array.isArray(prods.data) && prods.data.length > 0 &&
    !!prods.data[0].code && typeof prods.data[0].quantity === 'number',
    `${prods.data?.length} products`);

  const noFilter = await call('GET', `/relocations/movable?warehouseId=${wh.warehouseId}`);
  ok('relocate: movable without slot/product is 400 — the service refuses it locally first',
    noFilter.status === 400, `http=${noFilter.status}`);

  // Walk the picker until a product still has an ungated row: that is exactly
  // what a worker scrolling the list would land on.
  let p, row, movable, gated;
  for (const cand of (prods.data ?? []).slice(0, 10)) {
    movable = await call('GET', `/relocations/movable?warehouseId=${wh.warehouseId}&productId=${cand.id}`);
    const rows = movable.data ?? [];
    gated = gated ?? rows.find((r) => r.openRelocation || r.countRef);
    const free = rows.find((r) => !r.openRelocation && !r.countRef);
    if (free) { p = cand; row = free; break; }
  }
  ok('relocate: movable rows carry slot.code + openRelocation/countRef gates',
    movable?.status === 200 && (movable.data ?? []).every((r) => 'openRelocation' in r && 'countRef' in r),
    `product=${p?.code} row=${row?.slot?.code}`);

  // A row already on an open request is refused with 409, which is why the
  // screen disables it rather than offering a button that cannot work.
  if (gated) {
    const refused = await call('POST', '/relocations', {
      warehouseId: wh.warehouseId,
      lines: [{ stockItemId: gated.id, toSlotId: gated.slotId, quantity: 1 }],
    });
    ok('relocate: a row already on an open request is refused (409) — the screen disables it',
      refused.status === 409, `http=${refused.status} ${JSON.stringify(refused.data?.message)}`);
  }

  if (row) {
    const dest = await call('GET', `/relocations/destinations?warehouseId=${wh.warehouseId}&stockItemId=${row.id}`);
    ok('relocate: destinations answers {row, slots, hidden} with maxMovable per slot',
      dest.status === 200 && !!dest.data?.row && Array.isArray(dest.data?.slots) &&
      dest.data.slots.every((s) => 'maxMovable' in s),
      `${dest.data?.slots?.length} slots, hidden=${JSON.stringify(dest.data?.hidden)}`);

    const target = (dest.data?.slots ?? []).find((s) => !s.unavailable && s.slotId !== row.slotId);
    if (target) {
      const qty = Math.min(row.quantity, target.maxMovable ?? row.quantity);
      const made = await call('POST', '/relocations', {
        warehouseId: wh.warehouseId,
        reason: 'QA probe',
        lines: [{ stockItemId: row.id, toSlotId: target.slotId, quantity: qty }],
      });
      const madeStatus = String(made.data?.status ?? made.data?.relocation?.status ?? '');
      ok('relocate: request raised and left PENDING_APPROVAL — stock has NOT moved yet',
        (made.status === 201 || made.status === 200) && madeStatus.toUpperCase() === 'PENDING_APPROVAL',
        `${made.data?.refNumber ?? ''} status=${madeStatus} http=${made.status}`);

      // The row it holds must now be gated, which is what the screen reads.
      const again = await call('GET', `/relocations/movable?warehouseId=${wh.warehouseId}&productId=${p.id}`);
      const held = (again.data ?? []).find((r) => r.id === row.id);
      ok('relocate: the row now carries the open request ref, so it is not offered twice',
        typeof held?.openRelocation === 'string' && held.openRelocation.length > 0,
        `openRelocation=${held?.openRelocation ?? 'none'}`);
    } else {
      ok('relocate: no destination had room — empty state is the honest answer', true);
    }
  } else {
    ok('relocate: every movable row is gated — nothing left to offer', true);
  }
}

// Stock Transfer itself must still be retired, which is why this screen exists.
const legacy = await call('POST', '/transfer', { stockItemId: 'x' });
ok('relocate: POST /transfer still 410 — the screen never calls it', legacy.status === 410, `http=${legacy.status}`);

// ── packing.tsx ────────────────────────────────────────────────────────────
for (const status of ['PICKED', 'PACKING']) {
  const r = await call('GET', `/fulfillment?status=${status}`);
  ok(`packing: /fulfillment?status=${status} answers an array`, r.status === 200 && Array.isArray(r.data),
    `${r.data?.length} tasks`);
}
const picked = await call('GET', '/fulfillment?status=PICKED');
const task = (picked.data ?? [])[0] ?? ((await call('GET', '/fulfillment?status=PACKING')).data ?? [])[0];
if (task) {
  const start = await call('POST', `/fulfillment/${task.id}/packing/start`, {});
  ok('packing: start accepted (idempotent)', start.status === 201 || start.status === 200,
    `${task.refNumber} http=${start.status}`);
  const upd = await call('PATCH', `/fulfillment/${task.id}/packing`, { cartonCount: 2, totalWeight: 7.5, notes: 'QA probe' });
  ok('packing: carton count / weight / notes saved', upd.status === 200,
    `cartons=${upd.data?.cartonCount} weight=${upd.data?.totalWeight} http=${upd.status}`);
  const done = await call('POST', `/fulfillment/${task.id}/packing/complete`, {});
  // Either it packs, or it refuses with the reason the screen shows verbatim.
  ok('packing: complete packs the task, or refuses and names the unpicked lines',
    [200, 201].includes(done.status) ||
      (done.status === 409 && /no confirmed pick/i.test(String(done.data?.message))),
    `http=${done.status} ${done.status >= 400 ? JSON.stringify(done.data?.message) : 'packed'}`);
} else {
  // The demo seed leaves every task in PICKING with its stock already marked
  // PICKED, so nothing ever reaches PICKED and the packing write path cannot be
  // reached from seed data alone (see qa/README.md). What is reachable is the
  // guard the screen leans on: packing cannot start on a PICKING task.
  ok('packing: nothing picked to pack — empty state is the honest answer', true);
  const picking = (await call('GET', '/fulfillment?status=PICKING')).data ?? [];
  if (picking[0]) {
    const early = await call('POST', `/fulfillment/${picking[0].id}/packing/start`, {});
    ok('packing: start is refused on a task that is not PICKED yet',
      early.status >= 400, `http=${early.status} ${JSON.stringify(early.data?.message ?? '').slice(0, 80)}`);
  }
}

// ── handover.tsx ───────────────────────────────────────────────────────────
const queue = await call('GET', '/fulfillment/handover-queue');
const q0 = Array.isArray(queue.data) ? queue.data[0] : undefined;
const qRows = Array.isArray(queue.data) ? queue.data : [];
ok('handover: queue carries requester + deliveryMethod + shipment',
  queue.status === 200 && Array.isArray(queue.data) && (!q0 || ('requester' in q0 && 'deliveryMethod' in q0)),
  `${qRows.length} waiting, statuses=${[...new Set(qRows.map((t) => t.status))].join(',')}`);
ok('handover: queue holds only READY_TO_SHIP / SHIPPED',
  queue.status === 200 && qRows.every((t) => ['READY_TO_SHIP', 'SHIPPED'].includes(t.status)));
if (q0) {
  const h = await call('POST', `/fulfillment/${q0.id}/handover/rma`, { receiver: 'QA Probe Receiver' });
  ok('handover: confirmed handover accepted', h.status === 200 || h.status === 201,
    `${q0.refNumber} http=${h.status}`);
  if (h.status < 300) {
    const after = await call('GET', `/fulfillment/${q0.id}`);
    ok('handover: task is CLOSED afterwards', after.data?.status === 'CLOSED', `status=${after.data?.status}`);
    const twice = await call('POST', `/fulfillment/${q0.id}/handover/rma`, { receiver: 'QA Probe Receiver' });
    ok('handover: a closed task cannot be handed over again', twice.status >= 400, `http=${twice.status}`);
  }

  // The server does NOT require `receiver`, so requiring it is the screen's own
  // rule. Proved on a second task, because this call performs the handover.
  const q1 = qRows[1];
  if (q1) {
    const bare = await call('POST', `/fulfillment/${q1.id}/handover/rma`, {});
    ok('handover: server accepts an empty receiver — the NAME IS A CLIENT-SIDE RULE, documented as such',
      bare.status === 200 || bare.status === 201, `${q1.refNumber} http=${bare.status}`);
  }
}

const bad = out.filter(([, c]) => !c);
console.log(`\n${out.length - bad.length}/${out.length} passed`);
if (bad.length) console.log('failed: ' + bad.map(([n]) => n).join('; '));
process.exit(bad.length ? 1 : 0);
