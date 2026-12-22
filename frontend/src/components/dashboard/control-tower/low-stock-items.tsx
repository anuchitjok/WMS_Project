'use client';

// Section F — Top Low Stock Items. Shared low-stock metric (AVAILABLE units vs
// Product.minStock, else the system default), sorted by shortage. Rows open the
// stock balance report filtered to the SKU.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, PackageSearch } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { useT } from '@/i18n';
import type { DashboardOverview } from '@/lib/api';
import { balanceHref } from './format';
import { EmptyNote, Panel } from './panel';
import { keyActivate } from '@/lib/a11y';

export function LowStockItems({ data, loading, warehouseId }: { data: DashboardOverview | null; loading: boolean; warehouseId?: string }) {
  const { m, fmt } = useT();
  const L = m.dashboard.ct.lowStock;
  const router = useRouter();
  const rows = data?.lowStock.top ?? [];

  return (
    <Panel
      title={L.title}
      subtitle={data && data.lowStock.count > 0 ? `${fmt.number(Math.min(rows.length, data.lowStock.count))} / ${fmt.number(data.lowStock.count)}` : undefined}
      icon={PackageSearch}
      className="h-full scroll-mt-20"
      actions={
        <Link href={balanceHref({ warehouseId })} className="-my-1 inline-flex min-h-6 items-center gap-0.5 rounded px-1 -mx-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {m.common.actions.viewAll} <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      }
    >
      {loading && !data ? (
        <div className="space-y-1.5">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
      ) : rows.length === 0 ? (
        <EmptyNote>{L.empty}</EmptyNote>
      ) : (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="table-head">
              <tr>
                <th className="rounded-l-md px-2 py-cell text-left">{L.product}</th>
                <th className="px-2 py-cell text-left">{L.warehouse}</th>
                <th className="px-2 py-cell text-right">{L.current}</th>
                <th className="px-2 py-cell text-right">{L.min}</th>
                <th className="px-2 py-cell text-right">{L.shortage}</th>
                <th className="rounded-r-md px-2 py-cell text-center">{L.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((p) => {
                const where = p.warehouses.length
                  ? p.warehouses.map((w) => w.code ?? m.dashboard.ct.unassigned).join(', ')
                  : L.noStock;
                return (
                  <tr
                    key={p.id}
                    className="cursor-pointer hover:bg-muted"
                    onClick={() => router.push(balanceHref({ warehouseId, q: p.code }))}
                   tabIndex={0} onKeyDown={keyActivate}>
                    <td className="max-w-[200px] px-2 py-cell.5">
                      <span className="block truncate font-medium text-foreground">{p.code}</span>
                      <span className="block truncate text-xs text-muted-foreground" title={p.name}>{p.name}</span>
                    </td>
                    <td className={cn('max-w-[120px] truncate px-2 py-2.5 text-xs', p.warehouses.length ? 'text-foreground-secondary' : 'text-muted-foreground')} title={where}>{where}</td>
                    <td className="px-2 py-cell.5 text-right tabular-nums text-foreground">{fmt.number(p.available)}</td>
                    <td className="px-2 py-cell.5 text-right tabular-nums text-foreground-secondary" title={p.thresholdSource === 'system' ? L.systemMin : undefined}>
                      {fmt.number(p.minStock)}{p.thresholdSource === 'system' && <span className="text-muted-foreground">*</span>}
                    </td>
                    <td className="px-2 py-cell.5 text-right font-semibold tabular-nums text-danger-foreground">−{fmt.number(p.shortage)}</td>
                    <td className="px-2 py-cell.5 text-center">
                      <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold', p.severity === 'critical' ? 'bg-danger-subtle text-danger-foreground' : 'bg-warning-subtle text-warning-foreground')}>
                        <span className={cn('h-1.5 w-1.5 rounded-full', p.severity === 'critical' ? 'bg-destructive' : 'bg-warning')} />
                        {p.severity === 'critical' ? L.critical : L.warning}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.some((p) => p.thresholdSource === 'system') && (
            <p className="mt-2 px-2 text-xs text-muted-foreground">* {L.systemMin}</p>
          )}
        </div>
      )}
    </Panel>
  );
}
