const B = 'http://127.0.0.1:3001/api';
/**
 * /auth/login allows 5 attempts a minute per IP, so the runner mints both
 * tokens once and passes them in; signing in here is only the fallback.
 */
const SUPPLIED = { admin: process.env.QA_TOKEN, wm_manager: process.env.QA_TOKEN_MANAGER };
async function session(username, password) {
  let token = SUPPLIED[username];
  if (!token) {
    const r = await fetch(B + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
    const j = await r.json().catch(() => ({}));
    token = j.accessToken;
    if (!token) throw new Error(`login as ${username} failed: http=${r.status} ${JSON.stringify(j)}`);
  }
  return async (method, path, body) => {
    const res = await fetch(B + path, {
      method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const t = await res.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; }
    return { status: res.status, data: d };
  };
}
const out = [];
const ok = (n, c, d) => { out.push([n, c]); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${d ? '  ' + d : ''}`); };

const admin = await session('admin', 'Admin@123');
const mgr = await session('wm_manager', 'Manager@123');

// ── RBAC: warehouse scope really filters what a user sees ──────────────────
const aPerm = (await admin('GET', '/auth/permissions')).data;
const mPerm = (await mgr('GET', '/auth/permissions')).data;
ok('RBAC: both users report role + rbacAssigned', !!aPerm.role && !!mPerm.role,
  `admin=${aPerm.role}/${aPerm.roleKey} mgr=${mPerm.role}/${mPerm.roleKey}`);
const aInv = (await admin('GET', '/inventory?limit=1')).data?.total;
const mInv = (await mgr('GET', '/inventory?limit=1')).data?.total;
ok('RBAC: warehouse scope narrows inventory per user', aInv > mInv,
  `admin sees ${aInv} rows, wm_manager sees ${mInv} (scoped to ${mPerm.warehouseIds?.length} warehouse)`);
const aRcv = (await admin('GET', '/receiving')).data?.length;
const mRcv = (await mgr('GET', '/receiving')).data?.length;
ok('RBAC: warehouse scope narrows receiving per user', aRcv > mRcv, `admin ${aRcv}, wm_manager ${mRcv}`);

// ── Receiving screen, on data the admin can actually see ───────────────────
const rcv = (await admin('GET', '/receiving')).data ?? [];
ok('receiving: list renders refNumber + lines', !!rcv[0]?.refNumber && Array.isArray(rcv[0]?.items),
  `count=${rcv.length} e.g. ${rcv[0]?.refNumber} with ${rcv[0]?.items?.length} lines`);

const open = rcv.find((r) => r.status !== 'completed' && r.status !== 'cancelled' && r.items?.length);
if (open) {
  const v = await admin('PATCH', `/receiving/${open.id}/verify`, {});
  ok('receiving: accept-as-delivered completes the receipt', v.status === 200, `${open.refNumber} http=${v.status}`);
  const again = await admin('PATCH', `/receiving/${open.id}/verify`, {});
  ok('receiving: a replayed accept is refused (409), not applied twice', again.status === 409, `http=${again.status}`);
}
const open2 = (await admin('GET', '/receiving')).data.find((r) => r.status !== 'completed' && r.status !== 'cancelled' && r.items?.length);
if (open2) {
  const ins = await admin('PATCH', `/receiving/${open2.id}/inspect`, {
    items: open2.items.map((i) => ({ itemId: i.id, inspectedQty: i.quantity, inspectionOutcome: 'good' })),
  });
  ok('receiving: per-line inspection accepted', ins.status === 200, `${open2.refNumber} http=${ins.status}`);
  const junk = await admin('PATCH', `/receiving/${open2.id}/inspect`, {
    items: [{ itemId: open2.items[0].id, inspectedQty: 1, inspectionOutcome: 'good', notAField: 'x' }],
  });
  ok('receiving: an undeclared DTO field is rejected (400)', junk.status === 400, `http=${junk.status}`);
  const badOutcome = await admin('PATCH', `/receiving/${open2.id}/inspect`, {
    items: [{ itemId: open2.items[0].id, inspectedQty: 1, inspectionOutcome: 'excellent' }],
  });
  ok('receiving: an outcome outside the enum is rejected (400)', badOutcome.status === 400, `http=${badOutcome.status}`);
}

// ── Putaway screen, on admin-visible data ──────────────────────────────────
const pend = (await admin('GET', '/putaway/pending')).data ?? [];
ok('putaway: pending queue has work for the admin', pend.length > 0, `count=${pend.length}`);
if (pend.length) {
  const sug = (await admin('GET', `/putaway/${pend[0].id}/suggestions?limit=10`)).data;
  ok('putaway: suggestion envelope carries the reason the screen shows',
    typeof sug?.slotsConsidered === 'number' && !!sug?.skipped,
    `considered=${sug.slotsConsidered} offered=${sug.suggestions.length} full=${sug.skipped.full} blocked=${sug.skipped.blocked} tooSmall=${sug.skipped.tooSmall}`);
  const bad = await admin('PATCH', `/putaway/${pend[0].id}/confirm`, {
    warehouseId: pend[0].warehouseId, rackId: null, slotId: '__NO_SUCH_SLOT__',
  });
  ok('putaway: a bogus scanned slot is refused', bad.status >= 400, `http=${bad.status}`);
  const junk = await admin('PATCH', `/putaway/${pend[0].id}/confirm`, { slotId: 'x', somethingElse: 1 });
  ok('putaway: confirm body is whitelisted to LocationDto (400)', junk.status === 400, `http=${junk.status}`);
}

// ── Barcode path used by the scan screen ───────────────────────────────────
const anyStock = (await admin('GET', '/inventory?limit=50')).data.data.find((r) => r.serialNumber);
if (anyStock) {
  const hit = await admin('GET', `/inventory/barcode/${encodeURIComponent(anyStock.serialNumber)}`);
  ok('scan: a real serial resolves to its stock row', hit.status === 200 && hit.data.id === anyStock.id, `serial=${anyStock.serialNumber}`);
}
const miss = await admin('GET', '/inventory/barcode/__NOPE__');
ok('scan: an unknown barcode is 404, not a blank screen', miss.status === 404, `http=${miss.status}`);

const bad2 = out.filter(([, c]) => !c);
console.log(`\n${out.length - bad2.length}/${out.length} passed`);
if (bad2.length) console.log('failed: ' + bad2.map(([n]) => n).join('; '));
