/**
 * The single source of truth for "what colour is this status?".
 *
 * Before this module, 26 separate files each declared their own status→colour
 * map (audit F-13), so the same business status rendered in different colours on
 * different screens. Every badge, chip, dot and tinted row in the application now
 * resolves its tone here.
 *
 * Presentation only. The status strings are the values the API already returns;
 * nothing here renames, adds or removes one, and the API is never asked to
 * return a colour or a class.
 *
 * See WMS-DESIGN-SYSTEM.md §2.3–§2.4.
 */

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

/**
 * Status value → tone. Keys are the raw enum values from the API.
 *
 * The meanings are consistent across domains — `APPROVED` is a good outcome
 * whether it is a request, a relocation or a scrap case — so one flat map is
 * correct and avoids the caller having to know which domain it is in. Where a
 * domain genuinely disagrees, pass an override map to `toneOf`.
 */
const TONE: Record<string, Tone> = {
  // ---- good outcomes / available -----------------------------------------
  AVAILABLE: 'success',
  ACTIVE: 'success',
  APPROVED: 'success',
  PLAN_APPROVED: 'success',
  COMPLETED: 'success',
  CONFIRMED: 'success',
  DELIVERED: 'success',
  PUBLISHED: 'success',
  READY: 'success',
  READY_TO_SHIP: 'success',
  ON_TRACK: 'success',
  PLANNED: 'success',
  EMPTY: 'success',
  VENDOR_RECEIVED: 'success',

  // ---- in flight: a normal pipeline stage, nothing to act on ---------------
  // Deliberately neutral. Seven blue chips down a column would read as seven
  // different kinds of alert; colour is reserved for states that need a
  // decision or an intervention (design system §2.4, principle "minimal
  // decoration"). `info` is kept for genuinely informational, non-pipeline
  // values such as a domain tag.
  RESERVED: 'neutral',
  PICKING: 'neutral',
  PICKED: 'neutral',
  PACKING: 'neutral',
  PACKED: 'neutral',
  ALLOCATED: 'neutral',
  IN_PROGRESS: 'neutral',
  IN_FULFILLMENT: 'neutral',
  IN_REVIEW: 'neutral',
  SHIPPED: 'neutral',
  SHIPPED_TO_VENDOR: 'neutral',
  OCCUPIED: 'neutral',
  SUBMITTED: 'neutral',
  REQUEST_SUBMITTED: 'neutral',
  OPEN: 'neutral',
  READY_FOR_PICKUP: 'neutral',
  PENDING_RECEIVING: 'neutral',

  // ---- domain tags: informational, never a pipeline state ------------------
  RECEIVING: 'info',
  FULFILLMENT: 'info',
  INVENTORY: 'info',
  SHIPMENT: 'info',
  PICKING_TASK: 'info',
  APPROVAL: 'info',
  REPAIR: 'info',
  RTV: 'info',

  // ---- needs attention ----------------------------------------------------
  PENDING: 'warning',
  PENDING_APPROVAL: 'warning',
  PENDING_REVIEW: 'warning',
  PENDING_INSPECTION: 'warning',
  PENDING_SHIPMENT: 'warning',
  REPLACEMENT_PENDING: 'warning',
  CREDIT_NOTE_PENDING: 'warning',
  RTV_PENDING: 'warning',
  RTV_REQUIRED: 'warning',
  RTV_SHIPPED: 'warning',
  REVIEW: 'warning',
  READY_FOR_PLANNING_REVIEW: 'warning',
  LOW_STOCK: 'warning',
  BELOW_SAFETY_STOCK: 'warning',
  EXCESS_STOCK: 'warning',
  ABOVE_MAX_STOCK: 'warning',
  MOQ_EXCESS: 'warning',
  ORDER_NOW: 'warning',
  AT_RISK: 'warning',
  SCHEDULE_AT_RISK: 'warning',
  WAREHOUSE_CAPACITY_RISK: 'warning',
  DELAYED: 'warning',
  OVERDUE_PO: 'warning',
  PROJECTED_SHORTAGE: 'warning',
  STOCKOUT_IMMINENT: 'warning',
  MATERIAL_SHORTAGE: 'warning',
  MANPOWER_SHORTAGE: 'warning',
  LEAD_TIME_INSUFFICIENT: 'warning',
  CONFLICT: 'warning',
  PARAMETER_CONFLICT: 'warning',
  NOT_READY: 'warning',
  RETURNS_EXCEED_ISSUES: 'warning',
  MIXED_CURRENCY: 'warning',
  HIGH: 'warning',

  // ---- problems -----------------------------------------------------------
  QUARANTINE: 'danger',
  DAMAGED: 'danger',
  DOA: 'danger',
  DOA_DECLARED: 'danger',
  BLOCKED: 'danger',
  REJECTED: 'danger',
  PLAN_REJECTED: 'danger',
  REJECTED_BY_VENDOR: 'danger',
  DISCONTINUED: 'danger',
  DISCONTINUED_WITH_DEMAND: 'danger',
  EXPIRED: 'danger',
  NEEDS_FIX: 'danger',
  NOT_FOUND: 'danger',

  // ---- incomplete configuration (amber: actionable, not broken) -----------
  MISSING_COST: 'warning',
  MISSING_LEAD_TIME: 'warning',
  MISSING_SUPPLIER: 'warning',
  MISSING_PARAMETERS: 'warning',
  MISSING_SAFETY_STOCK: 'warning',
  COST_ESTIMATE_INCOMPLETE: 'warning',
  FORECAST_NOT_VALIDATED: 'warning',
  INSUFFICIENT_DATA: 'warning',
  INSUFFICIENT_HISTORY: 'warning',
  NO_USAGE_HISTORY: 'warning',
  START_DATE_UNKNOWN: 'warning',

  // ---- inert / closed / not applicable ------------------------------------
  DRAFT: 'neutral',
  INACTIVE: 'neutral',
  CANCELLED: 'neutral',
  CLOSED: 'neutral',
  DISPOSED: 'neutral',
  ARCHIVED: 'neutral',
  RETIRED: 'neutral',
  CONSUMED: 'neutral',
  RETURNED_UNUSED: 'neutral',
  ISSUED: 'neutral',
  ISSUED_TO_RMA: 'neutral',
  NOT_STARTED: 'neutral',
  NOT_PLANNED: 'neutral',
  NO_RULE: 'neutral',
  PO_EXCLUDED: 'neutral',
  LOW: 'neutral',
};

/** Resolve a status value to its tone. Unknown values fall back to neutral. */
export function toneOf(
  value: string | null | undefined,
  overrides?: Record<string, Tone>,
): Tone {
  if (!value) return 'neutral';
  const key = value.toUpperCase();
  return overrides?.[key] ?? TONE[key] ?? 'neutral';
}

/** Background + foreground classes for a subtle (tinted) surface in this tone. */
export const TONE_SUBTLE: Record<Tone, string> = {
  neutral: 'bg-muted text-foreground-secondary',
  success: 'bg-accent text-primary',
  warning: 'bg-warning-subtle text-warning-foreground',
  danger: 'bg-danger-subtle text-danger-foreground',
  info: 'bg-info-subtle text-info-foreground',
};

/** Border class matching a subtle surface. */
export const TONE_BORDER: Record<Tone, string> = {
  neutral: 'border-border',
  success: 'border-success-border',
  warning: 'border-warning-border',
  danger: 'border-danger-border',
  info: 'border-info-border',
};

/** Solid fill, for dots, rails and chart marks. */
export const TONE_SOLID: Record<Tone, string> = {
  neutral: 'bg-border-strong',
  success: 'bg-primary',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  info: 'bg-info',
};

/** Foreground only, for icons and emphasised numbers on a plain surface. */
export const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-muted-foreground',
  success: 'text-primary',
  warning: 'text-warning-foreground',
  danger: 'text-danger-foreground',
  info: 'text-info-foreground',
};

/** Convenience: the subtle classes for a raw status value. */
export function statusClasses(
  value: string | null | undefined,
  overrides?: Record<string, Tone>,
): string {
  return TONE_SUBTLE[toneOf(value, overrides)];
}
