'use client';

import { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { toast } from 'sonner';
import { fulfillmentApi } from '@/lib/api';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { REQUEST_STATUS_COLORS } from '@/lib/utils';
import type { RequestStatus } from '@/types';
import { labelOf, useT } from '@/i18n';
import { RequestQrButton } from '@/components/documents/request-qr-dialog';
import { keyActivate } from '@/lib/a11y';

export default function HandoverPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  // Task currently being handed over (drives the confirmation modal).
  const [confirmTarget, setConfirmTarget] = useState<any | null>(null);
  const [receiver, setReceiver] = useState('');
  const [busy, setBusy] = useState(false);
  const { m, t } = useT();
  const H = m.fulfillment.handover;

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await fulfillmentApi.handoverQueue()); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  function openConfirm(r: any) {
    setConfirmTarget(r);
    setReceiver(r.requester?.fullName ?? '');
  }

  async function confirmHandover() {
    if (!confirmTarget) return;
    const name = receiver.trim();
    if (!name) { toast.error(H.needReceiver); return; }
    setBusy(true);
    try {
      await fulfillmentApi.issueToRma(confirmTarget.id, { receiver: name });
      toast.success(H.done);
      setConfirmTarget(null);
      load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="p-6 space-y-5">
      <PageHeader title={H.title} subtitle={H.subtitle} icon={CheckCircle2} />
      <div className="bg-card rounded-xl border border-border shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-border bg-background">
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{H.col.request}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{H.col.receiver}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{H.col.items}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{H.col.status}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{H.col.action}</th>
          </tr></thead>
          <tbody className="divide-y divide-border">
            {loading ? [...Array(3)].map((_, i) => <tr key={i}>{[...Array(5)].map((_, j) => <td key={j} className="px-4 py-3"><Skeleton className="h-4" /></td>)}</tr>)
              : rows.length === 0 ? <tr><td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">{H.empty}</td></tr>
              : rows.map((r) => (
                <tr key={r.id} className="hover:bg-muted">
                  <td className="px-4 py-3 font-mono text-xs">
                    <span className="font-semibold text-primary">{r.refNumber}</span>
                    {r.requestRef && <span className="block text-muted-foreground">{r.requestRef}</span>}
                  </td>
                  <td className="px-4 py-3 text-foreground-secondary">{r.requester?.fullName}</td>
                  <td className="px-4 py-3 text-foreground-secondary">{r.items?.length ?? 0}</td>
                  <td className="px-4 py-3"><Badge variant="outline" className={REQUEST_STATUS_COLORS[r.status as RequestStatus]}>{(m.status.fulfillment as Record<string, string>)[r.status] ?? labelOf(m.status.request, r.status)}</Badge></td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Plan P5 5.3: the requester scans this QR and confirms receipt on their phone */}
                      {r.requestRef && <RequestQrButton refNumber={r.requestRef} className="h-7" />}
                      <Button size="sm" className="h-7 bg-primary hover:bg-primary-hover text-white" onClick={() => openConfirm(r)}>{H.confirm}</Button>
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {/* Confirmation modal — handover issues stock to RMA and cannot be undone */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground-secondary/40 p-4" onClick={() => setConfirmTarget(null)} role="button" tabIndex={0} onKeyDown={keyActivate}>
          <div className="w-full max-w-md rounded-xl bg-card shadow-xl" onClick={(e) => e.stopPropagation()} role="button" tabIndex={0} onKeyDown={keyActivate}>
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h3 className="font-semibold text-foreground">{t(H.modalTitle, { ref: confirmTarget.refNumber })}</h3>
              <button className="text-muted-foreground hover:text-foreground-secondary" onClick={() => setConfirmTarget(null)} aria-label={m.common.actions.close}><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-3 px-5 py-4">
              <p className="text-sm text-foreground-secondary">
                {H.issuing} <span className="font-medium text-foreground">{t(H.itemCount, { count: confirmTarget.items?.length ?? 0 })}</span>{' '}
                {H.toRma}
              </p>
              <div className="space-y-1">
                <label className="block text-sm text-foreground-secondary">{H.receiverName} <span className="text-danger-foreground">*</span></label>
                <Input value={receiver} onChange={(e) => setReceiver(e.target.value)} placeholder={H.receiverPlaceholder} />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
              <Button variant="outline" size="sm" onClick={() => setConfirmTarget(null)}>{m.common.actions.cancel}</Button>
              <Button size="sm" className="bg-primary hover:bg-primary-hover text-white" disabled={busy} onClick={confirmHandover}>{H.confirmShort}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
