'use client';

// Phase 4: one list of open work — what to do next, who is responsible, how long it has waited.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ListTodo, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { dashboardApi, type WorkItem } from '@/lib/api';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { getT, labelOf, useT, type Messages } from '@/i18n';

const STAGES = ['Receive', 'Putaway', 'Approve', 'Allocate', 'Fulfil', 'Return', 'Scrap'] as const;

function waited(since: string, now: number, W: Messages['inbox']['work'], t: (s: string, p: Record<string, string | number>) => string) {
  const mins = Math.max(0, Math.floor((now - new Date(since).getTime()) / 60000));
  if (mins < 60) return { text: t(W.mins, { n: mins }), hours: mins / 60 };
  const h = Math.floor(mins / 60);
  if (h < 48) return { text: t(W.hours, { n: h }), hours: h };
  return { text: t(W.days, { n: Math.floor(h / 24) }), hours: h };
}

export default function WorkQueuePage() {
  const [items, setItems] = useState<WorkItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState<string>('');
  const [now, setNow] = useState(() => Date.now());
  const { m, t } = useT();
  const W = m.inbox.work;
  const stageLabel = (s: string) => labelOf(W.stages, s);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await dashboardApi.workQueue();
      setItems(res.items); setCounts(res.counts); setNow(Date.now());
    } catch (e: any) { toast.error(e.message || getT().m.inbox.work.loadFailed); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => (stage ? items.filter((i) => i.stage === stage) : items), [items, stage]);

  return (
    <div className="p-6 space-y-5">
      <PageHeader title={W.title} subtitle={W.subtitle} icon={ListTodo}
        action={<Button variant="outline" onClick={load} disabled={loading} className="gap-1.5"><RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} /> {m.common.actions.refresh}</Button>} />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label={W.stageLabel}>
        <button role="tab" aria-selected={!stage} onClick={() => setStage('')}
          className={cn('rounded-full border px-3 py-1 text-sm', !stage ? 'border-primary bg-accent text-primary' : 'border-border bg-card text-foreground-secondary')}>
          {W.all} <span className="tabular-nums">{items.length}</span>
        </button>
        {STAGES.map((s) => (
          <button key={s} role="tab" aria-selected={stage === s} onClick={() => setStage(s)}
            className={cn('rounded-full border px-3 py-1 text-sm', stage === s ? 'border-primary bg-accent text-primary' : 'border-border bg-card text-foreground-secondary')}>
            {stageLabel(s)} <span className="tabular-nums">{counts[s] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="bg-card rounded-xl border border-border shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-border bg-background">
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{W.col.stage}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{W.col.reference}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{W.col.what}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{W.col.next}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{W.col.responsible}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{W.col.waiting}</th>
          </tr></thead>
          <tbody className="divide-y divide-border">
            {loading ? [...Array(5)].map((_, i) => <tr key={i}>{[...Array(6)].map((_, j) => <td key={j} className="px-4 py-3"><Skeleton className="h-4" /></td>)}</tr>)
              : shown.length === 0 ? <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">{stage ? t(W.nothingIn, { stage: stageLabel(stage) }) : W.nothing}</td></tr>
              : shown.map((i, idx) => {
                const w = waited(i.waitingSince, now, W, t);
                return (
                  <tr key={`${i.stage}-${i.ref}-${idx}`} className="hover:bg-muted">
                    <td className="px-4 py-3 text-foreground-secondary whitespace-nowrap">{stageLabel(i.stage)}</td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{i.ref}</td>
                    <td className="px-4 py-3 text-foreground-secondary">{i.summary}</td>
                    <td className="px-4 py-3"><Link href={i.href} className="text-primary underline underline-offset-2">{i.nextAction}</Link></td>
                    <td className="px-4 py-3 text-foreground-secondary">{i.owner}</td>
                    <td className={cn('px-4 py-3 whitespace-nowrap tabular-nums', w.hours >= 48 ? 'text-danger-foreground font-medium' : w.hours >= 24 ? 'text-warning-foreground' : 'text-foreground-secondary')}>{w.text}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
