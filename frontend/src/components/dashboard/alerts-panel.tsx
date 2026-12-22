'use client';

// Row 3 (Left) — Critical Alert Center.
// Combines operational exceptions and orders them by operational priority
// (severity, then volume). All counts come from existing /dashboard/kpis data.
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle, ShieldCheck, MapPin, RotateCcw, ChevronRight, CheckCircle2 } from 'lucide-react';
import { useT, type Messages } from '@/i18n';

type DashMsgs = Messages['dashboard'];

export interface AlertsData {
  lowStock: number;
  pendingApproval: number;
  pendingPutaway: number;
  inventoryExceptions?: number; // openReturns (returns + RTV) from /kpis
}

interface AlertRow {
  key: keyof AlertsData;
  label: (d: DashMsgs) => string;
  hint: (d: DashMsgs) => string;
  icon: typeof AlertTriangle;
  href: string;
  severity: number; // higher = more urgent
  iconCls: string;
  active: string;
  badge: string;
}

const ROWS: AlertRow[] = [
  { key: 'lowStock',            label: (d) => d.alerts.lowStock, hint: (d) => d.alerts.lowStockHint,   icon: AlertTriangle, href: '/reports?tab=balance', severity: 4, iconCls: 'bg-danger-subtle text-danger-foreground',       active: 'border-danger-border bg-danger-subtle/50',       badge: 'bg-danger-subtle text-danger-foreground' },
  { key: 'inventoryExceptions', label: (d) => d.metrics.inventoryExceptions, hint: (d) => d.alerts.exceptionsHint, icon: RotateCcw,     href: '/rtv',       severity: 3, iconCls: 'bg-warning-subtle text-warning-foreground', active: 'border-warning-border bg-warning-subtle/50', badge: 'bg-warning-subtle text-warning-foreground' },
  { key: 'pendingApproval',     label: (d) => d.metrics.pendingApproval, hint: (d) => d.alerts.approvalHint,     icon: ShieldCheck,   href: '/approvals', severity: 2, iconCls: 'bg-warning-subtle text-warning-foreground',   active: 'border-warning-border bg-warning-subtle/50',   badge: 'bg-warning-subtle text-warning-foreground' },
  { key: 'pendingPutaway',      label: (d) => d.metrics.pendingPutaway, hint: (d) => d.alerts.putawayHint,      icon: MapPin,        href: '/putaway',   severity: 1, iconCls: 'bg-info-subtle text-info-foreground',     active: 'border-info-border bg-info-subtle/50',     badge: 'bg-info-subtle text-info-foreground' },
];

export function AlertsPanel({ data, loading, title }: { data?: AlertsData; loading?: boolean; title?: string }) {
  const { m, t, fmt } = useT();
  const d = m.dashboard;
  const rows = [...ROWS].sort((a, b) => {
    const av = data?.[a.key] ?? 0;
    const bv = data?.[b.key] ?? 0;
    const aActive = av > 0 ? 1 : 0;
    const bActive = bv > 0 ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;             // active first
    if (b.severity !== a.severity) return b.severity - a.severity; // then severity
    return bv - av;                                                // then volume
  });

  const totalActive = ROWS.reduce((n, r) => n + ((data?.[r.key] ?? 0) > 0 ? 1 : 0), 0);

  return (
    <div className="h-full bg-card border border-border rounded-xl p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-foreground uppercase tracking-wide">{title ?? d.alerts.title}</h2>
        {!loading && (
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-bold tabular-nums',
            totalActive > 0 ? 'bg-danger-subtle text-danger-foreground' : 'bg-accent text-primary')}>
            {totalActive > 0 ? t(d.alerts.active, { count: totalActive }) : d.alerts.allClear}
          </span>
        )}
      </div>

      {!loading && totalActive === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <CheckCircle2 className="h-10 w-10 text-primary" />
          <p className="mt-2 text-sm font-medium text-foreground-secondary">{d.alerts.none}</p>
          <p className="text-xs text-muted-foreground">{d.alerts.noneSub}</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {rows.map((row) => {
            const v = data?.[row.key] ?? 0;
            const Icon = row.icon;
            const urgent = v > 0;
            return (
              <Link key={row.key} href={row.href}
                className={cn('flex items-center gap-3 rounded-lg border p-3 transition-colors',
                  urgent ? row.active : 'border-border hover:bg-muted')}>
                <span className={cn('h-9 w-9 rounded-lg grid place-items-center flex-shrink-0', row.iconCls)}>
                  <Icon className="w-4 h-4" />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground-secondary leading-tight">{row.label(d)}</p>
                  <p className="text-xs text-muted-foreground leading-tight">{row.hint(d)}</p>
                </div>
                {loading ? <Skeleton className="h-6 w-9" /> : (
                  <span className={cn('min-w-[2rem] text-center rounded-md px-2 py-0.5 text-sm font-bold tabular-nums',
                    urgent ? row.badge : 'text-muted-foreground')}>{fmt.number(v)}</span>
                )}
                <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
