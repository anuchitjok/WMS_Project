'use client';

import { useEffect, useState, useCallback } from 'react';
import { Calculator } from 'lucide-react';
import { toast } from 'sonner';
import { cycleCountApi } from '@/lib/api';
import { PageHeader } from '@/components/layout/page-header';
import { RetiredNotice } from '@/components/layout/retired-notice';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/utils';
import { keyActivate } from '@/lib/a11y';

const ACTIVE = ['OPEN', 'IN_PROGRESS', 'REVIEW'];

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'bg-muted text-foreground-secondary', IN_PROGRESS: 'bg-warning-subtle text-warning-foreground',
  REVIEW: 'bg-warning-subtle text-warning-foreground', APPROVED: 'bg-accent text-primary',
  CLOSED: 'bg-border text-foreground-secondary', CANCELLED: 'bg-danger-subtle text-danger-foreground',
};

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
    try { setSelected(await cycleCountApi.get(id)); } catch (e: any) { toast.error(e.message); }
  }

  async function cancelSession() {
    if (!window.confirm('Cancel this count? Counted stock is unlocked and no variance is applied.')) return;
    try { await cycleCountApi.cancel(selected.id); toast.success('Count cancelled — stock unlocked'); setSelected(await cycleCountApi.get(selected.id)); load(); }
    catch (e: any) { toast.error(e.message); }
  }

  return (
    <div className="p-6 space-y-5">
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
                  {ACTIVE.includes(selected.status) && <Button size="sm" variant="outline" onClick={cancelSession}>Cancel count &amp; release stock</Button>}
                </div>
              </div>
              <div className="overflow-x-auto max-h-[55vh] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-background">
                    <tr className="border-b border-border">
                      <th className="text-left px-3 py-2 font-medium text-foreground-secondary">Product</th>
                      <th className="text-left px-3 py-2 font-medium text-foreground-secondary">Location</th>
                      <th className="text-center px-3 py-2 font-medium text-foreground-secondary">Expected</th>
                      <th className="text-center px-3 py-2 font-medium text-foreground-secondary">Counted</th>
                      <th className="text-center px-3 py-2 font-medium text-foreground-secondary">Variance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {selected.lines?.map((l: any) => (
                      <tr key={l.id} className={l.excludedAt ? 'opacity-50' : l.conflictReason ? 'bg-warning-subtle/60' : l.variance !== 0 && l.countedQty !== null ? 'bg-danger-subtle/50' : ''}>
                        <td className="px-3 py-2 text-sm text-foreground-secondary">
                          {l.productName ?? l.productCode ?? l.productId.slice(-8)}
                          {l.productCode && l.productName && <span className="block text-xs text-muted-foreground font-mono">{l.productCode}</span>}
                          {l.conflictReason && <span className="block text-xs text-warning-foreground">{l.conflictReason}</span>}
                          {l.excludedAt && <span className="block text-xs text-muted-foreground">{l.notes ?? 'Excluded from count'}</span>}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{l.locationKey || '—'}</td>
                        <td className="px-3 py-2 text-center font-medium">{l.expectedQty}</td>
                        <td className="px-3 py-2 text-center">
                          {l.excludedAt || l.countedQty === null ? <span className="text-muted-foreground">—</span> : <span className="font-medium">{l.countedQty}</span>}
                        </td>
                        <td className="px-3 py-2 text-center">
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
    </div>
  );
}
