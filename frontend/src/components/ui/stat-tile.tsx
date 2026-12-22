import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

/**
 * Semantic tone of a tile. The legacy colour names (`blue`, `cyan`) are kept as
 * aliases so existing call sites keep compiling; they resolve to `info`.
 */
export type StatTileTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'
  | 'slate' | 'green' | 'amber' | 'red' | 'blue' | 'cyan';

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

const ALIAS: Record<StatTileTone, Tone> = {
  neutral: 'neutral', success: 'success', warning: 'warning', danger: 'danger', info: 'info',
  slate: 'neutral', green: 'success', amber: 'warning', red: 'danger', blue: 'info', cyan: 'info',
};

/**
 * Design system §3.6: the tile surface is always white. Colour marks the value
 * that needs attention, never the whole card — a row of tinted tiles makes
 * colour carry hierarchy that size and weight should carry.
 */
const VALUE_TONE: Record<Tone, string> = {
  neutral: 'text-foreground',
  success: 'text-primary',
  warning: 'text-warning-foreground',
  danger: 'text-danger-foreground',
  info: 'text-info-foreground',
};

const ACCENT: Record<Tone, string> = {
  neutral: 'bg-transparent',
  success: 'bg-primary',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  info: 'bg-info',
};

interface StatTileProps {
  label: string;
  value: number | string;
  icon: LucideIcon;
  tone?: StatTileTone;
  className?: string;
}

/**
 * Reusable KPI / workload tile — white surface, hairline border, with the tone
 * carried by the value and a 3px rail rather than by a tinted background.
 */
export function StatTile({ label, value, icon: Icon, tone = 'neutral', className }: StatTileProps) {
  const t = ALIAS[tone] ?? 'neutral';
  return (
    <div
      className={cn(
        'relative flex items-center gap-3 overflow-hidden rounded-lg border border-border bg-card p-4 shadow-sm',
        className,
      )}
    >
      {t !== 'neutral' && (
        <span aria-hidden className={cn('absolute inset-y-0 left-0 w-[3px]', ACCENT[t])} />
      )}
      <Icon className="h-5 w-5 flex-shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
        <p className={cn('text-2xl font-semibold leading-tight tabular-nums', VALUE_TONE[t])}>
          {typeof value === 'number' ? value.toLocaleString() : value}
        </p>
      </div>
    </div>
  );
}
