'use client';

// Warehouse Returns — Inbound Verification.
// Canonical home for processing returned goods (moved from /unused, which now redirects here).
// Warehouse receives returned units back (→ putaway queue; Available only after
// putaway), or routes defective ones to RTV. Units can be processed one at a time
// when only part of a request has come back.

import { useEffect, useState, useCallback } from 'react';
import { RefreshCw, X, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { unusedApi } from '@/lib/api';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useT } from '@/i18n';
import { keyActivate } from '@/lib/a11y';

export default function WarehouseReturnsPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  // Return being marked DOA (drives the confirmation modal for this destructive action).
  const [doaTarget, setDoaTarget] = useState<any | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { m, t } = useT();
  const RT = m.returns;
  const W = RT.warehouse;
  // Optional subset of units for the action (partial return); empty = all units awaiting return.
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const unitsFor = (id: string) => picked[id]?.length ? picked[id] : undefined;
  const toggle = (reqId: string, unitId: string) => setPicked((p) => {
    const cur = p[reqId] ?? [];
    return { ...p, [reqId]: cur.includes(unitId) ? cur.filter((x) => x !== unitId) : [...cur, unitId] };
  });

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await unusedApi.pending()); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function ret(id: string) {
    setBusyId(id);
    try { await unusedApi.returnToStock(id, unitsFor(id)); toast.success(W.toastReceived); setPicked((p) => ({ ...p, [id]: [] })); load(); }
    catch (e: any) { toast.error(e.message); } finally { setBusyId(null); }
  }
  async function confirmDoa() {
    if (!doaTarget) return;
    setBusyId(doaTarget.id);
    try { await unusedApi.markDoa(doaTarget.id, unitsFor(doaTarget.id)); toast.success(W.toastDoa); setPicked((p) => ({ ...p, [doaTarget.id]: [] })); setDoaTarget(null); load(); }
    catch (e: any) { toast.error(e.message); } finally { setBusyId(null); }
  }

  return (
    <div className="p-6 space-y-5">
      <PageHeader title={W.title} subtitle={W.subtitle} icon={RefreshCw} />
      <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-border bg-background">
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{RT.col.request}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{RT.col.rma}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{RT.col.items}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{RT.col.warehouseAction}</th>
          </tr></thead>
          <tbody className="divide-y divide-border">
            {loading ? [...Array(3)].map((_, i) => <tr key={i}>{[...Array(4)].map((_, j) => <td key={j} className="px-4 py-3"><Skeleton className="h-4" /></td>)}</tr>)
              : rows.length === 0 ? <tr><td colSpan={4} className="px-4 py-12 text-center text-muted-foreground">{W.empty}</td></tr>
              : rows.map((r) => (
                <tr key={r.id} className="hover:bg-muted">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{r.refNumber}</td>
                  <td className="px-4 py-3 text-foreground-secondary">{r.rmaCaseNumber ?? '—'}</td>
                  <td className="px-4 py-3 text-foreground-secondary max-w-xs">
                    {r.pendingUnits?.length ? (
                      <div className="space-y-1">
                        {r.pendingUnits.map((u: any) => (
                          <label key={u.stockItemId} className="flex items-center gap-2 text-xs">
                            <input type="checkbox" checked={picked[r.id]?.includes(u.stockItemId) ?? false} onChange={() => toggle(r.id, u.stockItemId)} />
                            <span>{u.stock?.product?.code ?? '—'}</span>
                            <span className="font-mono text-muted-foreground">{u.stock?.serialNumber ?? t(W.qty, { qty: u.quantity })}</span>
                            <span className="text-muted-foreground">{u.usage === 'WRONG_ITEM' ? W.wrongItem : W.unused}</span>
                          </label>
                        ))}
                        <p className="text-[11px] text-muted-foreground">{picked[r.id]?.length ? t(W.selected, { count: picked[r.id].length }) : W.noneSelected}</p>
                      </div>
                    ) : <span className="truncate" title={r.items?.map((it: any) => it.product?.code).join(', ')}>{r.items?.map((it: any) => it.product?.code).join(', ')}</span>}
                  </td>
                  <td className="px-4 py-3 space-x-1 whitespace-nowrap">
                    <Button size="sm" className="h-7 bg-primary hover:bg-primary-hover text-white" disabled={busyId === r.id} onClick={() => ret(r.id)}>{W.receiveBack}</Button>
                    <Button size="sm" variant="outline" className="h-7 text-danger-foreground border-danger-border" disabled={busyId === r.id} onClick={() => setDoaTarget(r)}>{W.markDoa}</Button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {/* Confirmation modal — Mark DOA routes goods to RTV and cannot be undone */}
      {doaTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground-secondary/40 p-4" onClick={() => setDoaTarget(null)} role="button" tabIndex={0} onKeyDown={keyActivate}>
          <div className="w-full max-w-md rounded-xl bg-card shadow-xl" onClick={(e) => e.stopPropagation()} role="button" tabIndex={0} onKeyDown={keyActivate}>
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h3 className="font-semibold text-foreground flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-danger-foreground" /> {t(W.doaTitle, { ref: doaTarget.refNumber })}</h3>
              <button className="text-muted-foreground hover:text-foreground-secondary" onClick={() => setDoaTarget(null)} aria-label={m.common.actions.close}><X className="h-4 w-4" /></button>
            </div>
            <div className="px-5 py-4">
              <p className="text-sm text-foreground-secondary">
                {picked[doaTarget.id]?.length ? t(W.doaBodySelected, { count: picked[doaTarget.id].length }) : W.doaBodyAll}{' '}
                {W.doaWarn}
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
              <Button variant="outline" size="sm" onClick={() => setDoaTarget(null)}>{m.common.actions.cancel}</Button>
              <Button size="sm" className="bg-destructive hover:bg-destructive/90 text-white" disabled={busyId === doaTarget.id} onClick={confirmDoa}>{W.confirmDoa}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
