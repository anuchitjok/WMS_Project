'use client';

import * as React from 'react';
import { AlertTriangle, CheckCircle2, Info, OctagonAlert, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TONE_SUBTLE, TONE_BORDER, type Tone } from '@/lib/status';

const ICON: Record<Tone, React.ElementType> = {
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: OctagonAlert,
  info: Info,
  neutral: Info,
};

/**
 * Banner — in-page feedback that must stay on screen.
 *
 * The audit found 262 `toast.error` calls and 146 `toast.success`, with one
 * `aria-live` region and one `role="alert"` in the whole app: every outcome,
 * including ones the user has to act on, was a toast that disappears.
 *
 * Design system §3.6 splits feedback into four channels. A toast is for a
 * transient confirmation; a banner is for a condition that persists — a failed
 * load, a validation summary, a warning about what an action will do.
 *
 * `danger` and `warning` banners announce themselves (`role="alert"`); the
 * quieter tones are polite, so a page that renders an informational banner on
 * mount does not interrupt a screen reader.
 */
export interface BannerProps extends Omit<React.ComponentProps<'div'>, 'title'> {
  tone?: Tone;
  title?: React.ReactNode;
  icon?: React.ElementType | null;
  /** Buttons or links; rendered after the text. */
  actions?: React.ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
}

export function Banner({
  tone = 'info',
  title,
  icon,
  actions,
  onDismiss,
  dismissLabel,
  className,
  children,
  ...rest
}: BannerProps) {
  const Icon = icon === null ? null : icon ?? ICON[tone];
  const urgent = tone === 'danger' || tone === 'warning';
  return (
    <div
      data-slot="banner"
      data-tone={tone}
      role={urgent ? 'alert' : 'status'}
      aria-live={urgent ? 'assertive' : 'polite'}
      className={cn(
        'flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm',
        TONE_SUBTLE[tone],
        TONE_BORDER[tone],
        className,
      )}
      {...rest}
    >
      {Icon ? <Icon className="mt-0.5 size-4 shrink-0" aria-hidden /> : null}
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn(title && 'mt-0.5', 'text-label leading-relaxed')}>{children}</div> : null}
        {actions ? <div className="mt-2 flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="-mr-1 -mt-0.5 shrink-0 rounded-md p-1 hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
