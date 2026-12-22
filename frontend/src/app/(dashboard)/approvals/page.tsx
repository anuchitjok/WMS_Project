'use client';

// Global Approval Workspace.
// Canonical home for request approvals (moved from /approval, which now redirects here).
// Governance surface — decisions are recorded by the backend approval flow.
// P4: View details drawer (4.3), row checkboxes + bulk approve/reject (4.4),
// delivery method on each row (4.7).

import { useEffect, useState, useCallback } from 'react';
import { ShieldCheck, X, AlertTriangle, CheckCircle2, Eye, XCircle, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { requestsApi, localizeError } from '@/lib/api';
import { requestsApiP4, BULK_APPROVE_MAX, type BulkApproveResponse } from '@/lib/api-requests';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { RequestDetailDrawer } from '@/components/requests/request-detail-drawer';
import { PickLocationDialog } from '@/components/requests/pick-location-dialog';
import { DeliveryMethodBadge } from '@/components/requests/delivery-method-badge';
import { REQUEST_STATUS_COLORS } from '@/lib/utils';
import type { RequestStatus } from '@/types';
import { labelOf, useT } from '@/i18n';
import { keyActivate } from '@/lib/a11y';

const PENDING: string[] = ['SUBMITTED', 'PENDING_APPROVAL'];
const TH = 'text-left px-4 py-3 text-xs uppercase tracking-wide font-medium text-muted-foreground';

function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode }) {
  const { m } = useT();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground-secondary/40 p-4" onClick={onClose} role="button" tabIndex={0} onKeyDown={keyActivate}>
      <div className="w-full max-w-md rounded-xl bg-card shadow-xl" onClick={(e) => e.stopPropagation()} role="button" tabIndex={0} onKeyDown={keyActivate}>
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h3 className="font-semibold text-foreground">{title}</h3>
          <button className="text-muted-foreground hover:text-foreground-secondary" onClick={onClose} aria-label={m.common.actions.close}><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-3 px-5 py-4">{children}</div>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>
      </div>
    </div>
  );
}

export default function ApprovalsWorkspacePage() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  // Request currently being rejected (drives the reason modal).
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  // P4 4.3 / 4.4
  const [detailId, setDetailId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkMode, setBulkMode] = useState<'approve' | 'reject' | null>(null);
  const [bulkReason, setBulkReason] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkApproveResponse | null>(null);
  // PR6: approve while choosing pick locations
  const [pickTarget, setPickTarget] = useState<{ id: string; ref: string } | null>(null);
  const { m, t, fmt } = useT();
  const A = m.approvals;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [submitted, pending] = await Promise.all([
        requestsApi.list({ status: 'SUBMITTED', limit: 50 }),
        requestsApi.list({ status: 'PENDING_APPROVAL', limit: 50 }),
      ]);
      const next = [...submitted.data, ...pending.data];
      setRows(next);
      // Keep only selections that are still pending after a refresh.
      setSelected((prev) => new Set([...prev].filter((id) => next.some((r) => r.id === id))));
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const selectable = rows.filter((r) => PENDING.includes(r.status)).slice(0, BULK_APPROVE_MAX);
  const allSelected = selectable.length > 0 && selectable.every((r) => selected.has(r.id));

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else if (next.size < BULK_APPROVE_MAX) next.add(id);
      return next;
    });
  }
  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(selectable.map((r) => r.id)));
  }

  async function approve(id: string) {
    setBusyId(id);
    try {
      await requestsApi.approve(id, true);
      toast.success(A.toast.approved);
      setDetailId(null);
      load();
    } catch (e: any) { toast.error(localizeError(e)); } finally { setBusyId(null); }
  }

  async function confirmReject() {
    if (!rejectTarget) return;
    const reason = rejectReason.trim();
    if (!reason) { toast.error(A.toast.reasonRequired); return; }
    setBusyId(rejectTarget.id);
    try {
      await requestsApi.approve(rejectTarget.id, false, reason);
      toast.success(A.toast.rejected);
      setRejectTarget(null);
      setRejectReason('');
      setDetailId(null);
      load();
    } catch (e: any) { toast.error(localizeError(e)); } finally { setBusyId(null); }
  }

  async function confirmBulk() {
    if (!bulkMode || selected.size === 0) return;
    const approveAll = bulkMode === 'approve';
    const reason = bulkReason.trim();
    if (!approveAll && !reason) { toast.error(A.toast.reasonRequired); return; }
    setBulkBusy(true);
    try {
      const res = await requestsApiP4.bulkApprove([...selected], approveAll, approveAll ? undefined : reason);
      setBulkMode(null);
      setBulkReason('');
      setSelected(new Set());
      setBulkResult(res);
      load();
    } catch (e: any) { toast.error(localizeError(e)); } finally { setBulkBusy(false); }
  }

  // Requests approved at a step that still waits on a later approval step.
  const nextStepCount = bulkResult?.results.filter((r) => r.ok && r.status === 'PENDING_APPROVAL').length ?? 0;

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <PageHeader title={A.title} subtitle={A.subtitle} icon={ShieldCheck} />

      {/* Bulk action bar — appears once something is selected */}
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-success-border bg-accent px-4 py-2.5">
          <span className="text-sm font-medium text-primary">{t(A.selected, { count: selected.size })}</span>
          <button className="text-sm text-muted-foreground underline-offset-2 hover:underline" onClick={() => setSelected(new Set())}>{A.clearSelection}</button>
          <div className="ml-auto flex gap-2">
            <Button size="sm" className="h-8 bg-primary hover:bg-primary-hover text-white" onClick={() => setBulkMode('approve')}>
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />{A.bulkApprove}
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-danger-foreground border-danger-border bg-card" onClick={() => { setBulkMode('reject'); setBulkReason(''); }}>
              <XCircle className="h-3.5 w-3.5 mr-1" />{A.bulkReject}
            </Button>
          </div>
        </div>
      )}

      <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="table-head"><tr className="border-b border-border">
              <th className="w-10 px-4 py-cell">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary align-middle"
                  checked={allSelected}
                  disabled={selectable.length === 0}
                  onChange={toggleAll}
                  aria-label={A.selectAll}
                  title={A.selectAll}
                />
              </th>
              <th className={TH}>{A.col.request}</th>
              <th className={TH}>{A.col.requester}</th>
              <th className={TH}>{A.col.rma}</th>
              <th className={TH}>{m.requests.deliveryCol}</th>
              <th className={TH}>{A.col.stockCheck}</th>
              <th className={TH}>{A.col.status}</th>
              <th className={TH}>{A.col.action}</th>
            </tr></thead>
            <tbody className="divide-y divide-border">
              {loading && rows.length === 0 ? [...Array(4)].map((_, i) => <tr key={i}>{[...Array(8)].map((_, j) => <td key={j} className="px-4 py-cell"><Skeleton className="h-4" /></td>)}</tr>)
                : rows.length === 0 ? <tr><td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">{A.empty}</td></tr>
                : rows.map((r) => (
                  <tr key={r.id} className={selected.has(r.id) ? 'bg-accent/40' : 'hover:bg-muted'}>
                    <td className="px-4 py-cell">
                      {PENDING.includes(r.status) && (
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-primary align-middle"
                          checked={selected.has(r.id)}
                          onChange={() => toggle(r.id)}
                          aria-label={t(A.selectRow, { ref: r.refNumber })}
                        />
                      )}
                    </td>
                    <td className="px-4 py-cell">
                      <span className="font-mono text-xs font-semibold text-primary">{r.refNumber}</span>
                      <span className="block text-xs text-muted-foreground whitespace-nowrap">{fmt.dateTime(r.createdAt)}</span>
                    </td>
                    <td className="px-4 py-cell text-foreground-secondary">{r.requester?.fullName}<br /><span className="text-xs text-muted-foreground">{r.department}</span></td>
                    <td className="px-4 py-cell text-foreground-secondary">{r.rmaCaseNumber ?? '—'}</td>
                    <td className="px-4 py-cell"><DeliveryMethodBadge value={r.deliveryMethod} /></td>
                    <td className="px-4 py-cell">
                      {r.stockOk ? (
                        <Badge variant="outline" className="border-success-border bg-accent text-primary gap-1">
                          <CheckCircle2 className="h-3 w-3" /> {A.stockAvailable}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-warning-border bg-warning-subtle text-warning-foreground gap-1"
                          title={(r.stockShortages ?? []).map((s: any) => t(A.shortLine, { name: s.productName, need: s.requested, have: s.available })).join('\n')}
                        >
                          <AlertTriangle className="h-3 w-3" /> {t(A.short, { count: r.stockShortages?.length ?? 0 })}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-cell"><Badge variant="outline" className={REQUEST_STATUS_COLORS[r.status as RequestStatus]}>{labelOf(m.status.request, r.status)}</Badge></td>
                    <td className="px-4 py-cell space-x-1 whitespace-nowrap">
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-foreground-secondary" onClick={() => setDetailId(r.id)}>
                        <Eye className="h-3.5 w-3.5 mr-1" />{A.viewDetails}
                      </Button>
                      <Button size="sm" className="h-7 bg-primary hover:bg-primary-hover text-white" disabled={busyId === r.id} onClick={() => approve(r.id)}>{A.approve}</Button>
                      <Button size="sm" variant="outline" className="h-7 px-2 text-foreground-secondary" disabled={busyId === r.id} title={A.pick.openTitle}
                        onClick={() => setPickTarget({ id: r.id, ref: r.refNumber })}>
                        <MapPin className="h-3.5 w-3.5 mr-1" />{A.pick.open}
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 text-danger-foreground border-danger-border" disabled={busyId === r.id} onClick={() => { setRejectTarget(r); setRejectReason(''); }}>{A.reject}</Button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* P4 4.3 — request detail drawer (Approve / Reject available from inside) */}
      <RequestDetailDrawer
        requestId={detailId}
        onClose={() => setDetailId(null)}
        footer={(req) => PENDING.includes(req.status) ? (
          <>
            <Button size="sm" variant="outline" className="text-danger-foreground border-danger-border" disabled={busyId === req.id}
              onClick={() => { setRejectTarget(req); setRejectReason(''); }}>{A.reject}</Button>
            <Button size="sm" variant="outline" className="text-foreground-secondary" disabled={busyId === req.id} title={A.pick.openTitle}
              onClick={() => setPickTarget({ id: req.id, ref: req.refNumber })}>
              <MapPin className="h-3.5 w-3.5 mr-1" />{A.pick.open}
            </Button>
            <Button size="sm" className="bg-primary hover:bg-primary-hover text-white" disabled={busyId === req.id}
              onClick={() => approve(req.id)}>{A.approve}</Button>
          </>
        ) : null}
      />

      {/* PR6 — approve and choose the rack / slot to pick from */}
      <PickLocationDialog
        requestId={pickTarget?.id ?? null}
        refNumber={pickTarget?.ref}
        onClose={() => setPickTarget(null)}
        onApproved={() => { setPickTarget(null); setDetailId(null); load(); }}
      />

      {/* Reject-reason modal — the reason is recorded and shown to the requester */}
      {rejectTarget && (
        <Modal
          title={t(A.rejectTitle, { ref: rejectTarget.refNumber })}
          onClose={() => setRejectTarget(null)}
          footer={<>
            <Button variant="outline" size="sm" onClick={() => setRejectTarget(null)}>{m.common.actions.cancel}</Button>
            <Button size="sm" className="bg-destructive hover:bg-destructive/90 text-white" disabled={busyId === rejectTarget.id} onClick={confirmReject}>{A.confirmReject}</Button>
          </>}
        >
          <label className="block text-sm text-foreground-secondary">{A.reasonLabel} <span className="text-danger-foreground">*</span></label>
          <textarea
            autoFocus
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder={A.reasonPlaceholder}
            className="w-full resize-none rounded-md border border-border-strong px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-1 focus-visible:ring-ring"
          />
          <p className="text-xs text-muted-foreground">{A.reasonHint}</p>
        </Modal>
      )}

      {/* P4 4.4 — bulk confirm (one reason for every selected request when rejecting) */}
      {bulkMode && (
        <Modal
          title={t(bulkMode === 'approve' ? A.bulkApproveTitle : A.bulkRejectTitle, { count: selected.size })}
          onClose={() => { if (!bulkBusy) setBulkMode(null); }}
          footer={<>
            <Button variant="outline" size="sm" disabled={bulkBusy} onClick={() => setBulkMode(null)}>{m.common.actions.cancel}</Button>
            {bulkMode === 'approve' ? (
              <Button size="sm" className="bg-primary hover:bg-primary-hover text-white" disabled={bulkBusy} onClick={confirmBulk}>
                {bulkBusy ? A.processing : A.bulkApprove}
              </Button>
            ) : (
              <Button size="sm" className="bg-destructive hover:bg-destructive/90 text-white" disabled={bulkBusy || !bulkReason.trim()} onClick={confirmBulk}>
                {bulkBusy ? A.processing : A.confirmReject}
              </Button>
            )}
          </>}
        >
          {bulkMode === 'approve' ? (
            <>
              <p className="text-sm text-foreground-secondary">{A.bulkApproveHint}</p>
              <p className="text-xs text-muted-foreground">{A.pick.bulkFifo}</p>
            </>
          ) : (
            <>
              <label className="block text-sm text-foreground-secondary">{A.reasonLabel} <span className="text-danger-foreground">*</span></label>
              <textarea
                autoFocus
                value={bulkReason}
                onChange={(e) => setBulkReason(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder={A.reasonPlaceholder}
                className="w-full resize-none rounded-md border border-border-strong px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-1 focus-visible:ring-ring"
              />
              <p className="text-xs text-muted-foreground">{A.bulkReasonHint}</p>
            </>
          )}
          <p className="text-xs text-muted-foreground font-mono break-words">
            {rows.filter((r) => selected.has(r.id)).map((r) => r.refNumber).join(', ')}
          </p>
        </Modal>
      )}

      {/* P4 4.4 — per-request result summary */}
      {bulkResult && (
        <Modal
          title={A.result.title}
          onClose={() => setBulkResult(null)}
          footer={<Button size="sm" variant="outline" onClick={() => setBulkResult(null)}>{m.common.actions.close}</Button>}
        >
          <ul className="space-y-1 text-sm">
            {bulkResult.approved - nextStepCount > 0 && (
              <li className="flex items-center gap-2 text-primary"><CheckCircle2 className="h-4 w-4" />{t(A.result.approved, { count: bulkResult.approved - nextStepCount })}</li>
            )}
            {nextStepCount > 0 && (
              <li className="flex items-center gap-2 text-foreground-secondary"><ShieldCheck className="h-4 w-4" />{t(A.result.nextStep, { count: nextStepCount })}</li>
            )}
            {bulkResult.rejected > 0 && (
              <li className="flex items-center gap-2 text-foreground-secondary"><XCircle className="h-4 w-4" />{t(A.result.rejected, { count: bulkResult.rejected })}</li>
            )}
            {bulkResult.failed > 0 && (
              <li className="flex items-center gap-2 text-danger-foreground"><AlertTriangle className="h-4 w-4" />{t(A.result.failed, { count: bulkResult.failed })}</li>
            )}
          </ul>
          {bulkResult.failed > 0 && (
            <div className="rounded-lg border border-danger-border bg-danger-subtle px-3 py-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-danger-foreground mb-1">{A.result.failedList}</p>
              <ul className="space-y-1 text-sm text-danger-foreground max-h-48 overflow-y-auto">
                {bulkResult.results.filter((r) => !r.ok).map((r) => (
                  <li key={r.id}><span className="font-mono font-semibold">{r.refNumber ?? r.id}</span> — {localizeError(r.error ?? '')}</li>
                ))}
              </ul>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
