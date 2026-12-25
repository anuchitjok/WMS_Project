// Pure logic of the 3D layout editor: the draft, undo / redo, what changed, what is
// wrong with it, and where a new rack can go. No React, no three.js, no API calls.
//
// Two kinds of change sit in one draft, because they are stored in two places:
//   • position / facing  → a drawing on the Floor Plan (PUT …/rack-positions)
//   • zone / size        → the rack itself in Warehouse Master (PATCH …/racks/:id)
// Adding and deleting racks are not part of the draft: they are done one at a time
// through their own API, each with its own confirmation.

import { type FloorRect as GeoRect, type Pt, bbox, rectInPolygon, rectsOverlap } from './floor-geometry';
import type { RackData, WarehouseData } from './occupancy';
import {
  type LaneRect, type PlacedRack, type RackPose, type Scene3D,
  arrangeIssues, floorPolygonOf, keepClearHits, rackSize,
} from './scene-geometry';
import { sizeOf } from './setup-health';

// ─── Draft ─────────────────────────────────────────────────────────────────────

/** heightCm null = still not measured. */
export interface SizeEdit { lengthCm: number; widthCm: number; heightCm: number | null }
/** A Rack Type picked for a rack (its size replaces the rack's own). */
export interface TypeEdit extends SizeEdit { id: string; code: string; category: string; levels: number; columns: number }
/** Unsaved changes to the rack's own record. Missing = unchanged. */
export interface RackEdit { zone?: string | null; size?: SizeEdit; type?: TypeEdit }

export interface EditDraft {
  poses: ReadonlyMap<string, RackPose>;
  edits: ReadonlyMap<string, RackEdit>;
}

export interface History { past: EditDraft[]; now: EditDraft; future: EditDraft[] }

const MAX_UNDO = 100;

export const startHistory = (now: EditDraft): History => ({ past: [], now, future: [] });
export const pushDraft = (h: History, next: EditDraft): History => (
  next === h.now ? h : { past: [...h.past, h.now].slice(-MAX_UNDO), now: next, future: [] }
);
export const undo = (h: History): History => (
  h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future] } : h
);
export const redo = (h: History): History => (
  h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1) } : h
);

/** Replace the draft at every step of the history (a rack was added or removed: not something undo covers). */
export const mapHistory = (h: History, f: (d: EditDraft) => EditDraft): History => ({
  past: h.past.map(f), now: f(h.now), future: h.future.map(f),
});

export const setPose = (d: EditDraft, id: string, pose: RackPose): EditDraft => ({ ...d, poses: new Map(d.poses).set(id, pose) });

export function movePoses(d: EditDraft, ids: Iterable<string>, dx: number, dz: number): EditDraft {
  const poses = new Map(d.poses);
  for (const id of ids) {
    const p = poses.get(id);
    if (p) poses.set(id, { ...p, center: [p.center[0] + dx, p.center[1] + dz] });
  }
  return { ...d, poses };
}

/** Change a rack's zone / size. An edit equal to what is stored is dropped, so it never counts as a change. */
export function editRack(d: EditDraft, rack: RackData, change: RackEdit): EditDraft {
  const next: RackEdit = { ...d.edits.get(rack.id), ...change };
  if (next.zone !== undefined && (next.zone?.trim() || null) === (rack.zone?.trim() || null)) delete next.zone;
  if (next.type && next.type.id === rack.rackTypeId) delete next.type;
  if (next.size) {
    const s = sizeOf(rack);
    if (s.lengthCm === next.size.lengthCm && s.widthCm === next.size.widthCm && s.heightCm === next.size.heightCm) delete next.size;
  }
  for (const k of Object.keys(next) as (keyof RackEdit)[]) if (next[k] === undefined) delete next[k];
  const edits = new Map(d.edits);
  if (Object.keys(next).length) edits.set(rack.id, next); else edits.delete(rack.id);
  return { ...d, edits };
}

/** The warehouse as it would be after the draft's zone / size changes (a copy; the tree is untouched). */
export function applyEdits(wh: WarehouseData | null, edits: ReadonlyMap<string, RackEdit>): WarehouseData | null {
  if (!wh || !edits.size) return wh;
  return {
    ...wh,
    racks: wh.racks.map((r) => {
      const e = edits.get(r.id);
      if (!e) return r;
      const out: RackData = { ...r };
      if (e.zone !== undefined) out.zone = e.zone ?? undefined;
      const size = e.type ?? e.size;
      if (size) {
        out.effectiveSize = { lengthCm: size.lengthCm, widthCm: size.widthCm, heightCm: size.heightCm };
      }
      if (e.type) {
        out.rackTypeId = e.type.id;
        out.rackType = e.type.category === 'PALLET_ON_FLOOR' ? 'PALLET' : 'STANDARD';
        out.rackTypeMaster = { category: e.type.category, lengthCm: e.type.lengthCm, widthCm: e.type.widthCm, heightCm: e.type.heightCm };
      }
      return out;
    }),
  };
}

/** Body of PATCH /warehouse-master/racks/:id for one rack's edit. */
export function rackPatch(e: RackEdit): Record<string, unknown> {
  return {
    ...(e.zone !== undefined ? { zone: e.zone } : {}),
    // The Rack Type owns the size (API rule RQ7), so the rack's own numbers are cleared with it.
    ...(e.type ? { rackTypeId: e.type.id, lengthCm: null, widthCm: null, heightCm: null } : e.size ? { ...e.size } : {}),
  };
}

/** Move the whole draft by (dx, dz): the first save puts the floor's corner at the plan's zero point. */
export const shiftDraft = (d: EditDraft, dx: number, dz: number): EditDraft => (dx || dz ? movePoses(d, d.poses.keys(), dx, dz) : d);

// ─── What changed ──────────────────────────────────────────────────────────────

const EPS = 1e-4;
export interface Changes { moved: string[]; turned: string[]; resized: string[]; rezoned: string[]; total: number }

export function changesOf(start: ReadonlyMap<string, RackPose>, d: EditDraft, alive: ReadonlySet<string>): Changes {
  const moved: string[] = [], turned: string[] = [], resized: string[] = [], rezoned: string[] = [];
  const any = new Set<string>();
  for (const [id, p] of d.poses) {
    if (!alive.has(id)) continue;
    const s = start.get(id);
    if (!s || Math.abs(s.center[0] - p.center[0]) > EPS || Math.abs(s.center[1] - p.center[1]) > EPS) { moved.push(id); any.add(id); }
    if (s && s.deg !== p.deg) { turned.push(id); any.add(id); }
  }
  for (const [id, e] of d.edits) {
    if (!alive.has(id)) continue;
    if (e.size || e.type) { resized.push(id); any.add(id); }
    if (e.zone !== undefined) { rezoned.push(id); any.add(id); }
  }
  return { moved, turned, resized, rezoned, total: any.size };
}

// ─── What is wrong ─────────────────────────────────────────────────────────────

export interface EditIssues {
  /** These stop a save. */
  outside: string[]; overlap: string[]; keepClear: string[];
  /** These are pointed out before saving, but do not stop it: they need Warehouse Master, not a move. */
  noSlots: string[]; noSize: string[]; noZone: string[];
  /** Racks already on a keep-clear area before this edit and not touched since. */
  keepClearBefore: string[];
  blocking: number;
}

/**
 * `untouched`: racks standing exactly where they were. One of those on an aisle is an
 * old problem on the plan; it is shown, but it must not stop an unrelated change
 * from being saved (the plan checks on the 2D editor only warn as well).
 */
export function editIssues(scene: Pick<Scene3D, 'racks' | 'floor' | 'lanes'>, untouched: (rackId: string) => boolean): EditIssues {
  const { outside, overlap } = arrangeIssues(scene);
  const clear = keepClearHits(scene);
  const keepClear = clear.filter((id) => !untouched(id));
  const pick = (f: (r: RackData) => boolean) => scene.racks.filter((p) => f(p.rack)).map((p) => p.rack.id);
  return {
    outside, overlap, keepClear, keepClearBefore: clear.filter(untouched),
    noSlots: pick((r) => !(r.slots ?? []).length),
    noSize: pick((r) => { const s = sizeOf(r); return !(s.lengthCm && s.widthCm); }),
    noZone: pick((r) => !r.zone?.trim()),
    blocking: new Set([...outside, ...overlap, ...keepClear]).size,
  };
}

// ─── A free spot for a new rack ────────────────────────────────────────────────

const rectOf = (p: Pick<PlacedRack, 'center' | 'length' | 'depth' | 'rotY'>): GeoRect => ({ center: p.center, length: p.length, depth: p.depth, rotY: p.rotY });
const laneRect = (l: LaneRect): GeoRect => ({ center: [l.cx, l.cz], length: l.w, depth: l.d, rotY: l.rotY });

/**
 * First free place on the floor for a rack (top-left first), clear of other racks by
 * `gap` metres and off every keep-clear area. With no room, or no known floor, it
 * goes just below everything else, where the editor shows it as outside / movable.
 */
export function freeSpot(rack: RackData, scene: Pick<Scene3D, 'racks' | 'floor' | 'lanes'>, gap = 1.2): RackPose {
  const { length, depth } = rackSize(rack);
  const others = scene.racks.filter((p) => p.rack.id !== rack.id);
  const taken = others.map(rectOf), lanes = scene.lanes.map(laneRect);
  const poly: Pt[] | null = floorPolygonOf(scene.floor);
  if (poly) {
    const bb = bbox(poly);
    const step = Math.max(0.5, Math.max(bb.length, bb.width) / 120);
    for (const deg of [0, 90]) {
      const w = deg ? depth : length, d = deg ? length : depth;
      for (let z = bb.minZ + d / 2 + 0.5; z + d / 2 <= bb.maxZ + 1e-9; z += step) {
        for (let x = bb.minX + w / 2 + 0.5; x + w / 2 <= bb.maxX + 1e-9; x += step) {
          const r: GeoRect = { center: [x, z], length, depth, rotY: (-deg * Math.PI) / 180 };
          if (taken.some((t) => rectsOverlap(r, t, gap)) || lanes.some((l) => rectsOverlap(r, l)) || !rectInPolygon(r, poly)) continue;
          return { center: [x, z], deg };
        }
      }
    }
  }
  const f = scene.floor;
  return { center: [f.cx - f.w / 2 + length / 2, f.cz + f.d / 2 + gap + depth / 2], deg: 0 };
}

// ─── Positions before the last save (recovery) ─────────────────────────────────

export interface PositionBackup { at: string; racks: { rackId: string; x: number; z: number; deg: number }[] }
const backupKey = (warehouseId: string) => `wms_w3d_positions_${warehouseId}`;

/**
 * Where backup positions are measured from: the corner of the real floor, which a
 * save never moves. Without a known floor size the slab is fitted round the racks
 * and does move, so the plan's own zero point is used instead.
 */
export const originOf = (floor: Scene3D['floor']): [number, number] => {
  const poly = floorPolygonOf(floor);
  if (!poly) return [0, 0];
  const b = bbox(poly);
  return [b.minX, b.minZ];
};

export function writeBackup(warehouseId: string, poses: ReadonlyMap<string, RackPose>, origin: [number, number]) {
  const data: PositionBackup = {
    at: new Date().toISOString(),
    racks: [...poses].map(([rackId, p]) => ({ rackId, x: p.center[0] - origin[0], z: p.center[1] - origin[1], deg: p.deg })),
  };
  try { localStorage.setItem(backupKey(warehouseId), JSON.stringify(data)); } catch { /* storage full or blocked: saving must still work */ }
}

export function readBackup(warehouseId: string): PositionBackup | null {
  try {
    const d = JSON.parse(localStorage.getItem(backupKey(warehouseId)) ?? 'null') as PositionBackup | null;
    return d && typeof d.at === 'string' && Array.isArray(d.racks) && d.racks.length ? d : null;
  } catch { return null; }
}

/** The backup laid over the current draft: racks it does not know keep their place. */
export function restorePoses(d: EditDraft, b: PositionBackup, [ox, oz]: [number, number]): EditDraft {
  const poses = new Map(d.poses);
  for (const r of b.racks) {
    if (poses.has(r.rackId) && Number.isFinite(r.x) && Number.isFinite(r.z)) poses.set(r.rackId, { center: [ox + r.x, oz + r.z], deg: r.deg });
  }
  return { ...d, poses };
}

/**
 * The key a shortcut means, whatever the keyboard language: with a Thai layout the
 * R key types "พ", so a key that is not a Latin letter is read by its place on the board.
 */
export function shortcutKey(e: { key: string; code: string }) {
  const k = e.key.toLowerCase();
  const at = /^Key([A-Z])$/.exec(e.code);
  return at && !/^[a-z]$/.test(k) ? at[1].toLowerCase() : k;
}
