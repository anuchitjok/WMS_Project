'use client';

// Section G — Recent Warehouse Activity. The latest operational audit events
// (/dashboard/activity, references resolved by the backend), filterable by
// activity type. Status is read from the event itself (approved vs rejected…).
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { History } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { classifyActivity, type ActivityDomain } from '@/lib/activity-timeline';
import { useT } from '@/i18n';
import type { ActivityEvent } from '@/lib/api';
import { EmptyNote, Panel } from './panel';
import { keyActivate } from '@/lib/a11y';
import { statusClasses } from '@/lib/status';

const FILTERS = ['ALL', 'RECEIVING', 'PUTAWAY', 'FULFILLMENT', 'SHIPMENT', 'APPROVAL', 'RMA'] as const;
type Filter = (typeof FILTERS)[number];

const DOMAIN_HREF: Partial<Record<ActivityDomain, string>> = {
  RECEIVING: '/receiving', PUTAWAY: '/putaway', FULFILLMENT: '/outbound/fulfillment',
  SHIPMENT: '/outbound/fulfillment', APPROVAL: '/approvals', RMA: '/rtv',
};
const DOMAIN_DOT: Record<ActivityDomain, string> = {
  RECEIVING: 'bg-[#2a78d6]', PUTAWAY: 'bg-[#eb6834]', FULFILLMENT: 'bg-[#1baf7a]', SHIPMENT: 'bg-[#eda100]',
  APPROVAL: 'bg-foreground-secondary', RMA: 'bg-[#e87ba4]', INVENTORY: 'bg-border-strong', OTHER: 'bg-border-strong',
};

type Result = 'success' | 'rejected' | 'exception' | 'cancelled';
function resultOf(action: string): Result {
  if (/REJECTED/.test(action)) return 'rejected';
  if (/EXCEPTION|DOA/.test(action)) return 'exception';
  if (/CANCELLED/.test(action)) return 'cancelled';
  return 'success';
}
const RESULT_CLS: Record<Result, string> = {
  success: statusClasses('COMPLETED'),
  rejected: statusClasses('REJECTED'),
  exception: statusClasses('AT_RISK'),
  cancelled: statusClasses('CANCELLED'),
};

export function ActivityTable({ events, loading }: { events: ActivityEvent[] | null; loading: boolean }) {
  const { m, fmt } = useT();
  const A = m.dashboard.ct.activity;
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('ALL');

  const rows = useMemo(() => (events ?? []).map((e) => ({ e, meta: classifyActivity(e.action) })), [events]);
  const counts = useMemo(() => {
    const c: Partial<Record<Filter, number>> = { ALL: rows.length };
    rows.forEach((r) => { c[r.meta.domain as Filter] = (c[r.meta.domain as Filter] ?? 0) + 1; });
    return c;
  }, [rows]);
  const visible = filter === 'ALL' ? rows : rows.filter((r) => r.meta.domain === filter);

  return (
    <Panel
      title={A.title}
      subtitle={A.allScope}
      icon={History}
      actions={
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                // min-h-6 keeps the chip at the 24px WCAG 2.5.8 asks of a target.
                'inline-flex min-h-6 items-center rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                filter === f ? 'bg-primary text-white' : 'bg-muted text-foreground-secondary hover:bg-border',
              )}
              aria-pressed={filter === f}
            >
              {A.filter[f]}
              {/* The count used to be text-primary on both chips. On the active
                  chip that is green on green — the number was in the DOM and
                  invisible, at 1:1. Only real data showed it, because a count of
                  zero is not rendered at all. */}
              {counts[f] ? <span className={cn('ml-1 tabular-nums', filter === f ? 'text-white/80' : 'text-muted-foreground')}>{counts[f]}</span> : null}
            </button>
          ))}
        </div>
      }
    >
      {loading && !events ? (
        <div className="space-y-1.5">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
      ) : visible.length === 0 ? (
        <EmptyNote>{A.empty}</EmptyNote>
      ) : (
        <div className="-mx-1 max-h-[380px] overflow-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="sticky top-0 z-10 table-head">
              <tr>
                <th className="rounded-l-md px-2 py-cell text-left">{A.time}</th>
                <th className="px-2 py-cell text-left">{A.reference}</th>
                <th className="px-2 py-cell text-left">{A.activity}</th>
                <th className="px-2 py-cell text-left">{A.user}</th>
                <th className="rounded-r-md px-2 py-cell text-center">{A.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map(({ e, meta }) => {
                const res = resultOf(e.action);
                const href = DOMAIN_HREF[meta.domain];
                return (
                  <tr key={e.id} className={cn(href && 'cursor-pointer hover:bg-muted')} onClick={href ? () => router.push(href) : undefined} tabIndex={0} onKeyDown={keyActivate}>
                    <td className="whitespace-nowrap px-2 py-cell.5 tabular-nums text-muted-foreground" title={fmt.dateTime(e.createdAt)}>
                      <span className="block text-foreground-secondary">{fmt.time(e.createdAt)}</span>
                      <span className="block text-xs text-muted-foreground">{fmt.date(e.createdAt)}</span>
                    </td>
                    <td className="max-w-[160px] truncate px-2 py-cell.5 font-mono text-xs text-foreground-secondary" title={e.ref ?? undefined}>{e.ref ?? '—'}</td>
                    <td className="px-2 py-cell.5">
                      <span className="flex items-center gap-2">
                        <span className={cn('h-2 w-2 shrink-0 rounded-full', DOMAIN_DOT[meta.domain])} />
                        <span className="truncate text-foreground">{(m.status.action as Record<string, string>)[e.action] ?? meta.label}</span>
                      </span>
                    </td>
                    <td className="max-w-[160px] truncate px-2 py-cell.5 text-foreground-secondary">{e.user?.fullName ?? m.common.states.system}</td>
                    <td className="px-2 py-cell.5 text-center">
                      <span className={cn('inline-block rounded-full px-2 py-0.5 text-xs font-semibold', RESULT_CLS[res])}>{A.result[res]}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
