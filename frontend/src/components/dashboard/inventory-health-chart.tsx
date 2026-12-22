'use client';

// Inventory Health — light enterprise styling: clean stacked bar + aligned legend.
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import type { InventoryHealth } from '@/lib/api';
import { useT } from '@/i18n';

const SEGMENTS: { key: keyof InventoryHealth; bar: string; dot: string }[] = [
  { key: 'available',  bar: 'bg-primary', dot: 'bg-primary' },
  { key: 'reserved',   bar: 'bg-info',    dot: 'bg-info' },
  { key: 'picked',     bar: 'bg-info',  dot: 'bg-info' },
  { key: 'qcHold',     bar: 'bg-warning',   dot: 'bg-warning' },
  { key: 'rtvPending', bar: 'bg-destructive',     dot: 'bg-destructive' },
];

export function InventoryHealthChart({ data, loading }: { data?: InventoryHealth; loading?: boolean }) {
  const { m, t, fmt } = useT();
  const d = m.dashboard;
  const total = data ? SEGMENTS.reduce((s, seg) => s + (data[seg.key] || 0), 0) : 0;

  return (
    <div className="h-full bg-card border border-border rounded-xl p-5 shadow-sm">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-sm font-semibold text-foreground uppercase tracking-wide">{d.health.title}</h2>
        {!loading && <span className="text-xs font-medium text-muted-foreground">{t(d.health.units, { count: fmt.number(total) })}</span>}
      </div>

      {loading ? (
        <Skeleton className="h-2.5 w-full rounded-full" />
      ) : total === 0 ? (
        <p className="text-sm text-muted-foreground py-6 text-center">{d.health.noData}</p>
      ) : (
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted gap-px">
          {SEGMENTS.map((seg) => {
            const v = data![seg.key] || 0;
            const pct = (v / total) * 100;
            return pct > 0 ? <div key={seg.key} className={cn('h-full first:rounded-l-full last:rounded-r-full', seg.bar)} style={{ width: `${pct}%` }} title={`${d.metrics[seg.key]}: ${fmt.number(v)}`} /> : null;
          })}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-4 mt-6">
        {SEGMENTS.map((seg) => (
          <div key={seg.key} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span className={cn('w-2.5 h-2.5 rounded-full flex-shrink-0', seg.dot)} />
              <span className="text-xs font-medium text-muted-foreground truncate">{d.metrics[seg.key]}</span>
            </div>
            {loading ? <Skeleton className="h-7 w-10" /> : <span className="text-2xl font-bold text-foreground tabular-nums leading-none">{fmt.number(data?.[seg.key] ?? 0)}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
