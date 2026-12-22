'use client';

import { useEffect, useState, useCallback } from 'react';
import { Trash2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { scrapApi, localizeError} from '@/lib/api';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { ReasonCodeField, reasonFilled, type ReasonValue } from '@/components/reason-code-field';
import { StockPicker, type PickedStock } from '@/components/inventory/stock-picker';
import { labelOf, useT } from '@/i18n';
import { keyActivate } from '@/lib/a11y';
import { statusClasses } from '@/lib/status';
import { SortableTh, useTableSort } from '@/components/ui/sortable-th';

// Same list the server accepts (stock-state ON_HAND_UNCOMMITTED).
const SCRAPPABLE = ['AVAILABLE', 'QUARANTINE', 'DAMAGED', 'DOA', 'RTV_PENDING', 'RETURNED_UNUSED'];

const SCRAP_FLOW: Record<string, string[]> = {
  PENDING_REVIEW: ['APPROVED', 'REJECTED'],
  APPROVED: ['DISPOSED', 'CANCELLED'],
};

const STATUS_COLOR: Record<string, string> = Object.fromEntries(
  ['PENDING_REVIEW', 'APPROVED', 'DISPOSED', 'REJECTED', 'CANCELLED'].map((s) => [s, statusClasses(s)]),
);

const DISPOSAL_OPTIONS = ['Destroy', 'Shred', 'Recycle', 'Donate', 'Other'];

// U05: Approved and Disposed are different steps — only disposal removes stock.
// The per-status stock note lives in the scrap messages (stockNote).

export default function ScrapPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ reason: '', description: '', disposalMethod: '', quantity: 1 });
  const [unit, setUnit] = useState<PickedStock | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reason, setReason] = useState<ReasonValue>({});
  const [disposeTarget, setDisposeTarget] = useState<any | null>(null);
  const [dispose, setDispose] = useState({ method: '', notes: '' });
  const [disposing, setDisposing] = useState(false);
  const { m, t } = useT();
  const S = m.scrap;
  const statusLabel = (s: string) => labelOf(m.status.scrap, s);
  const disposalLabel = (d: string) => (S.disposal as Record<string, string>)[d] ?? d;
  const stockNote = (s: string) => (S.stockNote as Record<string, string>)[s];

  const { sort, toggle: toggleSort, sorted: sortedRows } = useTableSort<any, 'ref' | 'product' | 'reason' | 'disposal' | 'qty' | 'requestedBy' | 'status'>(rows, {
    ref: (c) => c.refNumber,
    product: (c) => c.stockItem?.product?.name,
    reason: (c) => c.reason,
    disposal: (c) => (c.disposalMethod ? disposalLabel(c.disposalMethod) : null),
    qty: (c) => Number(c.quantity ?? 0),
    requestedBy: (c) => c.requestedBy?.fullName,
    status: (c) => c.status,
  }, { key: 'ref', dir: 'desc' });

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await scrapApi.list(filterStatus || undefined)); }
    finally { setLoading(false); }
  }, [filterStatus]);

  useEffect(() => { load(); }, [load]);

  async function advance(c: any, nextStatus: string) {
    if (nextStatus === 'DISPOSED') {
      setDispose({ method: c.disposalMethod ?? '', notes: '' });
      setDisposeTarget(c);
      return;
    }
    try {
      await scrapApi.updateStatus(c.id, nextStatus);
      toast.success(t(S.toast.moved, { status: statusLabel(nextStatus) }));
      load();
    } catch (e: any) { toast.error(localizeError(e)); }
  }

  async function confirmDispose() {
    if (!disposeTarget || !dispose.method.trim()) return;
    setDisposing(true);
    try {
      await scrapApi.updateStatus(disposeTarget.id, 'DISPOSED', { disposalMethod: dispose.method.trim(), notes: dispose.notes.trim() || undefined });
      toast.success(t(S.toast.disposed, { ref: disposeTarget.refNumber }));
      setDisposeTarget(null);
      load();
    } catch (e: any) { toast.error(localizeError(e)); }
    finally { setDisposing(false); }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!unit || !reasonFilled(reason)) { toast.error(S.toast.pickUnit); return; }
    const qty = Number(form.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > unit.quantity) { toast.error(t(S.toast.qtyRange, { max: unit.quantity })); return; }
    setSubmitting(true);
    try {
      await scrapApi.create({ ...form, ...reason, stockItemId: unit.id, reason: reason.reason?.trim(), quantity: qty });
      setReason({});
      toast.success(S.toast.created);
      setShowCreate(false);
      setForm({ reason: '', description: '', disposalMethod: '', quantity: 1 });
      setUnit(null);
      load();
    } catch (e: any) { toast.error(localizeError(e)); }
    finally { setSubmitting(false); }
  }

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <PageHeader
        title={S.title}
        subtitle={S.subtitle}
        icon={Trash2}
      />

      {/* Toolbar */}
      <div className="flex flex-wrap gap-3 items-center">
        <select
          className="border border-border rounded-lg px-3 py-2 text-sm bg-card"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="">{S.allStatus}</option>
          {['PENDING_REVIEW', 'APPROVED', 'DISPOSED', 'REJECTED', 'CANCELLED'].map((s) => (
            <option key={s} value={s}>{statusLabel(s)}</option>
          ))}
        </select>
        <Button className="bg-destructive hover:bg-destructive/90 text-white ml-auto" onClick={() => setShowCreate(true)}>
          <Plus className="w-4 h-4 mr-1" /> {S.newCase}
        </Button>
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-foreground/40 flex items-center justify-center">
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">{S.newCase}</h2>
              <button onClick={() => setShowCreate(false)} aria-label={m.common.actions.close}><X className="w-5 h-5 text-muted-foreground" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <StockPicker value={unit} onChange={(u) => { setUnit(u); setForm((f) => ({ ...f, quantity: 1 })); }} allowedStatuses={SCRAPPABLE} label={S.stockUnit} />
              <ReasonCodeField category="SCRAP" label={S.reason} value={reason} onChange={setReason} placeholder={S.reasonPlaceholder} />
              <div>
                <label className="text-xs font-medium text-foreground-secondary block mb-1">{S.description}</label>
                <Input placeholder={S.descriptionPlaceholder} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-foreground-secondary block mb-1">{S.disposalMethod}</label>
                  <select className="w-full border border-border rounded-lg px-3 py-2 text-sm" value={form.disposalMethod} onChange={(e) => setForm({ ...form, disposalMethod: e.target.value })}>
                    <option value="">{S.select}</option>
                    {DISPOSAL_OPTIONS.map((o) => <option key={o} value={o}>{disposalLabel(o)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-foreground-secondary block mb-1">{S.quantity}</label>
                  <Input type="number" min={1} max={unit?.quantity} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: +e.target.value })} />
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setShowCreate(false)}>{m.common.actions.cancel}</Button>
                <Button type="submit" className="flex-1 bg-destructive hover:bg-destructive/90 text-white" disabled={submitting}>
                  {submitting ? S.creating : S.create}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dispose modal — disposal is the step that removes the goods from stock */}
      {disposeTarget && (
        <div className="fixed inset-0 z-50 bg-foreground/40 flex items-center justify-center p-4" onClick={() => setDisposeTarget(null)} role="button" tabIndex={0} onKeyDown={keyActivate}>
          <div role="dialog" aria-label={S.dispose.dialog} className="bg-card rounded-2xl shadow-2xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()} tabIndex={0} onKeyDown={keyActivate}>
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">{t(S.dispose.title, { ref: disposeTarget.refNumber })}</h2>
              <button aria-label={m.common.actions.close} onClick={() => setDisposeTarget(null)}><X className="w-5 h-5 text-muted-foreground" /></button>
            </div>
            <div className="space-y-3">
              <p className="text-sm text-foreground-secondary">
                {t(S.dispose.body, { qty: disposeTarget.quantity })}
              </p>
              <div>
                <label htmlFor="dispose-method" className="text-xs font-medium text-foreground-secondary block mb-1">{S.disposalMethodReq}</label>
                <select id="dispose-method" className="w-full border border-border rounded-lg px-3 py-2 text-sm" value={dispose.method} onChange={(e) => setDispose({ ...dispose, method: e.target.value })}>
                  <option value="">{S.select}</option>
                  {[...new Set([...DISPOSAL_OPTIONS, ...(dispose.method ? [dispose.method] : [])])].map((o) => <option key={o} value={o}>{disposalLabel(o)}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="dispose-notes" className="text-xs font-medium text-foreground-secondary block mb-1">{S.dispose.evidence}</label>
                <Input id="dispose-notes" placeholder={S.dispose.evidencePlaceholder} value={dispose.notes} onChange={(e) => setDispose({ ...dispose, notes: e.target.value })} />
              </div>
              {!dispose.method && <p className="text-xs text-warning-foreground">{S.dispose.stillNeeded}</p>}
              <div className="flex gap-2 pt-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setDisposeTarget(null)}>{m.common.actions.cancel}</Button>
                <Button className="flex-1 bg-destructive hover:bg-destructive/90 text-white" disabled={disposing || !dispose.method} onClick={confirmDispose}>
                  {disposing ? S.dispose.disposing : S.dispose.dispose}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-card rounded-xl border border-border shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="table-head">
            <tr className="border-b border-border">
              <SortableTh sortKey="ref" sort={sort} onSort={toggleSort} className="px-4 py-cell">{S.col.ref}</SortableTh>
              <SortableTh sortKey="product" sort={sort} onSort={toggleSort} className="px-4 py-cell">{S.col.product}</SortableTh>
              <SortableTh sortKey="reason" sort={sort} onSort={toggleSort} className="px-4 py-cell">{S.col.reason}</SortableTh>
              <SortableTh sortKey="disposal" sort={sort} onSort={toggleSort} className="px-4 py-cell">{S.col.disposal}</SortableTh>
              <SortableTh sortKey="qty" sort={sort} onSort={toggleSort} className="px-4 py-cell">{S.col.qty}</SortableTh>
              <SortableTh sortKey="requestedBy" sort={sort} onSort={toggleSort} className="px-4 py-cell">{S.col.requestedBy}</SortableTh>
              <SortableTh sortKey="status" sort={sort} onSort={toggleSort} className="px-4 py-cell">{S.col.status}</SortableTh>
              <th className="text-left px-4 py-cell">{S.col.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading
              ? [...Array(4)].map((_, i) => (
                  <tr key={i}>{[...Array(8)].map((_, j) => <td key={j} className="px-4 py-cell"><Skeleton className="h-4" /></td>)}</tr>
                ))
              : rows.length === 0
              ? <tr><td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">{S.empty}</td></tr>
              : sortedRows.map((c: any) => (
                  <tr key={c.id} className="hover:bg-muted">
                    <td className="px-4 py-cell font-mono text-xs font-semibold text-danger-foreground">{c.refNumber}</td>
                    <td className="px-4 py-cell">
                      <p className="font-medium text-foreground">{c.stockItem?.product?.name ?? '—'}</p>
                      <p className="text-xs text-muted-foreground">{c.stockItem?.serialNumber ?? c.stockItem?.product?.code ?? '—'}</p>
                    </td>
                    <td className="px-4 py-cell text-foreground-secondary max-w-[140px] truncate">{c.reason}</td>
                    <td className="px-4 py-cell text-foreground-secondary">{c.disposalMethod ? disposalLabel(c.disposalMethod) : '—'}</td>
                    <td className="px-4 py-cell text-foreground-secondary">{c.quantity}</td>
                    <td className="px-4 py-cell text-foreground-secondary">{c.requestedBy?.fullName ?? '—'}</td>
                    <td className="px-4 py-cell">
                      <Badge variant="outline" className={STATUS_COLOR[c.status] ?? 'bg-muted text-foreground-secondary'}>
                        {statusLabel(c.status)}
                      </Badge>
                      {stockNote(c.status) && <p className="mt-1 text-xs text-muted-foreground">{stockNote(c.status)}</p>}
                    </td>
                    <td className="px-4 py-cell">
                      <div className="flex gap-1 flex-wrap">
                        {(SCRAP_FLOW[c.status] ?? []).map((next) => (
                          <Button
                            key={next}
                            size="sm"
                            className={`h-7 text-xs ${next === 'REJECTED' || next === 'CANCELLED' ? 'bg-border text-foreground-secondary hover:bg-border-strong' : 'bg-destructive hover:bg-destructive/90 text-white'}`}
                            onClick={() => advance(c, next)}
                          >
                            {next === 'DISPOSED' ? S.dispose.disposeDots : statusLabel(next)}
                          </Button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
