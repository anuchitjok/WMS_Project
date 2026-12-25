// Which slot or rack is under the pointer (pure maths, no three.js).
//
// Replaces raycasting an invisible box per slot: the ray is tested against one box
// per rack first, and only the slots of the racks it really crosses are looked at.
// On a 3,840-slot warehouse that is ~120 box tests instead of 3,840 meshes of 12
// triangles, on every pointer move.

import { type PlacedRack, type Scene3D, slotLocal } from './scene-geometry';

type V3 = readonly [number, number, number];
interface LocalSlot { i: number; min: V3; max: V3 }
interface RackBox { rack: PlacedRack; cos: number; sin: number; min: V3; max: V3; slots: LocalSlot[] }

export interface PickHit {
  /** Along the ray (world metres when the direction is a unit vector). */
  distance: number;
  /** Index in scene.racks. */
  rack: number;
  /** Index in scene.slots, or null when the ray met the rack's frame rather than a slot. */
  slot: number | null;
}

const PAD = 0.06; // uprights and beams stick out this far round the slots

export function buildPickIndex(scene: Pick<Scene3D, 'racks' | 'slots'>): RackBox[] {
  const byRack = new Map<string, LocalSlot[]>();
  const placed = new Map(scene.racks.map((p) => [p.rack.id, p]));
  scene.slots.forEach((s, i) => {
    const p = placed.get(s.rack.id);
    if (!p) return;
    const c = slotLocal(p, s.slot.level, s.slot.column);
    // A little smaller than the cell, so the frame between slots can be clicked too.
    const hx = c.size[0] * 0.48, hy = c.size[1] * 0.47, hz = c.size[2] * 0.48;
    const list = byRack.get(s.rack.id) ?? [];
    list.push({ i, min: [c.lx - hx, c.y - hy, c.lz - hz], max: [c.lx + hx, c.y + hy, c.lz + hz] });
    byRack.set(s.rack.id, list);
  });
  return scene.racks.map((p) => ({
    rack: p, cos: Math.cos(p.rotY), sin: Math.sin(p.rotY),
    min: [-p.length / 2 - PAD, 0, -p.depth / 2 - PAD],
    max: [p.length / 2 + PAD, p.height + 0.05, p.depth / 2 + PAD],
    slots: byRack.get(p.rack.id) ?? [],
  }));
}

/** Distance at which the ray enters the box, 0 when it starts inside, null when it misses. */
export function rayBox(o: V3, d: V3, min: V3, max: V3): number | null {
  let near = 0, far = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) {
      if (o[k] < min[k] || o[k] > max[k]) return null;
      continue;
    }
    const a = (min[k] - o[k]) / d[k], b = (max[k] - o[k]) / d[k];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return near;
}

/**
 * Nearest slot or rack frame along a world-space ray. `skip` leaves racks out
 * entirely (the see-through ones outside the filter), so what is behind them can
 * still be clicked.
 */
export function pickRay(index: RackBox[], origin: V3, dir: V3, skip?: (rackId: string) => boolean): PickHit | null {
  let best: PickHit | null = null;
  index.forEach((r, rack) => {
    if (skip?.(r.rack.rack.id)) return;
    const [cx, cz] = r.rack.center;
    const x = origin[0] - cx, z = origin[2] - cz;
    // World → rack-local (inverse of rackToWorld).
    const o: V3 = [x * r.cos - z * r.sin, origin[1], x * r.sin + z * r.cos];
    const d: V3 = [dir[0] * r.cos - dir[2] * r.sin, dir[1], dir[0] * r.sin + dir[2] * r.cos];
    const enter = rayBox(o, d, r.min, r.max);
    if (enter == null || (best && enter >= best.distance)) return;
    let slot: number | null = null, at = Infinity;
    for (const s of r.slots) {
      const t = rayBox(o, d, s.min, s.max);
      if (t != null && t < at) { at = t; slot = s.i; }
    }
    const hit: PickHit = slot == null ? { distance: enter, rack, slot } : { distance: at, rack, slot };
    if (!best || hit.distance < best.distance) best = hit;
  });
  return best;
}
