'use client';

// The details panel that floats over the 3D stage. It never takes width from the
// canvas: on wide and medium stages it hangs on the right, on phones it is a sheet
// at the bottom. What is in it (rack, location, editor) comes from the caller.

import type { ReactNode } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n';

/** Stage narrower than this (px): the panel is a bottom sheet. */
export const SHEET_BELOW = 640;
/** Stage narrower than this: the panel opens in its short form. */
export const COMPACT_BELOW = 1000;
/** Width of the panel on the right (px). */
export const panelWidth = (stageW: number) => (stageW < COMPACT_BELOW ? 288 : 336);
/** Share of the stage a sheet may cover. */
export const SHEET_MAX = 0.65;

export function FloatingPanel({ sheet, top, width, label, children }: {
  sheet: boolean;
  /** Distance from the top of the stage (px), below the toolbar. */
  top: number;
  width: number;
  label: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={label}
      style={sheet ? { maxHeight: `${SHEET_MAX * 100}%` } : { top, width, maxHeight: `calc(100% - ${top + 12}px)` }}
      className={cn('absolute z-40 flex flex-col overflow-hidden border border-border bg-card shadow-xl motion-safe:animate-in motion-safe:fade-in',
        sheet ? 'inset-x-0 bottom-0 rounded-t-2xl motion-safe:slide-in-from-bottom-4' : 'right-3 rounded-2xl motion-safe:slide-in-from-right-4')}>
      {children}
    </section>
  );
}

/** Title row of a panel: short / full form and close. */
export function PanelHeader({ title, badge, compact, onCompact, onClose, closeLabel, children }: {
  title: ReactNode; badge?: ReactNode;
  compact: boolean; onCompact: () => void;
  onClose?: () => void; closeLabel?: string;
  /** Second line (the code). */
  children?: ReactNode;
}) {
  const F = useT().m.layout3d.w3d.float;
  const btn = 'grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground-secondary';
  const toggle = compact ? F.expand : F.compact;
  return (
    <div className="flex-shrink-0 px-4 pb-2 pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-sm font-semibold text-foreground-secondary">{title}</h2>
        <div className="-mr-1.5 flex flex-shrink-0 items-center gap-0.5">
          {badge}
          <button type="button" className={btn} onClick={onCompact} aria-label={toggle} title={toggle} aria-expanded={!compact}>
            {compact ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
          {onClose && <button type="button" className={btn} onClick={onClose} aria-label={closeLabel} title={closeLabel}><X className="h-4 w-4" /></button>}
        </div>
      </div>
      {children}
    </div>
  );
}
