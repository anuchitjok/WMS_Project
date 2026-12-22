'use client';

// Row 5 (Right) — Recent Transactions. Reuses existing /dashboard/stats recentAuditLogs
// (the raw latest warehouse audit entries). Read-only.
import { cn } from '@/lib/utils';
import { Skeleton, } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/utils';
import { classifyActivity } from '@/lib/activity-timeline';
import type { AuditLog } from '@/types';
import { useT } from '@/i18n';

const DOMAIN_DOT: Record<string, string> = {
  RECEIVING: 'bg-info', PUTAWAY: 'bg-primary', APPROVAL: 'bg-warning',
  FULFILLMENT: 'bg-info', SHIPMENT: 'bg-warning', RMA: 'bg-destructive',
  INVENTORY: 'bg-border-strong', OTHER: 'bg-border-strong',
};

export function RecentTransactions({ logs, loading }: { logs?: AuditLog[]; loading?: boolean }) {
  const { m, fmt } = useT();
  return (
    <div className="h-full bg-card border border-border rounded-xl p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-foreground uppercase tracking-wide mb-4">{m.dashboard.recent.title}</h2>
      {loading ? (
        <div className="space-y-1">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
      ) : !logs?.length ? (
        <p className="text-sm text-muted-foreground py-8 text-center">{m.dashboard.recent.empty}</p>
      ) : (
        <ul className="divide-y divide-border">
          {logs.map((l) => {
            const meta = classifyActivity(l.action);
            return (
              <li key={l.id} className="flex items-center gap-3 py-2.5">
                <span className={cn('w-2 h-2 rounded-full flex-shrink-0', DOMAIN_DOT[meta.domain] ?? 'bg-border-strong')} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{(m.status.action as Record<string, string>)[l.action] ?? meta.label}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {l.user?.fullName ?? m.common.states.system}{l.entityType ? ` · ${l.entityType}` : ''}
                  </p>
                </div>
                <time className="text-xs text-muted-foreground whitespace-nowrap flex-shrink-0 tabular-nums">{fmt.dateTime(l.createdAt)}</time>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
