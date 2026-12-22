'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * EmptyState — the one empty / no-result / error placeholder.
 *
 * Design system §3.9: an empty state says what belongs here and offers the
 * action that fills it. "No data" alone tells the user nothing about what to
 * do next.
 */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  className,
  ...rest
}: {
  icon?: React.ElementType;
  title: React.ReactNode;
  body?: React.ReactNode;
  action?: React.ReactNode;
} & React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="empty-state"
      className={cn('flex flex-col items-center justify-center gap-2 px-6 py-12 text-center', className)}
      {...rest}
    >
      {Icon ? (
        <div className="mb-1 rounded-full bg-muted p-3">
          <Icon className="size-5 text-muted-foreground" aria-hidden />
        </div>
      ) : null}
      <p className="font-medium text-foreground">{title}</p>
      {body ? <p className="max-w-sm text-label text-muted-foreground">{body}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
