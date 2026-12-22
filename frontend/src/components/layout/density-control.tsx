'use client';

// Interface density — a per-user display preference, so it sits beside the
// language switcher rather than in System Settings (which only an admin can
// open; the operators who most need the roomy setting could never reach it).
import { Check, Rows2, Rows3, Rows4, Wand2 } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n';
import { DENSITIES, useDensity, type Density } from '@/lib/density';

const ICON: Record<Density, typeof Rows2> = {
  auto: Wand2,
  compact: Rows4,
  standard: Rows3,
  comfortable: Rows2,
};

export function DensityControl({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { m } = useT();
  const D = m.common.density;
  const [density, setDensity] = useDensity();
  const Current = ICON[density];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${D.label}: ${D[density]}`}
        title={D.label}
        className={cn(
          'inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-foreground-secondary transition-colors',
          'hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          'data-[popup-open]:bg-muted',
          className,
        )}
      >
        <Current className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        {compact ? null : <span className="whitespace-nowrap">{D[density]}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-64">
        {DENSITIES.map((d) => {
          const Icon = ICON[d];
          const active = d === density;
          return (
            <DropdownMenuItem
              key={d}
              onClick={() => setDensity(d)}
              className={cn('flex items-start gap-2.5', active && 'text-primary')}
            >
              <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className={cn('block', active && 'font-semibold')}>{D[d]}</span>
                <span className="block text-xs text-muted-foreground">{D[`${d}Hint` as const]}</span>
              </span>
              {active && <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
