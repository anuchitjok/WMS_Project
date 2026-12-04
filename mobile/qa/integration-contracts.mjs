const B = 'http://127.0.0.1:3001/api';
let token = '';

async function call(method, path, body) {
  const res = await fetch(B + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail ?? ''}`);
}

// 1. login
const login = await call('POST', '/auth/login', { username: 'admin', password: 'Admin@123' });
token = login.data?.accessToken ?? '';
record('login', login.status === 200 && !!token, `http=${login.status}`);

// 2. permissions carry the RBAC fields the gate needs
const perms = await call('GET', '/auth/permissions');
record(
  'permissions expose role + rbacAssigned',
  perms.status === 200 && 'role' in (perms.data ?? {}) && 'rbacAssigned' in (perms.data ?? {}),
  `role=${perms.data?.role} rbacAssigned=${perms.data?.rbacAssigned}`,
);

// 3. barcode lookup — pick a real serial from stock
const inv = await call('GET', '/inventory?limit=25');
const withSerial = (inv.data?.data ?? []).find((r) => r.serialNumber);
if (withSerial) {
  const byBarcode = await call('GET', `/inventory/barcode/${encodeURIComponent(withSerial.serialNumber)}`);
  record('barcode lookup resolves a real serial', byBarcode.status === 200 && byBarcode.data?.id === withSerial.id,
    `http=${byBarcode.status} serial=${withSerial.serialNumber}`);
} else {
  record('barcode lookup', false, 'no seeded stock carries a serial number');
}
const bogus = await call('GET', '/inventory/barcode/__NO_SUCH_BARCODE__');
record('unknown barcode is 404', bogus.status === 404, `http=${bogus.status}`);

// 4. putaway: suggestions then confirm into a suggested slot
const pending = await call('GET', '/putaway/pending');
const target = (pending.data ?? [])[0];
if (target) {
  const sug = await call('GET', `/putaway/${target.id}/suggestions?limit=5`);
  const list = Array.isArray(sug.data) ? sug.data : (sug.data?.suggestions ?? []);
  record('putaway suggestions', sug.status === 200, `http=${sug.status} count=${list.length}`);
  const slot = list[0];
  const slotId = slot?.slotId ?? slot?.id;
  if (slotId) {
    const conf = await call('PATCH', `/putaway/${target.id}/confirm`, {
      warehouseId: target.warehouseId, rackId: slot.rackId ?? null, slotId,
    });
    record('putaway confirm writes the move', conf.status === 200, `http=${conf.status}`);
    const after = await call('GET', `/inventory/${target.id}`);
    record('stock row now sits in that slot', after.data?.slotId === slotId, `slotId=${after.data?.slotId}`);
  } else {
    record('putaway confirm', false, 'no slot suggestion to confirm into');
  }
} else {
  record('putaway pending', false, 'nothing pending put-away in the seed');
}

// 5. receiving: inspect then verify
const rcv = await call('GET', '/receiving');
const toInspect = (rcv.data ?? []).find((r) => r.status === 'pending_inspection' && r.items?.length);
if (toInspect) {
  const items = toInspect.items.map((it) => ({
    itemId: it.id, inspectedQty: it.quantity, inspectionOutcome: 'good',
  }));
  const ins = await call('PATCH', `/receiving/${toInspect.id}/inspect`, { items });
  record('receiving inspect', ins.status === 200, `http=${ins.status} ref=${toInspect.refNumber}`);
  const ver = await call('PATCH', `/receiving/${toInspect.id}/verify`, {});
  record('receiving verify turns goods into stock', ver.status === 200 || ver.status === 201, `http=${ver.status}`);
  if (ver.status >= 400) console.log('   detail:', JSON.stringify(ver.data).slice(0, 300));
} else {
  record('receiving inspect/verify', false, 'no receipt awaiting inspection');
}

// 6. picking: confirm one line on a PICKING task
const ful = await call('GET', '/fulfillment');
const pickable = (ful.data ?? []).find(
  (t) => (t.status === 'PICKING' || t.status === 'ALLOCATED') && (t.items ?? []).some((i) => i.qtyPicked < i.qtyRequested),
);
if (pickable) {
  const line = pickable.items.find((i) => i.qtyPicked < i.qtyRequested);
  const pick = await call('PATCH', `/fulfillment/${pickable.id}/items/${line.id}/pick`, { qty: 1 });
  record('confirm pick', pick.status === 200, `http=${pick.status} task=${pickable.refNumber}`);
  if (pick.status >= 400) console.log('   detail:', JSON.stringify(pick.data).slice(0, 300));
  // the backend must refuse a replayed pick rather than pick twice
  const again = await call('PATCH', `/fulfillment/${pickable.id}/items/${line.id}/pick`, { qty: line.qtyRequested + 50 });
  record('over-pick is refused by the server', again.status >= 400, `http=${again.status}`);
} else {
  record('confirm pick', false, 'no task with an unpicked line');
}

// 7. retired write paths really do answer 410
for (const [name, method, path, body] of [
  ['transfer create', 'POST', '/transfer', { stockItemId: 'x', toWarehouseId: 'y' }],
  ['cycle count create', 'POST', '/cycle-count', { warehouseId: 'x' }],
  ['inventory status edit', 'PATCH', `/inventory/${(inv.data?.data ?? [])[0]?.id}/status`, { status: 'AVAILABLE' }],
]) {
  const r = await call(method, path, body);
  record(`${name} is retired (410)`, r.status === 410, `http=${r.status}`);
}

// 8. relocation — the live replacement for transfer — is reachable
const rel = await call('GET', '/relocations');
record('relocations list reachable', rel.status === 200, `http=${rel.status}`);
const movable = await call('GET', '/relocations/movable');
record('relocations movable reachable', movable.status === 200, `http=${movable.status}`);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('failed: ' + failed.map((f) => f.name).join('; '));
