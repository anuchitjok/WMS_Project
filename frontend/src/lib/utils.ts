import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { StockStatus, RequestStatus, RequestStage } from '@/types';
import { currentLocale, makeFormatters } from '@/i18n';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Date helpers follow the selected language (see src/i18n). Components that
// render dates should call useT() so they re-render when the language changes.
export function formatDate(date: string | Date | undefined | null) {
  return makeFormatters(currentLocale()).dateTime(date);
}

export function formatDateShort(date: string | Date | undefined | null) {
  return makeFormatters(currentLocale()).date(date);
}

// Shallow-safe dirty check for plain form objects (strings/numbers/booleans).
// Field order is stable in all our forms (spread-then-mutate), so JSON comparison is reliable here.
export function hasUnsavedChanges(current: unknown, baseline: unknown): boolean {
  return JSON.stringify(current) !== JSON.stringify(baseline);
}

// Calm, restrained palette — neutral slate for normal pipeline stages,
// green for good outcomes, amber for "needs attention", red for problems.
// Colour carries real meaning here rather than decorating every distinct status.
export const STOCK_STATUS_COLORS: Record<StockStatus, string> = {
  AVAILABLE: 'bg-accent text-primary',
  RESERVED: 'bg-muted text-foreground-secondary',
  PICKING: 'bg-muted text-foreground-secondary',
  PICKED: 'bg-muted text-foreground-secondary',
  PACKED: 'bg-muted text-foreground-secondary',
  READY_FOR_PICKUP: 'bg-muted text-foreground-secondary',
  SHIPPED: 'bg-muted text-foreground-secondary',
  PENDING_RECEIVING: 'bg-muted text-foreground-secondary',
  PENDING_INSPECTION: 'bg-warning-subtle text-warning-foreground',
  ISSUED_TO_RMA: 'bg-muted text-foreground-secondary',
  CONSUMED: 'bg-muted text-foreground-secondary',
  RETURNED_UNUSED: 'bg-muted text-foreground-secondary',
  QUARANTINE: 'bg-danger-subtle text-danger-foreground',
  DAMAGED: 'bg-danger-subtle text-danger-foreground',
  DOA: 'bg-danger-subtle text-danger-foreground',
  RTV_PENDING: 'bg-warning-subtle text-warning-foreground',
  RTV_SHIPPED: 'bg-warning-subtle text-warning-foreground',
  CLOSED: 'bg-muted text-foreground-secondary',
  CANCELLED: 'bg-muted text-muted-foreground',
};

export const REQUEST_STATUS_COLORS: Record<RequestStatus, string> = {
  DRAFT: 'bg-muted text-foreground-secondary',
  SUBMITTED: 'bg-muted text-foreground-secondary',
  PENDING_APPROVAL: 'bg-warning-subtle text-warning-foreground',
  APPROVED: 'bg-accent text-primary',
  REJECTED: 'bg-danger-subtle text-danger-foreground',
  PICKING: 'bg-muted text-foreground-secondary',
  PICKED: 'bg-muted text-foreground-secondary',
  PACKED: 'bg-muted text-foreground-secondary',
  READY_FOR_PICKUP: 'bg-muted text-foreground-secondary',
  SHIPPED: 'bg-muted text-foreground-secondary',
  ISSUED_TO_RMA: 'bg-muted text-foreground-secondary',
  COMPLETED: 'bg-accent text-primary',
  CANCELLED: 'bg-muted text-muted-foreground',
};

/** English labels — prefer labelOf(m.status.stage, stage) in components so the label follows the language. */
export const REQUEST_STAGE_LABELS: Record<RequestStage, string> = {
  DRAFT: 'Draft',
  PENDING_APPROVAL: 'Pending Approval',
  APPROVED: 'Approved',
  IN_FULFILLMENT: 'In Fulfillment',
  ISSUED: 'Issued',
  CLOSED: 'Closed',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
};

export const REQUEST_STAGE_COLORS: Record<RequestStage, string> = {
  DRAFT: 'bg-muted text-foreground-secondary',
  PENDING_APPROVAL: 'bg-warning-subtle text-warning-foreground',
  APPROVED: 'bg-accent text-primary',
  IN_FULFILLMENT: 'bg-muted text-foreground-secondary',
  ISSUED: 'bg-muted text-foreground-secondary',
  CLOSED: 'bg-accent text-primary',
  REJECTED: 'bg-danger-subtle text-danger-foreground',
  CANCELLED: 'bg-muted text-muted-foreground',
};

