'use client';

// Row 5 (Left) — Open Tasks Summary. Reuses existing /dashboard/kpis queue counts.
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { MapPin, ShieldCheck, Truck, Send } from 'lucide-react';
import { useT } from '@/i18n';

export interface OpenTasksData {
  pendingPutaway: number;
  pendingApproval: number;
  activeFulfillment: number;
  shipmentQueue: number;
}

const TILES = [
  { key: 'pendingPutaway',   icon: MapPin,      href: '/putaway',             tile: 'bg-info-subtle text-info-foreground' },
  { key: 'pendingApproval',  icon: ShieldCheck, href: '/approvals',           tile: 'bg-warning-subtle text-warning-foreground' },
  { key: 'activeFulfillment',icon: Truck,      href: '/outbound/fulfillment', tile: 'bg-info-subtle text-info-foreground' },
  { key: 'shipmentQueue',    icon: Send,        href: '/outbound/fulfillment', tile: 'bg-accent text-primary' },
] as const;

export function OpenTasksSummary({ data, loading }: { data?: OpenTasksData; loading?: boolean }) {
  const { m, fmt } = useT();
  return (
    <div className="h-full bg-card border border-border rounded-xl p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-foreground uppercase tracking-wide mb-4">{m.dashboard.openTasks.title}</h2>
      <div className="grid grid-cols-2 gap-3">
        {TILES.map((t) => {
          const Icon = t.icon;
          const v = data?.[t.key] ?? 0;
          return (
            <Link key={t.key} href={t.href}
              className="rounded-lg border border-border p-3 transition-colors hover:bg-muted">
              <span className={cn('h-9 w-9 rounded-lg grid place-items-center', t.tile)}>
                <Icon className="h-4 w-4" />
              </span>
              {loading ? <Skeleton className="h-7 w-12 mt-3" /> : (
                <p className="mt-3 text-2xl font-bold text-foreground tabular-nums leading-none">{fmt.number(v)}</p>
              )}
              <p className="mt-1 text-xs text-muted-foreground leading-tight">{m.dashboard.metrics[t.key]}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
