import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';
import type { StockStatus, RequestStatus, RequestStage } from '@/types';
import { currentLocale, makeFormatters } from '@/i18n';
import { statusClasses } from '@/lib/status';

/**
 * tailwind-merge has to be told about the utilities this project adds in
 * `globals.css`, or it guesses wrong and silently drops a class.
 *
 * `text-label` is a font size. Out of the box tailwind-merge reads any
 * `text-*` it does not recognise as a *colour*, so `cn('text-primary-foreground',
 * 'text-label')` returned just `text-label` — which is how the dashboard's
 * "Try again" button ended up with slate-900 text on green at 3.56:1 instead
 * of white at 5.02:1. The same would have happened to every small primary
 * button in the app.
 *
 * `h-control*`, `py-cell` and `h-row` are the density measurements, and they
 * must displace a plain `h-*` / `py-*` rather than sit beside it.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['label', 'body'] }],
      h: ['h-control', 'h-control-sm', 'h-control-lg', 'h-row'],
      'py': ['py-cell'],
    },
  },
});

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

// Status colour is decided in one place: lib/status.ts maps every status value
// in the system to one of five tones. These three maps are kept only because
// 14 call sites import them; they now read straight from that table, so a
// status cannot be green on one screen and amber on the next.
// Prefer <StatusBadge status={…} label={…}/> in new code.
export const STOCK_STATUS_COLORS: Record<StockStatus, string> = {
  AVAILABLE: statusClasses('AVAILABLE'),
  RESERVED: statusClasses('RESERVED'),
  PICKING: statusClasses('PICKING'),
  PICKED: statusClasses('PICKED'),
  PACKED: statusClasses('PACKED'),
  READY_FOR_PICKUP: statusClasses('READY_FOR_PICKUP'),
  SHIPPED: statusClasses('SHIPPED'),
  PENDING_RECEIVING: statusClasses('PENDING_RECEIVING'),
  PENDING_INSPECTION: statusClasses('PENDING_INSPECTION'),
  ISSUED_TO_RMA: statusClasses('ISSUED_TO_RMA'),
  CONSUMED: statusClasses('CONSUMED'),
  RETURNED_UNUSED: statusClasses('RETURNED_UNUSED'),
  QUARANTINE: statusClasses('QUARANTINE'),
  DAMAGED: statusClasses('DAMAGED'),
  DOA: statusClasses('DOA'),
  RTV_PENDING: statusClasses('RTV_PENDING'),
  RTV_SHIPPED: statusClasses('RTV_SHIPPED'),
  CLOSED: statusClasses('CLOSED'),
  CANCELLED: statusClasses('CANCELLED'),
};

export const REQUEST_STATUS_COLORS: Record<RequestStatus, string> = {
  DRAFT: statusClasses('DRAFT'),
  SUBMITTED: statusClasses('SUBMITTED'),
  PENDING_APPROVAL: statusClasses('PENDING_APPROVAL'),
  APPROVED: statusClasses('APPROVED'),
  REJECTED: statusClasses('REJECTED'),
  PICKING: statusClasses('PICKING'),
  PICKED: statusClasses('PICKED'),
  PACKED: statusClasses('PACKED'),
  READY_FOR_PICKUP: statusClasses('READY_FOR_PICKUP'),
  SHIPPED: statusClasses('SHIPPED'),
  ISSUED_TO_RMA: statusClasses('ISSUED_TO_RMA'),
  COMPLETED: statusClasses('COMPLETED'),
  CANCELLED: statusClasses('CANCELLED'),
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
  DRAFT: statusClasses('DRAFT'),
  PENDING_APPROVAL: statusClasses('PENDING_APPROVAL'),
  APPROVED: statusClasses('APPROVED'),
  IN_FULFILLMENT: statusClasses('IN_FULFILLMENT'),
  ISSUED: statusClasses('ISSUED'),
  CLOSED: statusClasses('CLOSED'),
  REJECTED: statusClasses('REJECTED'),
  CANCELLED: statusClasses('CANCELLED'),
};

