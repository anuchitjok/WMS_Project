// Placement-based occupancy derivations, shared by the Control Center and the
// Floor Plan. Extracted verbatim from warehouse-layout/page.tsx (Sprint 4) so
// both tabs colour and count locations identically.
//
// Source of truth is ACTUAL STOCK PLACEMENT (slot._count.stockItems, i.e.
// StockItem.slotId) — never slot.status, which no write path keeps in sync.

// ─── Types ────────────────────────────────────────────────────────────────────

export type SlotStatus = 'EMPTY' | 'OCCUPIED' | 'RESERVED' | 'QUARANTINE' | 'RTV' | 'BLOCKED';

export interface SlotData {
  id: string; code: string; name?: string; level: number; column: number;
  status: SlotStatus; slotType: string; capacity: number;
  _count?: { stockItems: number }; updatedAt?: string;
  /**
   * 3D view only (PR8 Phase 3): stock rows / quantity in this slot reserved for
   * orders (StockItem status RESERVED), from the existing /inventory list.
   * Undefined when not loaded; the 2D tabs never set it.
   */
  reservedRows?: number; reservedQty?: number;
}
export interface RackData {
  id: string; code: string; name?: string; zone?: string; rackType: string;
  levels: number; columns: number; isActive: boolean; updatedAt?: string;
  /** Real size in cm (migration 29). Null = not measured; the 3D view uses defaults. */
  lengthCm?: number | null; widthCm?: number | null; heightCm?: number | null;
  rackTypeId?: string | null;
  /** Only present when the API includes the template relation. */
  rackTypeMaster?: { category?: string | null; lengthCm?: number | null; widthCm?: number | null; heightCm?: number | null } | null;
  /** Own size with every missing value taken from the Rack Type (backend space-math, same as Dashboard). */
  effectiveSize?: { lengthCm: number | null; widthCm: number | null; heightCm: number | null } | null;
  slots: SlotData[];
  _count?: { slots: number; stockItems: number };
}
export interface WarehouseData {
  id: string; code: string; name: string; location?: string;
  /** Real floor size in cm (migration 29). Null = not measured. */
  lengthCm?: number | null; widthCm?: number | null; heightCm?: number | null;
  /** % of the floor usable after aisles (Warehouse Master); null/undefined = 100. */
  usableAreaPct?: number | null;
  /** Floor shape (migration 33); null/undefined = rectangle from length × width. */
  floorOutline?: unknown;
  racks: RackData[];
  _count?: { racks: number; stockItems: number };
}

// ─── Placement-based derivations (source of truth = stock items in slot) ────────

export const slotItems = (s: SlotData) => s._count?.stockItems ?? 0;
export const isOccupied = (s: SlotData) => slotItems(s) > 0;
export const isBlocked = (s: SlotData) => s.status === 'BLOCKED';
export const slotUtil = (s: SlotData) => (s.capacity > 0 ? Math.min(100, Math.round((slotItems(s) / s.capacity) * 100)) : (isOccupied(s) ? 100 : 0));

export interface Metrics { total: number; occupied: number; available: number; blocked: number; items: number; utilPct: number; }
export function rackMetrics(r: RackData): Metrics {
  const slots = r.slots ?? [];
  const total = slots.length;
  const occupied = slots.filter(isOccupied).length;
  const blocked = slots.filter(isBlocked).length;
  const items = r._count?.stockItems ?? slots.reduce((a, s) => a + slotItems(s), 0);
  return { total, occupied, blocked, available: Math.max(0, total - occupied - blocked), items, utilPct: total ? Math.round((occupied / total) * 100) : 0 };
}
export function whMetrics(w: WarehouseData): Metrics {
  return (w.racks ?? []).reduce((acc, r) => {
    const m = rackMetrics(r);
    return { total: acc.total + m.total, occupied: acc.occupied + m.occupied, blocked: acc.blocked + m.blocked,
      available: acc.available + m.available, items: acc.items + m.items, utilPct: 0 };
  }, { total: 0, occupied: 0, blocked: 0, available: 0, items: 0, utilPct: 0 } as Metrics);
}
export const withRate = (m: Metrics): Metrics => ({ ...m, utilPct: m.total ? Math.round((m.occupied / m.total) * 100) : 0 });

export type StatusLevel = 'normal' | 'warning' | 'critical';
export function levelOf(util: number, blocked: number, total: number): StatusLevel {
  const blockShare = total ? blocked / total : 0;
  if (util >= 90 || blockShare >= 0.2) return 'critical';
  if (util >= 70 || blockShare >= 0.1) return 'warning';
  return 'normal';
}
export const LEVEL_CFG: Record<StatusLevel, { label: string; pill: string; dot: string; bar: string }> = {
  normal:   { label: 'Normal',   pill: 'bg-accent text-primary', dot: 'bg-primary', bar: 'bg-primary' },
  warning:  { label: 'Warning',  pill: 'bg-warning-subtle text-warning-foreground',     dot: 'bg-warning',   bar: 'bg-warning' },
  critical: { label: 'Critical', pill: 'bg-danger-subtle text-danger-foreground',         dot: 'bg-destructive',     bar: 'bg-destructive' },
};

// Heatmap color scale (Green=Available, Yellow=Medium, Orange=High, Red=Critical).
export function heatCell(util: number, occupied: boolean) {
  if (!occupied) return 'bg-accent border-success-border text-primary';
  if (util >= 90) return 'bg-destructive border-destructive text-white';
  if (util >= 60) return 'bg-warning border-warning-border text-white';
  if (util >= 30) return 'bg-warning border-warning-border text-warning-foreground';
  return 'bg-primary border-primary text-white';
}

export const SLOT_CFG: Record<SlotStatus, { label: string; pill: string }> = {
  EMPTY:      { label: 'Available',  pill: 'bg-accent text-primary' },
  OCCUPIED:   { label: 'Occupied',   pill: 'bg-warning-subtle text-warning-foreground' },
  RESERVED:   { label: 'Reserved',   pill: 'bg-warning-subtle text-warning-foreground' },
  QUARANTINE: { label: 'On Hold',    pill: 'bg-info-subtle text-info-foreground' },
  RTV:        { label: 'RTV',        pill: 'bg-warning-subtle text-warning-foreground' },
  BLOCKED:    { label: 'Blocked',    pill: 'bg-danger-subtle text-danger-foreground' },
};

// SVG-friendly twin of heatCell above, for the Floor Plan canvas. The
// thresholds are duplicated deliberately close to their source so the two
// surfaces cannot drift: a bin must read the same on the heatmap and the map.
export function heatFill(util: number, occupied: boolean): { fill: string; stroke: string } {
  if (!occupied) return { fill: '#ecfdf5', stroke: '#6ee7b7' };
  if (util >= 90) return { fill: '#ef4444', stroke: '#dc2626' };
  if (util >= 60) return { fill: '#f97316', stroke: '#ea580c' };
  if (util >= 30) return { fill: '#facc15', stroke: '#ca8a04' };
  return { fill: '#22c55e', stroke: '#16a34a' };
}
