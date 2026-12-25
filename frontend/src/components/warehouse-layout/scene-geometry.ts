// Pure mapping from the WMS tree (Warehouse → Rack → Slot) to 3D geometry for
// the 3D view. No three.js import here, so it stays cheap to load and easy to
// reason about (and to check without a browser).
//
// Where a rack sits on the floor:
//   1. If the 2D Floor Plan has a RACK object linked to it (rackId), use that
//      object's centre and orientation, so 2D and 3D agree. This still applies
//      while the 2D editor is hidden — positions drawn earlier are kept.
//   2. Otherwise lay racks out automatically (autoLayout): one block per zone,
//      racks in a grid of parallel rows inside it, zone blocks packed into rows
//      so the whole layout fits the warehouse shape.
//
// Rack size: the rack's real size (Rack.lengthCm / widthCm / heightCm) when it
// has one, otherwise the defaults below. Two kinds of rack are drawn:
//   • shelf — selective pallet rack (uprights, beams, decks), slot = one bay cell
//   • floor — pallet on floor (rackType PALLET or template category
//             PALLET_ON_FLOOR): a marked floor area, slot = one pallet position.
//             "level" becomes a row across the area, since pallets aren't stacked
//             on beams.
// Slot colour follows the same placement-based states as the Racks & slots tab.

import type { LayoutObject } from '@/lib/api';
import { sizeOf } from './setup-health';
import { type Pt, type FloorRect as GeoRect, bbox, isRectilinear, outlineOf, pointInPolygon, polygonArea, rectInPolygon, rectsOverlap } from './floor-geometry';
import {
  type RackData, type SlotData, type WarehouseData,
  isBlocked, isOccupied, slotUtil,
} from './occupancy';

// ─── Dimensions (world units = metres) ─────────────────────────────────────────

export const SLOT_W = 1.0;   // default: along the rack (one column)
export const SLOT_H = 0.85;  // default: one level
export const RACK_D = 1.1;   // default: rack depth
export const BASE_Y = 0.12;  // first beam above the floor
export const PALLET_H = 0.14; // wooden pallet height
const FLOOR_SLOT_W = 1.35;   // default pallet position (1.2 m pallet + gap)
const FLOOR_ROW_D = 1.25;    // default pallet row depth
const FLOOR_STACK_H = 1.5;   // default max stack height on the floor
const AISLE = 2.8;           // widest aisle between rack rows (pallet racking)
const MIN_AISLE = 1.2;       // narrowest aisle (small shelving)
const ZONE_GAP = 5;          // gap between the floor-plan racks and the auto layout
const AUTO_ZONE_GAP = 3;     // main aisle between auto-laid zone blocks
export const FLOOR_MARGIN = 5; // floor around the racks

// ─── Slot state (Racks & slots tab rules + "reserved" from stock status) ───────

export type SlotState3D = 'empty' | 'inUse' | 'full' | 'reserved' | 'blocked';

/**
 * Blocked > Reserved > Full > In use > Available (decided with the user, PR8 Phase 3).
 * Reserved = at least one stock row in the slot is reserved for an order.
 */
export const slotState3D = (s: SlotData): SlotState3D =>
  isBlocked(s) ? 'blocked'
    : (s.reservedRows ?? 0) > 0 ? 'reserved'
      : !isOccupied(s) ? 'empty' : slotUtil(s) >= 90 ? 'full' : 'inUse';

// 3D status palette (reference design): green = available, blue = in use,
// orange = full, violet = reserved, red = blocked. Labels are translated in the UI
// (layout3d.w3d.status.<key>); `label` is the English fallback. The 2D tabs keep their own colours.
export const STATE_3D: Record<SlotState3D, { label: string; color: string; swatch: string; pill: string; dot: string }> = {
  empty:   { label: 'Available', color: '#22c55e', swatch: 'bg-primary border-primary', pill: 'bg-accent text-primary ring-1 ring-ring',  dot: 'bg-primary' },
  inUse:   { label: 'In use',    color: '#2563eb', swatch: 'bg-info border-info-border',   pill: 'bg-info-subtle text-info-foreground ring-1 ring-info',     dot: 'bg-info' },
  full:    { label: 'Full',      color: '#f59e0b', swatch: 'bg-warning border-warning-border', pill: 'bg-warning-subtle text-warning-foreground ring-1 ring-warning',  dot: 'bg-warning' },
  reserved: { label: 'Reserved', color: '#8b5cf6', swatch: 'bg-chart-4 border-chart-4', pill: 'bg-chart-4/10 text-chart-4 ring-1 ring-chart-4/40', dot: 'bg-chart-4' },
  blocked: { label: 'Blocked',   color: '#ef4444', swatch: 'bg-destructive border-destructive',     pill: 'bg-danger-subtle text-danger-foreground ring-1 ring-danger',        dot: 'bg-destructive' },
};
export const STATE_ORDER: SlotState3D[] = ['empty', 'inUse', 'full', 'reserved', 'blocked'];

/** Fill % filter buckets (slotUtil = stock rows ÷ capacity, same rule as Racks & slots). */
export type FillBucket = 'zero' | 'low' | 'mid' | 'high';
export const FILL_BUCKETS: FillBucket[] = ['zero', 'low', 'mid', 'high'];
export function fillBucket(s: SlotData): FillBucket {
  const u = slotUtil(s);
  return !isOccupied(s) ? 'zero' : u < 50 ? 'low' : u < 90 ? 'mid' : 'high';
}

/** Warehouse view modes (scene environment). No walls are drawn in any mode. */
export type EnvMode = 'open' | 'full' | 'rack';
export const GHOST_COLOR = '#e5e7eb'; // slots outside the current filter

// Real-warehouse palette (materials only, no photo textures).
export const COLORS = {
  upright: '#1d4ed8',   // blue upright frames
  beam: '#ea580c',      // orange load beams
  deck: '#cbd5e1',      // light wire / board deck
  carton: '#b98a5a',    // brown cardboard
  tape: '#d9b98c',      // packing tape on the carton top
  pallet: '#a47148',    // wooden pallet
  floor: '#d4d7da',     // light grey concrete
  floorJoint: '#c3c7cb',
  line: '#facc15',      // yellow floor marking
  sign: '#1e3a8a',      // overhead rack sign
  ghost: '#d1d5db',
} as const;

// ─── Placed geometry ───────────────────────────────────────────────────────────

export type RackKind = 'shelf' | 'floor';

export interface PlacedSlot {
  slot: SlotData;
  rack: RackData;
  state: SlotState3D;
  /** World-space centre of the slot volume. */
  pos: [number, number, number];
  /** Slot volume: along the rack, height, across the rack. */
  size: [number, number, number];
  /** Surface the stock stands on (deck top, or the floor). */
  baseY: number;
  rotY: number;
  kind: RackKind;
}

export interface PlacedRack {
  rack: RackData;
  kind: RackKind;
  /** World-space centre of the rack footprint (y = 0). */
  center: [number, number];
  /** Rotation around Y, radians. 0 = rack runs along +X. */
  rotY: number;
  levels: number;
  columns: number;
  length: number; // along the rack
  depth: number;  // across the rack
  height: number;
  /** One column (along the rack). */
  slotW: number;
  /** Shelf: one level. Floor: max stack height. */
  levelH: number;
  /** Floor only: one row across the area. Shelf: = depth. */
  rowD: number;
  zone: string;
}

export interface ZoneArea { zone: string; minX: number; minZ: number; maxX: number; maxZ: number }
export interface FloorRect {
  cx: number; cz: number; w: number; d: number;
  /** Real warehouse size (m) from Warehouse Master; null = not measured (floor is fitted to the racks). */
  real: { w: number; d: number } | null;
  /**
   * F3: floor shape in world X/Z (m) when the warehouse has a non-rectangular
   * outline (L / U / T …); null = plain rectangle (cx, cz, w, d). Centred like `real`.
   */
  outline: [number, number][] | null;
}

/**
 * Operational area from the 2D floor plan (RECEIVING / SHIPPING / STAGING / QC /
 * WORK / STORAGE / CUSTOM). Drawn only when at least one rack is placed from the
 * same plan, so racks and areas share one coordinate frame.
 */
export type AreaType = 'RECEIVING_AREA' | 'SHIPPING_AREA' | 'STAGING_AREA' | 'QC_AREA' | 'WORK_AREA' | 'STORAGE_AREA' | 'CUSTOM_AREA';
export const AREA_TYPES: AreaType[] = ['RECEIVING_AREA', 'SHIPPING_AREA', 'STAGING_AREA', 'QC_AREA', 'WORK_AREA', 'STORAGE_AREA', 'CUSTOM_AREA'];
export interface AreaRect {
  id: string; type: AreaType; name: string; code: string | null;
  cx: number; cz: number; w: number; d: number; rotY: number;
  minX: number; minZ: number; maxX: number; maxZ: number;
}

/**
 * A part of the floor that must stay clear, from the 2D plan: an AISLE, a DOOR, or
 * an area marked `{"walkway": true}` (same rule as the API's layout-geometry.ts).
 */
export type LaneKind = 'aisle' | 'door' | 'walkway';
export interface LaneRect {
  id: string; kind: LaneKind; name: string;
  cx: number; cz: number; w: number; d: number; rotY: number;
  minX: number; minZ: number; maxX: number; maxZ: number;
}

/** Building height (m): Warehouse Master's when recorded and tall enough, else estimated from the racks. */
export interface BuildingHeight { height: number; real: boolean }

export interface Scene3D {
  racks: PlacedRack[];
  slots: PlacedSlot[];
  zones: ZoneArea[];
  areas: AreaRect[];
  /** Keep-clear floor from the plan (aisles, doors, walkways). */
  lanes: LaneRect[];
  building: BuildingHeight;
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number; maxY: number };
  floor: FloorRect;
  /** F4/F5: rack positions that look wrong (rack ids). */
  placement: Placement;
  /** F6: scale and anchoring against the Floor Plan. */
  frame: SceneFrame;
}

/**
 * F4: racks outside the warehouse floor or overlapping another rack; F5: racks the
 * shape-aware auto-layout could not fit (drawn in a row below the floor).
 */
export interface Placement { outside: string[]; overlap: string[]; unplaced: string[] }

export const NO_ZONE = '—';
export const zoneOf = (r: RackData) => (r.zone && r.zone.trim()) || NO_ZONE;

/** Pallet-on-floor area rather than a beam rack. */
export const isFloorRack = (r: RackData) =>
  r.rackType === 'PALLET' || r.rackTypeMaster?.category === 'PALLET_ON_FLOOR';

/** cm → m, or null when missing / not a sensible size (0.3 m … 500 m). */
export function cmToM(cm: number | null | undefined): number | null {
  if (cm == null || !Number.isFinite(cm)) return null;
  const m = cm / 100;
  return m >= 0.3 && m <= 500 ? m : null;
}

/** Rack grid from its slots, so a slot outside the declared grid still gets a cell. */
export function rackGrid(r: RackData) {
  let levels = Math.max(1, r.levels || 1);
  let columns = Math.max(1, r.columns || 1);
  for (const s of r.slots ?? []) {
    if (s.level > levels) levels = s.level;
    if (s.column > columns) columns = s.column;
  }
  return { levels, columns };
}

/** Rack size in metres: real size (own, else its Rack Type's — same rule as Dashboard), defaults otherwise. */
export function rackSize(r: RackData) {
  const { levels, columns } = rackGrid(r);
  const sz = sizeOf(r);
  const kind: RackKind = isFloorRack(r) ? 'floor' : 'shelf';
  if (kind === 'floor') {
    const length = cmToM(sz.lengthCm) ?? columns * FLOOR_SLOT_W;
    const depth = cmToM(sz.widthCm) ?? levels * FLOOR_ROW_D;
    const height = cmToM(sz.heightCm) ?? FLOOR_STACK_H;
    return { kind, levels, columns, length, depth, height, slotW: length / columns, levelH: height, rowD: depth / levels };
  }
  const length = cmToM(sz.lengthCm) ?? columns * SLOT_W;
  const depth = cmToM(sz.widthCm) ?? RACK_D;
  const height = Math.max(cmToM(sz.heightCm) ?? BASE_Y + levels * SLOT_H, BASE_Y + levels * 0.3);
  return { kind, levels, columns, length, depth, height, slotW: length / columns, levelH: (height - BASE_Y) / levels, rowD: depth };
}

/** Local → world for a point on a rack. lx runs along the rack, lz across it. */
function toWorld(p: Pick<PlacedRack, 'center' | 'rotY'>, lx: number, lz: number): [number, number] {
  const c = Math.cos(p.rotY), s = Math.sin(p.rotY);
  // three.js Y rotation: x' = x cos + z sin, z' = -x sin + z cos
  return [p.center[0] + lx * c + lz * s, p.center[1] - lx * s + lz * c];
}

export function rackCorners(p: PlacedRack): [number, number][] {
  const hx = p.length / 2, hz = p.depth / 2;
  return [toWorld(p, -hx, -hz), toWorld(p, hx, -hz), toWorld(p, hx, hz), toWorld(p, -hx, hz)];
}

/** Slot cell in rack-local coordinates (lx along, lz across, y = centre height). */
export function slotLocal(p: PlacedRack, level: number, column: number) {
  const col = Math.max(1, column), lvl = Math.max(1, level);
  const lx = (col - 0.5) * p.slotW - p.length / 2;
  if (p.kind === 'floor') {
    const lz = (lvl - 0.5) * p.rowD - p.depth / 2;
    return { lx, lz, baseY: 0, y: p.levelH / 2, size: [p.slotW, p.levelH, p.rowD] as [number, number, number] };
  }
  const baseY = BASE_Y + (lvl - 1) * p.levelH;
  return { lx, lz: 0, baseY, y: baseY + p.levelH / 2, size: [p.slotW, p.levelH, p.depth] as [number, number, number] };
}

/**
 * Floor slab: covers every rack plus a margin, and is at least the warehouse's
 * real size when that is recorded (length → X, width → Z), centred on the racks.
 */
export function floorRect(
  b: { minX: number; minZ: number; maxX: number; maxZ: number },
  wh?: Pick<WarehouseData, 'lengthCm' | 'widthCm' | 'floorOutline'> | null,
  margin = FLOOR_MARGIN,
): FloorRect {
  const rl = cmToM(wh?.lengthCm), rw = cmToM(wh?.widthCm);
  const real = rl && rw ? { w: rl, d: rw } : null;
  // The floor edge is the real warehouse size; it only grows past it when racks
  // stick out (a data problem the Dashboard › Warehouse Space tab flags).
  const w = Math.max(b.maxX - b.minX + (real ? 0 : margin * 2), real?.w ?? 0);
  const d = Math.max(b.maxZ - b.minZ + (real ? 0 : margin * 2), real?.d ?? 0);
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  return { cx, cz, w, d, real, outline: real ? shapedOutline(wh, cx, cz) : null };
}

/** World points of a saved non-rectangular floor shape, centred on (cx, cz); null for a rectangle. */
function shapedOutline(wh: Pick<WarehouseData, 'lengthCm' | 'widthCm' | 'floorOutline'> | null | undefined, cx: number, cz: number) {
  if (!wh?.floorOutline) return null;
  const pts = outlineOf(wh);
  if (!pts || (pts.length === 4 && isRectilinear(pts))) return null; // a 4-corner box is just the rectangle
  const bb = bbox(pts);
  const ox = cx - bb.length / 2 - bb.minX, oz = cz - bb.width / 2 - bb.minZ;
  return pts.map(([x, z]) => [ox + x, oz + z] as [number, number]);
}

function place(r: RackData, center: [number, number], rotY: number, zone: string): PlacedRack {
  const sz = rackSize(r);
  return { rack: r, zone, center, rotY, ...sz };
}

/** Aisle between rack rows, scaled to the rack depth: narrow for small shelving, up to 2.8 m for pallet racks. */
export const aisleFor = (depth: number) => Math.min(AISLE, Math.max(MIN_AISLE, depth * 2.5));

export interface AutoPlacement { rack: RackData; zone: string; center: [number, number] }

const byCode = (a: RackData, b: RackData) => a.code.localeCompare(b.code, undefined, { numeric: true });
const ratioMiss = (w: number, d: number, target: number) => Math.abs(Math.log(Math.max(w, 0.1) / Math.max(d, 0.1) / target));

/** Step 1 of the auto layout: one block per zone, racks on a grid facing aisles. */
function zoneBlocks(racks: RackData[]) {
  const byZone = new Map<string, RackData[]>();
  for (const r of racks) {
    const z = zoneOf(r);
    if (!byZone.has(z)) byZone.set(z, []);
    byZone.get(z)!.push(r);
  }
  const zoneNames = [...byZone.keys()].sort((a, b) => (a === NO_ZONE ? 1 : b === NO_ZONE ? -1 : a.localeCompare(b, undefined, { numeric: true })));

  // 1) Each zone → a block with racks on a grid.
  const blocks = zoneNames.map((zone) => {
    const list = byZone.get(zone)!.slice().sort(byCode);
    const sizes = list.map(rackSize);
    const L = Math.max(...sizes.map((s) => s.length)), D = Math.max(...sizes.map((s) => s.depth));
    const aisle = aisleFor(D);
    const n = list.length;
    let best = { cols: 1, w: L, d: n * D + (n - 1) * aisle, miss: Infinity };
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      if (cols > 1 && Math.ceil(n / (cols - 1)) === rows) continue; // same rows, more empty cells
      const w = cols * L + (cols - 1) * aisle, d = rows * D + (rows - 1) * aisle;
      const miss = ratioMiss(w, d, 1);
      if (miss < best.miss - 1e-9) best = { cols, w, d, miss };
    }
    const items = list.map((rack, i) => {
      const c = i % best.cols, r = Math.floor(i / best.cols);
      return { rack, x: c * (L + aisle) + L / 2, z: r * (D + aisle) + D / 2 };
    });
    return { zone, w: best.w, d: best.d, items };
  });

  return blocks;
}

/**
 * Automatic rack layout (racks not drawn on the floor plan):
 *  - one block per zone (No zone last); racks sorted by code, left→right then
 *    row by row, every row facing an aisle sized to the rack depth;
 *  - each block wraps into as many columns as keeps it roughly square;
 *  - blocks are packed into rows of zones, choosing the arrangement whose overall
 *    shape best matches the warehouse (length × width when recorded) and that
 *    fits inside it when possible.
 * Racks are centred in their grid cell, so racks of a zone line up.
 */
export function autoLayout(
  racks: RackData[],
  wh?: Pick<WarehouseData, 'lengthCm' | 'widthCm'> | null,
  startZ = 0,
): AutoPlacement[] {
  if (!racks.length) return [];
  const blocks = zoneBlocks(racks);

  // 2) Pack zone blocks into rows of `perRow` zones; pick the best shape.
  const realW = cmToM(wh?.lengthCm), realD = cmToM(wh?.widthCm);
  const target = realW && realD ? realW / realD : 1.6;
  const pack = (perRow: number) => {
    const pos: { x: number; z: number }[] = [];
    let z = 0, w = 0;
    for (let i = 0; i < blocks.length; i += perRow) {
      const row = blocks.slice(i, i + perRow);
      let x = 0;
      for (const b of row) { pos.push({ x, z }); x += b.w + AUTO_ZONE_GAP; }
      w = Math.max(w, x - AUTO_ZONE_GAP);
      z += Math.max(...row.map((b) => b.d)) + AUTO_ZONE_GAP;
    }
    return { pos, w, d: z - AUTO_ZONE_GAP };
  };
  let chosen = pack(1), score = Infinity;
  for (let perRow = 1; perRow <= blocks.length; perRow++) {
    const p = pack(perRow);
    const fits = !realW || !realD || (p.w <= realW && p.d <= realD);
    const sc = ratioMiss(p.w, p.d, target) + (fits ? 0 : 10);
    if (sc < score - 1e-9) { score = sc; chosen = p; }
  }

  const out: AutoPlacement[] = [];
  blocks.forEach((b, i) => {
    const o = chosen.pos[i];
    for (const it of b.items) out.push({ rack: it.rack, zone: b.zone, center: [o.x + it.x, startZ + o.z + it.z] });
  });
  return out;
}

// ─── F5: auto layout inside a shaped floor (L / U / T / custom) ────────────────

const WALL_GAP = 1;     // m kept free along the walls by the auto layout
const SCAN_MAX = 160;   // candidate positions per axis (the step grows on big floors)
const UNPLACED_GAP = 3; // unplaced racks sit in a row this far below the floor

const geo = (center: [number, number], length: number, depth: number, rotY = 0): GeoRect => ({ center, length, depth, rotY });

/**
 * Auto layout for a non-rectangular floor, in the floor's own coordinates (m).
 * Zone blocks are built like the rectangle layout; each block takes the first
 * free spot (top-left first) where it sits fully on the floor with WALL_GAP to
 * the walls and a main aisle to other blocks. A block that does not fit is
 * regridded (a few shapes), then halved, down to single racks; racks that fit nowhere are
 * returned as `unplaced` (nothing is dropped silently).
 * Rectangular warehouses never come here: they keep autoLayout unchanged.
 */
export function autoLayoutInShape(racks: RackData[], poly: Pt[]): { placed: AutoPlacement[]; unplaced: RackData[] } {
  const placed: AutoPlacement[] = [];
  const unplaced: RackData[] = [];
  if (!racks.length) return { placed, unplaced };
  const bb = bbox(poly);
  const step = Math.max(0.5, Math.max(bb.length, bb.width) / SCAN_MAX);
  const taken: GeoRect[] = [];
  // Space only ever fills up, so a size that found no spot never will: skip it
  // (and anything at least as big) without scanning again.
  const failed: [number, number, number][] = [];
  let free = polygonArea(poly);

  const spot = (w: number, d: number, gap: number): [number, number] | null => {
    if (w * d > free + 1e-9) return null;
    if (failed.some(([fw, fd, fg]) => w >= fw - 1e-9 && d >= fd - 1e-9 && gap >= fg - 1e-9)) return null;
    const found = scan(w, d, gap);
    if (!found) failed.push([w, d, gap]);
    return found;
  };
  const scan = (w: number, d: number, gap: number): [number, number] | null => {
    for (let z = bb.minZ + WALL_GAP + d / 2; z + d / 2 + WALL_GAP <= bb.maxZ + 1e-9; z += step) {
      const x0 = bb.minX + WALL_GAP + w / 2;
      for (let x = x0; x + w / 2 + WALL_GAP <= bb.maxX + 1e-9; x += step) {
        // Blocks are never rotated here, so a plain box test is exact (gap = aisle
        // between them). On a hit, jump past that block (back onto the step grid).
        const hit = taken.find((t) => Math.abs(t.center[0] - x) * 2 < t.length + w + 2 * gap - 1e-7
          && Math.abs(t.center[1] - z) * 2 < t.depth + d + 2 * gap - 1e-7);
        if (hit) {
          const past = hit.center[0] + hit.length / 2 + gap + w / 2;
          x = x0 + Math.ceil((past - x0) / step - 1e-9) * step - step;
          continue;
        }
        if (!pointInPolygon([x, z], poly)) continue;
        if (!rectInPolygon(geo([x, z], w + 2 * WALL_GAP, d + 2 * WALL_GAP), poly)) continue;
        return [x, z];
      }
    }
    return null;
  };

  // `list` (one zone) on a grid with `cols` columns: block size + rack offsets.
  const grid = (list: RackData[], cols: number) => {
    const sizes = list.map(rackSize);
    const L = Math.max(...sizes.map((s) => s.length)), D = Math.max(...sizes.map((s) => s.depth));
    const aisle = aisleFor(D);
    const rows = Math.ceil(list.length / cols);
    return {
      w: cols * L + (cols - 1) * aisle, d: rows * D + (rows - 1) * aisle,
      items: list.map((rack, i) => ({ rack, x: (i % cols) * (L + aisle) + L / 2, z: Math.floor(i / cols) * (D + aisle) + D / 2 })),
    };
  };

  const put = (zone: string, list: RackData[], preferCols: number): void => {
    const n = list.length;
    // A few grid shapes: the zone's own, one row, one column, and in between.
    const tries = [...new Set([preferCols, n, 1, Math.ceil(n / 2), Math.max(1, Math.round(Math.sqrt(n)))])];
    for (const cols of tries) {
      const g = grid(list, cols);
      const at = spot(g.w, g.d, AUTO_ZONE_GAP);
      if (!at) continue;
      const ox = at[0] - g.w / 2, oz = at[1] - g.d / 2;
      taken.push(geo(at, g.w, g.d));
      free -= g.w * g.d;
      for (const it of g.items) placed.push({ rack: it.rack, zone, center: [ox + it.x, oz + it.z] });
      return;
    }
    if (n === 1) { unplaced.push(list[0]); return; }
    const half = Math.ceil(n / 2);
    put(zone, list.slice(0, half), Math.max(1, Math.round(Math.sqrt(half))));
    put(zone, list.slice(half), Math.max(1, Math.round(Math.sqrt(n - half))));
  };

  for (const b of zoneBlocks(racks)) {
    const list = b.items.map((it) => it.rack);
    const cols = b.items.filter((it) => it.z === b.items[0].z).length;
    put(b.zone, list, cols);
  }
  return { placed, unplaced };
}

/** Non-rectangular floor outline of a warehouse (its own coordinates), else null. */
function shapedPoints(wh: Pick<WarehouseData, 'lengthCm' | 'widthCm' | 'floorOutline'> | null | undefined): Pt[] | null {
  if (!wh?.floorOutline) return null;
  const pts = outlineOf(wh);
  return pts && !(pts.length === 4 && isRectilinear(pts)) ? pts : null;
}

/**
 * The automatic layout rule shared by 3D and the setup wizard preview: a shaped
 * floor uses autoLayoutInShape (own coordinates); anything else keeps autoLayout.
 */
export function autoPlace(racks: RackData[], wh: Pick<WarehouseData, 'lengthCm' | 'widthCm' | 'floorOutline'> | null | undefined) {
  const outline = shapedPoints(wh);
  if (!outline) return { placed: autoLayout(racks, wh), unplaced: [] as RackData[], outline: null };
  return { ...autoLayoutInShape(racks, outline), outline };
}

/** F4: racks outside the floor polygon, and racks overlapping each other (touching is fine). */
export function placementIssues(racks: PlacedRack[], floorPoly: Pt[] | null): { outside: string[]; overlap: string[] } {
  const g = racks.map((p) => geo(p.center, p.length, p.depth, p.rotY));
  const box = racks.map((p) => {
    const c = rackCorners(p);
    return { minX: Math.min(...c.map((q) => q[0])), maxX: Math.max(...c.map((q) => q[0])), minZ: Math.min(...c.map((q) => q[1])), maxZ: Math.max(...c.map((q) => q[1])) };
  });
  const outside = floorPoly ? racks.filter((_, i) => !rectInPolygon(g[i], floorPoly)).map((p) => p.rack.id) : [];
  const over = new Set<string>();
  for (let i = 0; i < racks.length; i++) {
    for (let j = i + 1; j < racks.length; j++) {
      const a = box[i], b = box[j];
      if (a.maxX <= b.minX || b.maxX <= a.minX || a.maxZ <= b.minZ || b.maxZ <= a.minZ) continue;
      if (rectsOverlap(g[i], g[j])) { over.add(racks[i].rack.id); over.add(racks[j].rack.id); }
    }
  }
  return { outside, overlap: racks.filter((p) => over.has(p.rack.id)).map((p) => p.rack.id) };
}

/** F6: plan scale and floor anchor saved on the layout by the 3D arrange mode (null = not yet). */
export interface PlanFrame { metersPerUnit?: number | null; floorOriginX?: number | null; floorOriginZ?: number | null }

/** F6: a rack's position while arranging in 3D: centre (m) and facing (deg, 0 = along +X). */
export interface RackPose { center: [number, number]; deg: number }

/** F6: how the scene maps to the Floor Plan. */
export interface SceneFrame {
  /** Metres per plan unit used for plan-drawn racks and areas. */
  scale: number;
  /** The floor sits where the layout says (saved from 3D), not fitted round the racks. */
  anchored: boolean;
  /** Racks placed from the Floor Plan. */
  planRacks: number;
}

const rackBox = (racks: PlacedRack[]) => {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const p of racks) {
    for (const [x, z] of rackCorners(p)) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
  }
  return racks.length ? { minX, minZ, maxX, maxZ } : { minX: -5, minZ: -5, maxX: 5, maxZ: 5 };
};

/** F6: facing of a placed rack in whole degrees (0..359; rotY = -deg). */
export const poseDeg = (p: Pick<PlacedRack, 'rotY'>) => ((Math.round((-p.rotY * 180) / Math.PI) % 360) + 360) % 360;

/** Floor and plan scale held still while racks are being edited (adding, removing or resizing a rack must not move them). */
export interface ScenePin { floor: FloorRect; scale: number }

/** Keep-clear role of a plan object, or null. Mirrors PLAN_ROLE + isWalkway in the API. */
export function laneKind(o: Pick<LayoutObject, 'objectType' | 'metadata'>): LaneKind | null {
  if (o.objectType === 'AISLE') return 'aisle';
  if (o.objectType === 'DOOR') return 'door';
  if (o.objectType === 'ZONE' || AREA_TYPES.includes(o.objectType as AreaType)) {
    try { return o.metadata && JSON.parse(o.metadata)?.walkway === true ? 'walkway' : null; } catch { return null; }
  }
  return null;
}

export function buildScene(
  wh: WarehouseData | null, layoutObjects: LayoutObject[] = [],
  plan: PlanFrame | null = null, draft: Map<string, RackPose> | null = null, pin: ScenePin | null = null,
): Scene3D {
  const racks = (wh?.racks ?? []).filter((r) => r.isActive !== false);
  const placed: PlacedRack[] = [];

  // 1) Racks drawn on the 2D floor plan.
  const drawn = new Map<string, LayoutObject>();
  for (const o of layoutObjects) if (o.objectType === 'RACK' && o.rackId) drawn.set(o.rackId, o);

  const linked = racks.filter((r) => drawn.has(r.id));
  // F6: a plan saved from 3D records its scale (metres per unit). Older plans have
  // arbitrary units: scale them up just enough that every linked rack fits its
  // drawn footprint, so racks never overlap each other.
  const mpu = plan?.metersPerUnit && plan.metersPerUnit > 0 ? plan.metersPerUnit : null;
  let k = mpu ?? 1;
  if (!mpu) {
    for (const r of linked) {
      const o = drawn.get(r.id)!;
      const need = rackSize(r).length;
      const have = Math.max(o.width, o.height, 0.1);
      k = Math.max(k, need / have);
    }
  }
  if (pin) k = pin.scale;
  let linkedMaxZ = -Infinity;
  for (const r of linked) {
    const o = drawn.get(r.id)!;
    const alongX = o.width >= o.height;
    const rotY = (alongX ? 0 : -Math.PI / 2) - ((o.rotation || 0) * Math.PI) / 180;
    const p = place(r, [(o.x + o.width / 2) * k, (o.y + o.height / 2) * k], rotY, zoneOf(r));
    placed.push(p);
    for (const [, z] of rackCorners(p)) linkedMaxZ = Math.max(linkedMaxZ, z);
  }

  // 2) Everything else: automatic layout, below the floor-plan racks if any.
  const rest = racks.filter((r) => !drawn.has(r.id));
  // F5: a shaped warehouse with no plan-drawn racks lays out inside its real shape,
  // in the outline's own coordinates (the floor is then anchored, not centred).
  const shape = linked.length ? null : shapedPoints(wh);
  let unplaced: RackData[] = [];
  if (shape) {
    const res = autoLayoutInShape(rest, shape);
    for (const a of res.placed) placed.push(place(a.rack, a.center, 0, a.zone));
    const bb = bbox(shape);
    let x = bb.minX;
    for (const r of res.unplaced) {
      const sz = rackSize(r);
      placed.push(place(r, [x + sz.length / 2, bb.maxZ + UNPLACED_GAP + sz.depth / 2], 0, zoneOf(r)));
      x += sz.length + 1;
      unplaced.push(r);
    }
  } else {
    const startZ = Number.isFinite(linkedMaxZ) ? linkedMaxZ + ZONE_GAP : 0;
    for (const a of autoLayout(rest, wh, startZ)) placed.push(place(a.rack, a.center, 0, a.zone));
  }

  // Operational areas from the same plan (same scale k as the linked racks).
  const areas: AreaRect[] = [];
  const lanes: LaneRect[] = [];
  if (linked.length) {
    for (const o of layoutObjects) {
      const lane = laneKind(o);
      if ((!lane && !AREA_TYPES.includes(o.objectType as AreaType)) || o.status === 'INACTIVE') continue;
      if (!(o.width > 0 && o.height > 0)) continue;
      const w = o.width * k, d = o.height * k;
      const cx = (o.x + o.width / 2) * k, cz = (o.y + o.height / 2) * k;
      const rotY = -((o.rotation || 0) * Math.PI) / 180;
      // Axis-aligned bounds of the (possibly rotated) rectangle.
      const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
      const hx = (w * c + d * s) / 2, hz = (w * s + d * c) / 2;
      const rect = { id: o.id, name: o.name, cx, cz, w, d, rotY, minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz };
      if (lane) lanes.push({ ...rect, kind: lane });
      else areas.push({ ...rect, type: o.objectType as AreaType, code: o.code });
    }
  }

  // Floor: fixed before any arranging, so it never follows racks being dragged.
  const all = rackBox(placed);
  for (const a of [...areas, ...lanes]) {
    all.minX = Math.min(all.minX, a.minX); all.maxX = Math.max(all.maxX, a.maxX);
    all.minZ = Math.min(all.minZ, a.minZ); all.maxZ = Math.max(all.maxZ, a.maxZ);
  }
  const pts = wh ? outlineOf(wh) : null;
  const anchor = linked.length && mpu && plan?.floorOriginX != null && plan?.floorOriginZ != null && pts
    ? [plan.floorOriginX, plan.floorOriginZ] as Pt : null;
  let floor: FloorRect;
  if (shape) {
    const bb = bbox(shape);
    floor = { cx: bb.minX + bb.length / 2, cz: bb.minZ + bb.width / 2, w: bb.length, d: bb.width, real: { w: bb.length, d: bb.width }, outline: shape };
  } else if (anchor && pts) {
    // F6: the floor sits where the arranged racks were saved against.
    const bb = bbox(pts);
    const moved = pts.map(([x, z]) => [anchor[0] + x - bb.minX, anchor[1] + z - bb.minZ] as Pt);
    const shaped = !(pts.length === 4 && isRectilinear(pts));
    floor = { cx: anchor[0] + bb.length / 2, cz: anchor[1] + bb.width / 2, w: bb.length, d: bb.width,
      real: { w: bb.length, d: bb.width }, outline: shaped ? moved : null };
  } else {
    floor = floorRect(all, wh);
  }

  if (pin) floor = pin.floor;

  // F6: racks being arranged take their draft position (every rack is then placed by hand).
  if (draft) {
    for (const p of placed) {
      const pose = draft.get(p.rack.id);
      if (pose) { p.center = pose.center; p.rotY = (-pose.deg * Math.PI) / 180; }
    }
    unplaced = [];
  }

  // Slots
  const slots: PlacedSlot[] = [];
  for (const p of placed) {
    for (const s of p.rack.slots ?? []) {
      const c = slotLocal(p, s.level, s.column);
      const [x, z] = toWorld(p, c.lx, c.lz);
      slots.push({ slot: s, rack: p.rack, state: slotState3D(s), pos: [x, c.y, z], size: c.size, baseY: c.baseY, rotY: p.rotY, kind: p.kind });
    }
  }

  // Zone floor areas (around each zone's racks)
  const zoneBox = new Map<string, ZoneArea>();
  let maxY = 0;
  for (const p of placed) {
    for (const [x, z] of rackCorners(p)) {
      const b = zoneBox.get(p.zone) ?? { zone: p.zone, minX: x, minZ: z, maxX: x, maxZ: z };
      b.minX = Math.min(b.minX, x); b.maxX = Math.max(b.maxX, x); b.minZ = Math.min(b.minZ, z); b.maxZ = Math.max(b.maxZ, z);
      zoneBox.set(p.zone, b);
    }
    maxY = Math.max(maxY, p.height);
  }
  const zones = [...zoneBox.values()].map((b) => ({ ...b, minX: b.minX - 1.2, minZ: b.minZ - 1.2, maxX: b.maxX + 1.2, maxZ: b.maxZ + 1.2 }));
  // `bounds` = racks only (camera framing); the floor also covers the areas.
  const bounds = { ...rackBox(placed), maxY };

  // F4: check every placed rack against the real floor (not the slab grown round racks).
  const unplacedIds = new Set(unplaced.map((r) => r.id));
  const issues = placementIssues(placed.filter((p) => !unplacedIds.has(p.rack.id)), floorPolygonOf(floor));
  const placement: Placement = { ...issues, unplaced: unplaced.map((r) => r.id) };

  const realH = cmToM(wh?.heightCm);
  const building: BuildingHeight = realH && realH >= maxY ? { height: realH, real: true } : { height: Math.max(6, maxY + 2.5), real: false };

  return { racks: placed, slots, zones, areas, lanes, building, bounds, floor, placement, frame: { scale: k, anchored: !!anchor, planRacks: linked.length } };
}

/** The real warehouse floor in world X/Z (m); null when its size is not recorded. */
export function floorPolygonOf(floor: FloorRect): Pt[] | null {
  const fr = floor.real;
  return floor.outline ?? (fr
    ? [[floor.cx - fr.w / 2, floor.cz - fr.d / 2], [floor.cx + fr.w / 2, floor.cz - fr.d / 2],
      [floor.cx + fr.w / 2, floor.cz + fr.d / 2], [floor.cx - fr.w / 2, floor.cz + fr.d / 2]]
    : null);
}

/**
 * F6: what blocks saving an arrangement — racks off the floor or overlapping.
 * A rack bigger than the floor both ways can never fit, so it does not block
 * (same rule as the API; the setup card still lists it).
 */
export function arrangeIssues(scene: Pick<Scene3D, 'racks' | 'floor'>): { outside: string[]; overlap: string[] } {
  const poly = floorPolygonOf(scene.floor);
  const res = placementIssues(scene.racks, poly);
  if (!poly) return res;
  const bb = bbox(poly);
  const never = new Set(scene.racks.filter((p) => !((p.length <= bb.length + 1e-9 && p.depth <= bb.width + 1e-9)
    || (p.length <= bb.width + 1e-9 && p.depth <= bb.length + 1e-9))).map((p) => p.rack.id));
  return { outside: res.outside.filter((id) => !never.has(id)), overlap: res.overlap };
}

/**
 * F6, while dragging: would the racks in `ids`, shifted by (dx, dz), sit on the
 * floor without overlapping a rack that stays put? Same rules as arrangeIssues.
 */
export function moveFits(scene: Pick<Scene3D, 'racks' | 'floor'> & { lanes?: LaneRect[] }, ids: Set<string>, dx: number, dz: number): boolean {
  const poly = floorPolygonOf(scene.floor);
  const bb = poly ? bbox(poly) : null;
  const box = (g: GeoRect) => {
    const c = rackCorners({ center: g.center, rotY: g.rotY, length: g.length, depth: g.depth } as PlacedRack);
    return { minX: Math.min(...c.map((q) => q[0])), maxX: Math.max(...c.map((q) => q[0])), minZ: Math.min(...c.map((q) => q[1])), maxZ: Math.max(...c.map((q) => q[1])) };
  };
  const still = scene.racks.filter((p) => !ids.has(p.rack.id)).map((p) => {
    const g = geo(p.center, p.length, p.depth, p.rotY);
    return { g, b: box(g) };
  });
  for (const p of scene.racks) {
    if (!ids.has(p.rack.id)) continue;
    const g = geo([p.center[0] + dx, p.center[1] + dz], p.length, p.depth, p.rotY);
    const canFit = !bb || (p.length <= bb.length + 1e-9 && p.depth <= bb.width + 1e-9) || (p.length <= bb.width + 1e-9 && p.depth <= bb.length + 1e-9);
    if (poly && canFit && !rectInPolygon(g, poly)) return false;
    if (scene.lanes?.some((l) => rectsOverlap(g, geo([l.cx, l.cz], l.w, l.d, l.rotY)))) return false;
    const b = box(g);
    for (const o of still) {
      if (b.maxX <= o.b.minX || o.b.maxX <= b.minX || b.maxZ <= o.b.minZ || o.b.maxZ <= b.minZ) continue;
      if (rectsOverlap(g, o.g)) return false;
    }
  }
  return true;
}

/** Racks standing on a keep-clear part of the floor (aisle, door, walkway). */
export function keepClearHits(scene: Pick<Scene3D, 'racks' | 'lanes'>): string[] {
  if (!scene.lanes.length) return [];
  const lanes = scene.lanes.map((l) => geo([l.cx, l.cz], l.w, l.d, l.rotY));
  return scene.racks.filter((p) => { const g = geo(p.center, p.length, p.depth, p.rotY); return lanes.some((l) => rectsOverlap(g, l)); })
    .map((p) => p.rack.id);
}

/**
 * F6: turn racks 90° (facing +90). One rack turns on the spot; several turn
 * together round the middle of their group, keeping their spacing.
 */
export function rotatePoses(poses: Map<string, RackPose>, ids: string[]): Map<string, RackPose> {
  const out = new Map(poses);
  const list = ids.map((id) => [id, poses.get(id)] as const).filter((e): e is readonly [string, RackPose] => !!e[1]);
  if (!list.length) return out;
  const xs = list.map(([, p]) => p.center[0]), zs = list.map(([, p]) => p.center[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  for (const [id, p] of list) {
    const dx = p.center[0] - cx, dz = p.center[1] - cz;
    // Facing +90° turns +X into +Z (three.js Y rotation with rotY = -deg).
    out.set(id, { center: [cx - dz, cz + dx], deg: (p.deg + 90) % 360 });
  }
  return out;
}

/** Bounds of a subset of racks (used to frame the camera on a filter). */
export function boundsOf(racks: PlacedRack[]) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity, maxY = 1;
  for (const p of racks) {
    for (const [x, z] of rackCorners(p)) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    maxY = Math.max(maxY, p.height);
  }
  if (!racks.length) return { minX: -5, minZ: -5, maxX: 5, maxZ: 5, maxY };
  return { minX, minZ, maxX, maxZ, maxY };
}

export { toWorld as rackToWorld };

// ─── Rack structure (uprights, bracing, beams) ─────────────────────────────────

/** Column boundaries that get an upright frame: both ends, then every bay (~2.7 m). */
export function frameColumns(columns: number, slotW: number): number[] {
  const every = Math.max(1, Math.round(2.7 / Math.max(slotW, 0.1)));
  const out: number[] = [];
  for (let c = 0; c <= columns; c += every) out.push(c);
  if (out[out.length - 1] !== columns) out.push(columns);
  return out;
}

/** Diagonal bracing panels up a frame: [yBottom, yTop] pairs, ~1.2 m each, zig-zag. */
export function bracingPanels(height: number, panel = 1.2): [number, number][] {
  const n = Math.max(1, Math.round(height / panel));
  const h = height / n;
  return Array.from({ length: n }, (_, i) => [i * h, (i + 1) * h] as [number, number]);
}

// ─── Cartons on a slot ─────────────────────────────────────────────────────────

export interface CartonBox {
  /** Centre, local to the slot: x along the rack, z across, y above the pallet top. */
  x: number; y: number; z: number;
  sx: number; sy: number; sz: number;
}

/** How many cartons a slot can show, given its space. */
export function cartonGrid(w: number, d: number, h: number, maxLayers = 3) {
  const nx = w >= 0.9 ? 2 : 1;
  const nz = d >= 0.7 ? 2 : 1;
  const layers = Math.max(1, Math.min(maxLayers, Math.floor(h / 0.28)));
  return { nx, nz, layers, cap: nx * nz * layers };
}

/**
 * Number of cartons to draw: none when empty, otherwise proportional to slot
 * fill (stock rows ÷ capacity), at least one, at most `cap`.
 */
export function cartonCount(slot: SlotData, cap: number): number {
  if (!isOccupied(slot) || cap <= 0) return 0;
  return Math.max(1, Math.min(cap, Math.round((slotUtil(slot) / 100) * cap)));
}

/**
 * Lay `count` cartons on a pallet of size w × d with height h available above it.
 * Bottom layer fills first; boxes are slightly smaller than their cell so the
 * gaps read as separate cartons.
 */
export function cartonLayout(count: number, w: number, d: number, h: number, maxLayers = 3): CartonBox[] {
  const { nx, nz, layers, cap } = cartonGrid(w, d, h, maxLayers);
  const n = Math.max(0, Math.min(cap, Math.floor(count)));
  const cw = w / nx, cd = d / nz;
  const ch = Math.min(h / layers, 0.5);
  const out: CartonBox[] = [];
  for (let i = 0; i < n; i++) {
    const layer = Math.floor(i / (nx * nz));
    const cell = i % (nx * nz);
    const ix = cell % nx, iz = Math.floor(cell / nx);
    out.push({
      x: (ix + 0.5) * cw - w / 2,
      z: (iz + 0.5) * cd - d / 2,
      y: layer * ch + (ch * 0.94) / 2,
      sx: cw * 0.92, sy: ch * 0.94, sz: cd * 0.92,
    });
  }
  return out;
}

// ─── View modes ────────────────────────────────────────────────────────────────
// Status: cartons are drawn in natural cardboard brown; the number of cartons
//         shows how full a slot is and an empty slot is an empty shelf.
// Fill %: slotUtil = stock rows in the slot ÷ slot capacity (same rule as the
//         Racks & slots tab — capacity counts stock rows, not units).
// Stock age: whole days from the OLDEST receivedDate of stock still in the slot
//         to the server's `asOf` time (GET /warehouse/:id/slot-stock-age).
// Blocked slots stay red in every mode so a blocked location is never hidden.

export type ViewMode = 'status' | 'fill' | 'age';

/** `key` is the translation key under layout3d.bands; `label` is the English fallback. */
export interface Band { key: string; label: string; color: string }

export const FILL_BANDS: (Band & { max: number })[] = [
  { key: 'fill1', max: 29, label: '1–29%', color: '#bbf7d0' },
  { key: 'fill2', max: 59, label: '30–59%', color: '#86efac' },
  { key: 'fill3', max: 89, label: '60–89%', color: '#22c55e' },
  { key: 'fill4', max: 100, label: '90–100%', color: '#15803d' },
];

export const AGE_BANDS: (Band & { maxDays: number })[] = [
  { key: 'age1', maxDays: 6, label: 'Under 7 days', color: '#bbf7d0' },
  { key: 'age2', maxDays: 30, label: '7–30 days', color: '#4ade80' },
  { key: 'age3', maxDays: 90, label: '31–90 days', color: '#16a34a' },
  { key: 'age4', maxDays: Infinity, label: 'Over 90 days', color: '#14532d' },
];

/** a → b by t (0…1), hex in / hex out. */
export function mixHex(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** Status colour mode: kraft cartons take a little of the slot's status colour, so stock reads blue / orange from afar. */
export const CARTON_TINT: Record<SlotState3D, string> = {
  empty: mixHex('#d8c09a', STATE_3D.empty.color, 0.38),
  inUse: mixHex('#d8c09a', STATE_3D.inUse.color, 0.38),
  full: mixHex('#d8c09a', STATE_3D.full.color, 0.38),
  reserved: mixHex('#d8c09a', STATE_3D.reserved.color, 0.5),
  blocked: STATE_3D.blocked.color,
};

/** Status deck: strong where stock sits, pale where the slot is free, so free space reads at a glance. */
export const DECK_STATUS: Record<SlotState3D, string> = {
  empty: mixHex(STATE_3D.empty.color, '#ffffff', 0.8),
  inUse: mixHex(STATE_3D.inUse.color, '#ffffff', 0.04),
  full: mixHex(STATE_3D.full.color, '#ffffff', 0.04),
  reserved: mixHex(STATE_3D.reserved.color, '#ffffff', 0.04),
  blocked: mixHex(STATE_3D.blocked.color, '#ffffff', 0.55),
};

export const NO_AGE_COLOR = '#cbd5e1';   // occupied, but no age row (yet)
export const PALLET_COLOR = COLORS.deck; // legend swatch for an empty slot (bare deck)

export const fillBand = (util: number) => FILL_BANDS.find((b) => util <= b.max) ?? FILL_BANDS[FILL_BANDS.length - 1];
export const ageBand = (days: number) => AGE_BANDS.find((b) => days <= b.maxDays) ?? AGE_BANDS[AGE_BANDS.length - 1];

export function ageDays(oldestIso: string, asOfIso: string): number {
  const d = (Date.parse(asOfIso) - Date.parse(oldestIso)) / 86_400_000;
  return Number.isFinite(d) ? Math.max(0, Math.floor(d)) : 0;
}

/** Carton colour for a slot in the given mode; null = no carton (empty slot). */
export function slotColor(s: SlotData, mode: ViewMode, ageOf?: (slotId: string) => number | null): string | null {
  if (isBlocked(s)) return STATE_3D.blocked.color;
  if (!isOccupied(s)) return null;
  if (mode === 'status') return CARTON_TINT[slotState3D(s)];
  if (mode === 'fill') return fillBand(slotUtil(s)).color;
  const d = ageOf?.(s.id);
  return d == null ? NO_AGE_COLOR : ageBand(d).color;
}
