'use client';

// Row 4 — Warehouse Activity Timeline (the operational heartbeat).
// Operational events only (receiving/putaway/approval/picking/packing/shipment/RMA) —
// filtered server-side; domain chips filter client-side over already-fetched data.
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/utils';
import { classifyActivity } from '@/lib/activity-timeline';
import type { ActivityEvent } from '@/lib/api';
import { labelOf, useT } from '@/i18n';

const DOMAIN_DOT: Record<string, string> = {
  RECEIVING: 'bg-info', PUTAWAY: 'bg-primary', APPROVAL: 'bg-warning',
  FULFILLMENT: 'bg-info', SHIPMENT: 'bg-warning', RMA: 'bg-destructive',
  INVENTORY: 'bg-border-strong', OTHER: 'bg-border-strong',
};

// Priority order matching the warehouse flow.
const DOMAIN_ORDER = ['RECEIVING', 'PUTAWAY', 'FULFILLMENT', 'SHIPMENT', 'RMA', 'APPROVAL', 'INVENTORY', 'OTHER'];

export function ActivityFeed({
  events,
  loading,
  title,
  maxBodyClass = 'max-h-[420px]',
  showFilters = true,
}: {
  events?: ActivityEvent[];
  loading?: boolean;
  title?: string;
  maxBodyClass?: string;
  showFilters?: boolean;
}) {
  const [filter, setFilter] = useState<string>('ALL');
  const { m, fmt } = useT();
  const domainLabel = (d: string) => labelOf(m.status.domain, d);

  // Pre-classify once.
  const classified = useMemo(
    () => (events ?? []).map((e) => ({ e, meta: classifyActivity(e.action) })),
    [events],
  );

  // Domains present in the data, in flow order.
  const domains = useMemo(() => {
    const present = new Set<string>(classified.map((c) => c.meta.domain));
    return DOMAIN_ORDER.filter((d) => present.has(d));
  }, [classified]);

  const visible = filter === 'ALL' ? classified : classified.filter((c) => c.meta.domain === filter);

  return (
    <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-sm font-semibold text-foreground uppercase tracking-wide">{title ?? m.dashboard.activity.title}</h2>
        {showFilters && !loading && domains.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <Chip active={filter === 'ALL'} onClick={() => setFilter('ALL')}>{m.common.states.all}</Chip>
            {domains.map((d) => (
              <Chip key={d} active={filter === d} onClick={() => setFilter(d)}>
                {domainLabel(d)}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="space-y-1">{[...Array(7)].map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : !visible.length ? (
        <p className="text-sm text-muted-foreground py-8 text-center">{m.dashboard.activity.empty}</p>
      ) : (
        <ul className={cn('divide-y divide-border overflow-y-auto', maxBodyClass)}>
          {visible.map(({ e, meta }) => (
            <li key={e.id} className="flex items-center gap-3 py-2.5">
              <span className={cn('w-2.5 h-2.5 rounded-full flex-shrink-0', DOMAIN_DOT[meta.domain])} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground truncate">{(m.status.action as Record<string, string>)[e.action] ?? meta.label}</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground flex-shrink-0">{domainLabel(meta.domain)}</span>
                </div>
                <p className="text-xs text-muted-foreground truncate">
                  {e.user?.fullName ?? m.common.states.system}{e.entityType ? ` · ${e.entityType}` : ''}
                </p>
              </div>
              <time className="text-xs text-muted-foreground whitespace-nowrap flex-shrink-0 tabular-nums">{fmt.dateTime(e.createdAt)}</time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full px-3 py-1 text-xs font-medium transition-colors',
        active ? 'bg-primary text-white' : 'bg-muted text-foreground-secondary hover:bg-muted',
      )}
    >
      {children}
    </button>
  );
}
