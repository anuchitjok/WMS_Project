'use client';

import { useEffect, useState, useCallback } from 'react';
import { Calculator } from 'lucide-react';
import { toast } from 'sonner';
import { cycleCountApi, localizeError} from '@/lib/api';
import { PageHeader } from '@/components/layout/page-header';
import { RetiredNotice } from '@/components/layout/retired-notice';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/utils';
import { keyActivate } from '@/lib/a11y';
import { statusClasses } from '@/lib/status';
import { ConfirmDialog, useConfirm } from '@/components/ui/confirm-dialog';
import { useT } from '@/i18n';

const ACTIVE = ['OPEN', 'IN_PROGRESS', 'REVIEW'];

// Tones come from the one status table (lib/status.ts). This screen used to
// call IN_PROGRESS amber and CANCELLED red while every other screen called
// them neutral.
const STATUS_COLORS: Record<string, string> = Object.fromEntries(
  ['OPEN', 'IN_PROGRESS', 'REVIEW', 'APPROVED', 'CLOSED', 'CANCELLED'].map((s) => [s, statusClasses(s)]),
);

export default function CycleCountPage() {
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { setSessions(await cycleCountApi.list()); } catch { setSessions([]); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Phase 2: Cycle Count is retired. New sessions, counting, submit and approve
  // answer 410. Cancel is kept: it is the audited way to end an old count and
  // release the stock rows it locks (no variance is applied).
  async function loadSession(id: string) {
    try { setSelected(await cycleCountApi.get(id)); } catch (e: any) { toast.error(localizeError(e)); }
  }

  const { m } = useT();
  const confirmCancel = useConfirm();
  async function cancelSession() {
    try { await cycleCountApi.cancel(selected.id); toast.success('Count cancelled — stock unlocked'); setSelected(await cycleCountApi.get(selected.id)); load(); }
    catch (e: any) { toast.error(localizeError(e)); throw e; }
  }

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <PageHeader title="Cycle Count (history)" subtitle="Past count sessions and their variances" icon={Calculator} />
      <RetiredNotice feature="Cycle Count"
        extra={sessions.some((x) => ACTIVE.includes(x.status))
          ? <p className="text-warning-foreground">An unfinished count still locks its stock rows. Open it and use <b>Cancel</b> to release them. No variance is applied.</p>
          : undefined} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Session list */}
        <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-background">
            <h3 className="font-semibold text-foreground-secondary text-sm">Sessions ({sessions.length})</h3>
          </div>
          <div className="divide-y divide-border max-h-[60vh] overflow-y-auto">
            {loading ? [...Array(3)].map((_, i) => <div key={i} className="p-3"><Skeleton className="h-10" /></div>)
              : sessions.length === 0 ? <p className="p-8 text-center text-muted-foreground text-sm">No sessions</p>
              : sessions.map((s) => (
                <div key={s.id} onClick={() => loadSession(s.id)}
                  className={`p-3 cursor-pointer hover:bg-muted transition-colors ${selected?.id === s.id ? 'bg-accent border-l-4 border-primary' : ''}`} role="button" tabIndex={0} onKeyDown={keyActivate}>
                  <p className="font-mono text-xs font-semibold text-primary">{s.refNumber}</p>
                  <div className="flex items-center justify-between mt-1">
                    <Badge variant="outline" className={STATUS_COLORS[s.status]}>{s.status}</Badge>
                    <span className="text-xs text-muted-foreground">{s._count?.lines ?? 0} lines</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{formatDate(s.createdAt)}</p>
                </div>
              ))}
          </div>
        </div>

        {/* Count execution */}
        <div className="lg:col-span-2 bg-card rounded-xl border border-border shadow-sm overflow-hidden">
          {!selected ? (
            <div className="flex items-center justify-center h-64 text-muted-foreground">
              <div className="text-center"><Calculator className="h-10 w-10 mx-auto mb-3 opacity-20" /><p className="text-sm">Select a session to begin counting</p></div>
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-border bg-background flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-foreground">{selected.refNumber}</h3>
                  <p className="text-xs text-muted-foreground">
                    {selected.summary?.counted}/{selected.summary?.total} counted · {selected.summary?.varianceCount} variances
                    {selected.summary?.excluded ? ` · ${selected.summary.excluded} excluded` : ''}
                    {['OPEN', 'IN_PROGRESS', 'REVIEW'].includes(selected.status) && ' · counted stock is locked'}
                  </p>
                </div>
                <div className="flex gap-2">
                  {ACTIVE.includes(selected.status) && <Button size="sm" variant="outline" onClick={() => confirmCancel.ask(cancelSession)}>Cancel count &amp; release stock</Button>}
                </div>
              </div>
              <div className="overflow-x-auto max-h-[55vh] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 table-head">
                    <tr className="border-b border-border">
                      <th className="text-left px-3 py-cell">Product</th>
                      <th className="text-left px-3 py-cell">Location</th>
                      <th className="text-center px-3 py-cell">Expected</th>
                      <th className="text-center px-3 py-cell">Counted</th>
                      <th className="text-center px-3 py-cell">Variance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {selected.lines?.map((l: any) => (
                      <tr key={l.id} className={l.excludedAt ? 'opacity-50' : l.conflictReason ? 'bg-warning-subtle/60' : l.variance !== 0 && l.countedQty !== null ? 'bg-danger-subtle/50' : ''}>
                        <td className="px-3 py-cell text-sm text-foreground-secondary">
                          {l.productName ?? l.productCode ?? l.productId.slice(-8)}
                          {l.productCode && l.productName && <span className="block text-xs text-muted-foreground font-mono">{l.productCode}</span>}
                          {l.conflictReason && <span className="block text-xs text-warning-foreground">{l.conflictReason}</span>}
                          {l.excludedAt && <span className="block text-xs text-muted-foreground">{l.notes ?? 'Excluded from count'}</span>}
                        </td>
                        <td className="px-3 py-cell font-mono text-xs text-muted-foreground">{l.locationKey || '—'}</td>
                        <td className="px-3 py-cell text-center font-medium">{l.expectedQty}</td>
                        <td className="px-3 py-cell text-center">
                          {l.excludedAt || l.countedQty === null ? <span className="text-muted-foreground">—</span> : <span className="font-medium">{l.countedQty}</span>}
                        </td>
                        <td className="px-3 py-cell text-center">
                          {l.countedQty !== null && (
                            <span className={l.variance === 0 ? 'text-primary' : 'text-danger-foreground font-semibold'}>
                              {l.variance > 0 ? '+' : ''}{l.variance ?? '—'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmCancel.open}
        busy={confirmCancel.busy}
        onCancel={confirmCancel.cancel}
        onConfirm={confirmCancel.confirm}
        tone="danger"
        title={m.common.confirm.cancelCount.title}
        description={m.common.confirm.cancelCount.body}
        confirmLabel={m.common.confirm.cancelCount.action}
        cancelLabel={m.common.confirm.cancelCount.keep}
      />
    </div>
  );
}
