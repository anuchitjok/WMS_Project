'use client';

// Row 7 (Left) — Top Low Stock SKU. Reuses existing /dashboard/stats.lowStockAlerts
// (per-product available vs minStock). Read-only.
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { ChevronRight } from 'lucide-react';
import { useT } from '@/i18n';

export interface LowStockItem {
  id: string;
  code: string;
  name: string;
  available: number;
  minStock: number;
}

export function LowStockTable({ items, loading, limit = 6 }: { items?: LowStockItem[]; loading?: boolean; limit?: number }) {
  const { m } = useT();
  const L = m.dashboard.lowStock;
  const rows = [...(items ?? [])]
    .sort((a, b) => (b.minStock - b.available) - (a.minStock - a.available))
    .slice(0, limit);

  return (
    <div className="h-full bg-card border border-border rounded-xl p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-foreground uppercase tracking-wide">{L.title}</h2>
        <Link href="/reports?tab=balance" className="text-xs font-medium text-primary hover:text-primary flex items-center gap-0.5">
          {m.common.actions.viewAll} <ChevronRight className="h-3 w-3" />
        </Link>
      </div>

      {loading ? (
        <div className="space-y-1">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
      ) : !rows.length ? (
        <p className="text-sm text-muted-foreground py-8 text-center">{L.empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <th className="pb-2 pr-2 font-semibold">{L.skuProduct}</th>
                <th className="pb-2 px-2 text-right font-semibold">{L.avail}</th>
                <th className="pb-2 px-2 text-right font-semibold" title={L.minHint}>{L.min}</th>
                <th className="pb-2 pl-2 text-right font-semibold">{L.gap}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((p) => {
                const gap = p.minStock - p.available;
                return (
                  <tr key={p.id} className="hover:bg-danger-subtle/40">
                    <td className="py-2 pr-2 min-w-0">
                      <p className="font-mono text-xs font-bold text-foreground">{p.code}</p>
                      <p className="text-xs text-muted-foreground truncate max-w-[16rem]">{p.name}</p>
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums font-semibold text-danger-foreground">{p.available}</td>
                    <td className="py-2 px-2 text-right tabular-nums text-muted-foreground">{p.minStock}</td>
                    <td className="py-2 pl-2 text-right">
                      <span className={cn('inline-block rounded-md px-2 py-0.5 text-xs font-bold tabular-nums',
                        gap > 0 ? 'bg-danger-subtle text-danger-foreground' : 'bg-muted text-muted-foreground')}>
                        −{gap}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
