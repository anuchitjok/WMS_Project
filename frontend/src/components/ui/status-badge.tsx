'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { toneOf, TONE_SUBTLE, TONE_BORDER, TONE_SOLID, type Tone } from '@/lib/status';

/**
 * StatusBadge — one status chip for the whole system.
 *
 * The audit found 26 files each declaring their own status-to-colour map, so
 * the same status could be green on one screen and amber on the next. The
 * mapping now lives in `lib/status.ts` and is consumed here.
 *
 * Colour alone never carries the meaning (WCAG 1.4.1): the badge always shows
 * the label text.
 */
export interface StatusBadgeProps extends React.ComponentProps<'span'> {
  /** The raw status value, e.g. `PENDING_APPROVAL`. Used to pick the tone. */
  status: string;
  /** Translated text. Falls back to the raw value, so a missing key is visible. */
  label?: React.ReactNode;
  /** Per-screen tone overrides, for the rare status that means something local. */
  overrides?: Record<string, Tone>;
  /** `subtle` (default) reads well inside a dense table; `solid` is for emphasis. */
  emphasis?: 'subtle' | 'solid';
  size?: 'sm' | 'md';
  icon?: React.ReactNode;
}

export function StatusBadge({
  status,
  label,
  overrides,
  emphasis = 'subtle',
  size = 'md',
  icon,
  className,
  ...rest
}: StatusBadgeProps) {
  const tone = toneOf(status, overrides);
  return (
    <span
      data-slot="status-badge"
      data-tone={tone}
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-1 rounded-4xl border font-medium whitespace-nowrap',
        size === 'sm' ? 'px-1.5 py-0 text-xs' : 'px-2 py-0.5 text-label',
        emphasis === 'solid'
          ? cn(TONE_SOLID[tone], 'border-transparent')
          : cn(TONE_SUBTLE[tone], TONE_BORDER[tone]),
        className,
      )}
      {...rest}
    >
      {icon}
      {label ?? status}
    </span>
  );
}

/**
 * A bare dot for places where even a subtle chip is too heavy (a 3D scene
 * legend, a dense list). Always pair it with text — the dot is decoration.
 */
export function StatusDot({
  status,
  overrides,
  className,
  ...rest
}: { status: string; overrides?: Record<string, Tone> } & React.ComponentProps<'span'>) {
  const tone = toneOf(status, overrides);
  return (
    <span
      aria-hidden
      data-tone={tone}
      className={cn('inline-block size-2 shrink-0 rounded-full', TONE_SOLID[tone], className)}
      {...rest}
    />
  );
}
