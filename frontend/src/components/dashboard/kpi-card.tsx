'use client';

// Executive KPI card — light enterprise theme (white + accent). Reused across the dashboard.
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import type { LucideIcon } from 'lucide-react';
import { useT } from '@/i18n';

export type KpiTone = 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'slate';

const TONE: Record<KpiTone, string> = {
  blue:   'bg-info-subtle text-info-foreground',
  green:  'bg-accent text-primary',
  amber:  'bg-warning-subtle text-warning-foreground',
  red:    'bg-danger-subtle text-danger-foreground',
  violet: 'bg-info-subtle text-info-foreground',
  slate:  'bg-muted text-foreground-secondary',
};

// Threshold-based operational status (real, value-derived — NOT a fabricated trend).
export type KpiStatus = 'normal' | 'attention' | 'critical';

const STATUS_DOT: Record<KpiStatus, string> = {
  normal: 'bg-primary',
  attention: 'bg-warning',
  critical: 'bg-destructive',
};
const STATUS_ACCENT: Record<KpiStatus, string> = {
  normal: 'before:bg-primary',
  attention: 'before:bg-warning',
  critical: 'before:bg-destructive',
};

export interface KpiCardProps {
  label: string;
  value: number | string | null;
  icon: LucideIcon;
  tone?: KpiTone;
  status?: KpiStatus;
  delta?: number | null;
  href?: string;
  loading?: boolean;
  emptyText?: string;
}

export function KpiCard({ label, value, icon: Icon, tone = 'blue', status, delta, href, loading, emptyText }: KpiCardProps) {
  const { m, fmt } = useT();
  const body = (
    <div
      className={cn(
        'relative h-full overflow-hidden bg-card border border-border rounded-xl p-4 shadow-sm transition-all',
        // left status accent bar
        status && 'before:absolute before:left-0 before:top-0 before:h-full before:w-1',
        status && STATUS_ACCENT[status],
        href && 'hover:shadow-md hover:border-border-strong',
      )}
    >
      <div className="flex items-center justify-between">
        <span className={cn('h-11 w-11 rounded-xl grid place-items-center flex-shrink-0', TONE[tone])}>
          <Icon className="h-5 w-5" />
        </span>
        {!loading && status && (
          <span className="flex items-center gap-1.5">
            <span className={cn('h-2 w-2 rounded-full', STATUS_DOT[status])} />
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{m.dashboard.kpiStatus[status]}</span>
          </span>
        )}
        {!loading && !status && typeof delta === 'number' && delta !== 0 && (
          <span className={cn('text-xs font-semibold tabular-nums', delta > 0 ? 'text-primary' : 'text-danger-foreground')}>
            {delta > 0 ? '▲' : '▼'} {Math.abs(delta)}
          </span>
        )}
      </div>
      {loading ? (
        <Skeleton className="h-9 w-16 mt-3" />
      ) : (
        <p className="mt-3 text-[2rem] font-bold text-foreground tabular-nums leading-none">
          {value === null ? (emptyText ?? m.common.states.notAvailable) : typeof value === 'number' ? fmt.number(value) : value}
        </p>
      )}
      <p className="mt-2 text-[13px] font-medium text-muted-foreground leading-tight">{label}</p>
    </div>
  );

  return href ? <Link href={href} className="block h-full">{body}</Link> : body;
}
