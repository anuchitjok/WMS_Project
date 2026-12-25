'use client';

// The WebGL part of the 3D view. Loaded only on the client, and only when the
// 3D tab opens (next/dynamic with ssr: false in warehouse-3d.tsx).
//
// Looks like a selective pallet-rack warehouse: blue slotted uprights with diagonal
// bracing, orange step beams, wire-mesh decks, wooden pallets and kraft cartons
// (count follows real slot fill; an empty slot is an empty shelf). In the Status
// colour mode the strong status colour (deck, front strip, carton tint) is used only
// where stock sits or the slot is blocked; free slots stay pale. Racks and stock
// outside a focus / filter turn see-through. Pallet-on-floor areas are marked in
// yellow. View modes:
//   • open — floor (real warehouse size + dimension lines when measured), aisle and
//            zone markings, operational areas, aisles and doors from the 2D plan
//   • full — open + walls, columns, roof and lamps (scene-env.tsx) and post guards.
//            Walls between the camera and the racks are cut away.
//   • rack — racks and stock only, on a plain grid
//
// Performance:
//   • every repeated part is one InstancedMesh — a fixed number of draw calls
//     whatever the slot count; filters, colour mode and status changes rewrite
//     instance colours / matrices and nothing else;
//   • shapes and textures are shared (scene-parts.ts) and simpler ones are swapped
//     in when zoomed out (useFarDetail);
//   • the shadow map is drawn again only when something that casts a shadow changed,
//     not while the camera moves;
//   • pointer hits are worked out per rack, then per slot (pick.ts) — no mesh is raycast;
//   • the canvas renders on demand.

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { ContactShadows, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { useT } from '@/i18n';
import {
  type Scene3D, type PlacedRack, type PlacedSlot, type ViewMode, type EnvMode, type AreaRect,
  BASE_Y, PALLET_H, COLORS, NO_ZONE, STATE_3D, DECK_STATUS, boundsOf, rackToWorld, frameColumns, bracingPanels,
  cartonGrid, cartonCount, cartonLayout, rackCorners, slotState3D,
} from './scene-geometry';
import { isOccupied, isBlocked, slotUtil } from './occupancy';
import { intersectSpans, spansAt } from './floor-geometry';
import { BoxInstances, footprintBand, outlineSides, type BoxItem } from './scene-instances';
import { Building, Lanes, Reflections } from './scene-env';
import {
  BEAM, CONCRETE_M, PALLET, PALLET_FAR, UNIT_BOX, UPRIGHT,
  cartonTexture, claddingTexture, concreteTexture, hazardTexture, meshTexture, perforationTexture,
} from './scene-parts';
import { buildPickIndex, pickRay } from './pick';
import { EditLayer, type ArrangeProps } from './scene-edit';

export type { ArrangeProps, GizmoMode } from './scene-edit';
export type CameraPreset = 'iso' | 'top' | 'front';

export interface SceneApi {
  zoom: (factor: number) => void;
  rotate: (dAzimuth: number, dPolar: number) => void;
  /** Isometric view of the whole warehouse. */
  reset: () => void;
  preset: (p: CameraPreset) => void;
  /** Whole warehouse floor, keeping the current viewing direction. */
  fit: () => void;
  focus: (x: number, z: number) => void;
  flyTo: (slotId: string) => void;
  focusSelectedSlot: () => void;
  focusSelectedRack: () => void;
  /** Glide to one rack (rack panel "Zoom to rack"). */
  focusRack: (rackId: string) => void;
}
export interface CameraInfo { x: number; z: number; tx: number; tz: number }

type Bounds = ReturnType<typeof boundsOf>;
type Controls = ComponentRef<typeof OrbitControls>;

const MAX_POLAR = Math.PI / 2 - 0.08; // never look from below the floor
const DRAG_PX = 5;                     // moved further than this = a drag, not a click
const DECK_TOP = 0.06;                 // deck surface above the beam's base line
const SIGN_W = 1.1, SIGN_H = 0.42;     // overhead rack sign board

// ─── Rack structure: uprights, braces, beams, signs, floor markings ───────────

/** Point on a rack at (lx, y, lz) in world space. */
const at = (p: PlacedRack, lx: number, y: number, lz: number): [number, number, number] => {
  const [x, z] = rackToWorld(p, lx, lz);
  return [x, y, z];
};

/** Flat floor strip from local (x0,z0) to (x1,z1) — axis-aligned in rack space. */
function strip(p: PlacedRack, ref: number, x0: number, z0: number, x1: number, z1: number, w: number): BoxItem {
  return {
    pos: at(p, (x0 + x1) / 2, 0.006, (z0 + z1) / 2),
    scale: [Math.max(Math.abs(x1 - x0), w), 0.004, Math.max(Math.abs(z1 - z0), w)],
    rotY: p.rotY, ref,
  };
}

/** Sign board centre (rack-local x, y) — over the rack's left end, facing the aisle. */
export function signSpot(p: PlacedRack) {
  const w = Math.min(SIGN_W, p.length);
  return { lx: -p.length / 2 + w / 2, y: Math.max(p.height + 0.6, p.kind === 'floor' ? 2.6 : 0), w };
}

/** Geometry only — depends on the racks, never on filters or colours. */
function useRackStructure(racks: PlacedRack[]) {
  return useMemo(() => {
    const uprights: BoxItem[] = [], braces: BoxItem[] = [], beams: BoxItem[] = [];
    const connectors: BoxItem[] = [], feet: BoxItem[] = [], guards: BoxItem[] = [];
    const floorLines: BoxItem[] = [], aisleLines: BoxItem[] = [], signs: BoxItem[] = [], hangers: BoxItem[] = [];
    racks.forEach((p, ref) => {
      const hz = p.depth / 2, hx = p.length / 2;

      // Overhead sign with two hanger rods.
      const sg = signSpot(p);
      signs.push({ pos: at(p, sg.lx, sg.y, 0), scale: [sg.w, SIGN_H, 0.04], rotY: p.rotY, ref });
      for (const dx of [-sg.w * 0.4, sg.w * 0.4]) {
        hangers.push({ pos: at(p, sg.lx + dx, sg.y + SIGN_H / 2 + 0.5, 0), scale: [0.015, 1, 0.015], rotY: p.rotY, ref });
      }

      if (p.kind === 'floor') {
        // Yellow outline round the area, thinner lines between pallet positions (part of the rack).
        floorLines.push(strip(p, ref, -hx, -hz, hx, -hz, 0.1), strip(p, ref, -hx, hz, hx, hz, 0.1),
          strip(p, ref, -hx, -hz, -hx, hz, 0.1), strip(p, ref, hx, -hz, hx, hz, 0.1));
        for (let c = 1; c < p.columns; c++) { const lx = c * p.slotW - hx; floorLines.push(strip(p, ref, lx, -hz, lx, hz, 0.04)); }
        for (let r = 1; r < p.levels; r++) { const lz = r * p.rowD - hz; floorLines.push(strip(p, ref, -hx, lz, hx, lz, 0.04)); }
        return;
      }

      const top = p.height + 0.05;
      const frames = frameColumns(p.columns, p.slotW);

      // Upright frames: two posts, zig-zag diagonal bracing, horizontals top and bottom.
      for (const c of frames) {
        const lx = c * p.slotW - hx;
        for (const lz of [-hz, hz]) {
          // The slotted face looks out to the aisle on both sides.
          const face = p.rotY + (lz < 0 ? Math.PI : 0), out = lz < 0 ? -1 : 1;
          uprights.push({ pos: at(p, lx, top / 2, lz), scale: [0.09, top, 0.075], rotY: face, ref });
          feet.push({ pos: at(p, lx, 0.008, lz), scale: [0.17, 0.016, 0.15], rotY: p.rotY, ref });
          guards.push({ pos: at(p, lx, 0.2, lz + out * 0.075), scale: [0.16, 0.4, 0.05], rotY: p.rotY, ref });
        }
        bracingPanels(top).forEach(([y0, y1], i) => {
          const dy = y1 - y0;
          const len = Math.hypot(p.depth, dy);
          const tilt = Math.atan2(dy, p.depth);
          braces.push({ pos: at(p, lx, (y0 + y1) / 2, 0), scale: [0.035, 0.035, len], rotY: p.rotY, rotX: i % 2 ? tilt : -tilt, ref });
        });
        for (const y of [0.1, top - 0.05]) braces.push({ pos: at(p, lx, y, 0), scale: [0.035, 0.035, p.depth], rotY: p.rotY, ref });
      }

      // Load beams (front and back), one per bay and level.
      for (let b = 0; b < frames.length - 1; b++) {
        const x0 = frames[b] * p.slotW - hx, x1 = frames[b + 1] * p.slotW - hx;
        const span = x1 - x0, mid = (x0 + x1) / 2;
        for (let l = 0; l < p.levels; l++) {
          const y = BASE_Y + l * p.levelH;
          for (const lz of [-hz, hz]) {
            beams.push({ pos: at(p, mid, y, lz), scale: [span - 0.09, 0.11, 0.055], rotY: p.rotY + (lz < 0 ? 0 : Math.PI), ref });
            for (const x of [x0 + 0.05, x1 - 0.05]) connectors.push({ pos: at(p, x, y, lz + (lz < 0 ? -0.034 : 0.034)), scale: [0.05, 0.2, 0.012], rotY: p.rotY, ref });
          }
        }
      }

      // Yellow aisle lines along both long sides (floor marking, hidden in Rack Only).
      const off = hz + 0.35;
      aisleLines.push(strip(p, ref, -hx - 0.3, -off, hx + 0.3, -off, 0.08), strip(p, ref, -hx - 0.3, off, hx + 0.3, off, 0.08));
    });
    return { uprights, braces, beams, connectors, feet, guards, floorLines, aisleLines, signs, hangers };
  }, [racks]);
}

/** Per instance: its rack is outside the focus / filter → draw see-through. null = nothing ghosted. */
function rackGhost(items: BoxItem[], racks: PlacedRack[], active: Set<string> | null) {
  return active ? items.map((it) => !active.has(racks[it.ref ?? 0]?.rack.id)) : null;
}

// ─── Slot contents: status deck, pallet, cartons (count = fill), tape, hit box ─

/** Small stable brightness variation per carton (0.9 … 1.06). */
const shadeOf = (i: number, j: number) => 0.9 + (((i * 73 + j * 151) % 17) / 16) * 0.16;

/** Geometry only — depends on the scene, never on filters or colours. */
function useSlotGeometry(scene: Scene3D, rackById: Map<string, PlacedRack>) {
  return useMemo(() => {
    const decks: BoxItem[] = [], pallets: BoxItem[] = [], cartons: BoxItem[] = [];
    const marks: BoxItem[] = [], strips: BoxItem[] = [];
    scene.slots.forEach((s, i) => {
      const p = rackById.get(s.rack.id)!;
      const [w, h, d] = s.size;
      const surface = s.kind === 'floor' ? 0 : s.baseY + DECK_TOP;
      const place = (lx: number, y: number, lz: number): [number, number, number] => {
        const c = Math.cos(p.rotY), sn = Math.sin(p.rotY);
        return [s.pos[0] + lx * c + lz * sn, y, s.pos[2] - lx * sn + lz * c];
      };

      // Status deck: a shelf board per slot (racks) or a floor plate (pallet on floor).
      if (s.kind === 'floor') decks.push({ pos: [s.pos[0], 0.008, s.pos[2]], scale: [w * 0.9, 0.01, d * 0.9], rotY: p.rotY, ref: i });
      else decks.push({ pos: [s.pos[0], surface - 0.02, s.pos[2]], scale: [w - 0.05, 0.035, d + 0.02], rotY: p.rotY, ref: i });

      // Status strip on both faces of the deck, only where stock sits or the slot is blocked.
      if (s.kind !== 'floor' && (isOccupied(s.slot) || isBlocked(s.slot))) {
        for (const lz of [-(d / 2 + 0.035), d / 2 + 0.035]) strips.push({ pos: place(0, surface - 0.09, lz), scale: [w - 0.1, 0.16, 0.03], rotY: p.rotY, ref: i });
      }

      if (!isOccupied(s.slot)) {
        // A blocked empty slot gets a red plate on top so it is never missed in any colour mode.
        if (isBlocked(s.slot)) marks.push({ pos: [s.pos[0], surface + 0.012, s.pos[2]], scale: [w * 0.8, 0.02, d * 0.8], rotY: p.rotY, ref: i });
        return;
      }

      const pw = Math.min(w * 0.86, 1.2), pd = Math.min(d * 0.86, 1.0);
      pallets.push({ pos: [s.pos[0], surface + PALLET_H / 2, s.pos[2]], scale: [pw, PALLET_H, pd], rotY: p.rotY, ref: i });

      // Cartons, as many as the slot's fill — up to what fits.
      const room = s.kind === 'floor' ? h - PALLET_H : h - DECK_TOP - PALLET_H - 0.08;
      const layers = s.kind === 'floor' ? 4 : 3;
      const grid = cartonGrid(pw, pd, Math.max(room, 0.15), layers);
      const boxes = cartonLayout(cartonCount(s.slot, grid.cap), pw, pd, Math.max(room, 0.15), layers);
      const y0 = surface + PALLET_H;
      boxes.forEach((b, j) => {
        cartons.push({ pos: place(b.x, y0 + b.y, b.z), scale: [b.sx, b.sy, b.sz], rotY: p.rotY, ref: i, shade: shadeOf(i, j) });
      });
    });
    return { decks, pallets, cartons, marks, strips };
  }, [scene, rackById]);
}

/** Solid yellow floor line round each zone (0.1 m wide). */
function zoneLines(zones: Scene3D['zones']): BoxItem[] {
  const out: BoxItem[] = [], w = 0.1;
  for (const z of zones) {
    const cx = (z.minX + z.maxX) / 2, cz = (z.minZ + z.maxZ) / 2, lx = z.maxX - z.minX, lz = z.maxZ - z.minZ;
    out.push(
      { pos: [cx, 0.012, z.minZ], scale: [lx + w, 0.006, w], rotY: 0 }, { pos: [cx, 0.012, z.maxZ], scale: [lx + w, 0.006, w], rotY: 0 },
      { pos: [z.minX, 0.012, cz], scale: [w, 0.006, lz], rotY: 0 }, { pos: [z.maxX, 0.012, cz], scale: [w, 0.006, lz], rotY: 0 },
    );
  }
  return out;
}

/**
 * Main cross aisles, worked out from the layout (no stored aisle data): where the
 * floor between the rack block and the next operational area (or the wall) in
 * front of / behind it is wide enough, paint two solid yellow edges, a dashed
 * white centre line and a pedestrian crossing in the middle of the floor.
 */
function mainAisles(scene: Scene3D): { yellow: BoxItem[]; white: BoxItem[] } {
  const yellow: BoxItem[] = [], white: BoxItem[] = [];
  const f = scene.floor, b = scene.bounds;
  // The plan has its own aisles: draw those (Lanes) and guess nothing.
  if (!scene.racks.length || scene.lanes.some((l) => l.kind !== 'door')) return { yellow, white };
  const fz0 = f.cz - f.d / 2, fz1 = f.cz + f.d / 2;
  const ZONE_PAD = 1.2, HALF = 1.3, MIN_FREE = 2 * HALF + 1;
  const front = Math.min(fz1, ...scene.areas.filter((a) => a.minZ >= b.maxZ).map((a) => a.minZ));
  const back = Math.max(fz0, ...scene.areas.filter((a) => a.maxZ <= b.minZ).map((a) => a.maxZ));
  const lanes: number[] = [];
  if (front - (b.maxZ + ZONE_PAD) >= MIN_FREE) lanes.push((b.maxZ + ZONE_PAD + front) / 2);
  if ((b.minZ - ZONE_PAD) - back >= MIN_FREE) lanes.push((b.minZ - ZONE_PAD + back) / 2);
  for (const z of lanes) {
    // Shaped floor: only paint where the whole lane width is on the floor.
    const spans = f.outline
      ? intersectSpans(intersectSpans(spansAt(f.outline, z - HALF), spansAt(f.outline, z)), spansAt(f.outline, z + HALF))
      : [[f.cx - f.w / 2, f.cx + f.w / 2] as [number, number]];
    for (const [s0, s1] of spans) {
      const x0 = s0 + 1, x1 = s1 - 1;
      if (x1 - x0 < 4) continue;
      for (const e of [z - HALF, z + HALF]) yellow.push({ pos: [(x0 + x1) / 2, 0.012, e], scale: [x1 - x0, 0.006, 0.1], rotY: 0 });
      for (let x = x0 + 1; x + 1.2 < x1 - 1; x += 2.4) white.push({ pos: [x + 0.6, 0.012, z], scale: [1.2, 0.006, 0.12], rotY: 0 });
      const mid = f.cx > x0 + 2 && f.cx < x1 - 2 ? f.cx : (x0 + x1) / 2;
      for (let i = -3; i <= 3; i++) white.push({ pos: [mid + i * 0.6, 0.014, z], scale: [0.35, 0.006, 2.2], rotY: 0 });
    }
  }
  return { yellow, white };
}


/**
 * Soft shade under the racks. ContactShadows makes new render targets (and never frees
 * the old ones) whenever its `scale` array is a new one, and draws the whole scene again
 * on every render: so the array is kept and this renders only when the scene changes.
 */
const FloorShadow = memo(function FloorShadow({ scene }: { scene: Scene3D }) {
  const { cx, cz, w, d } = scene.floor;
  const scale = useMemo((): [number, number] => [w, d], [w, d]);
  return (
    <ContactShadows position={[cx, 0.003, cz]} scale={scale} opacity={0.3} blur={2.2} far={5} resolution={1024} frames={1} color="#1f2937" />
  );
});

/** Zone name painted on the floor, inside the front edge of the zone outline. */
function ZoneFloorText({ zones, names }: { zones: Scene3D['zones']; names: Record<string, string> }) {
  const items = useMemo(() => zones.map((z) => {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 256;
    // Kept in ordinary memory: a canvas on the GPU comes back blank after a graphics reset, and the floor turns black.
    const g = c.getContext('2d', { willReadFrequently: true });
    if (g) {
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(55,66,61,.55)';
      g.font = '700 120px ui-sans-serif, system-ui, sans-serif';
      g.fillText((names[z.zone] ?? z.zone).toUpperCase(), 512, 132, 1000);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace;
    const w = Math.max(1, Math.min(3.4, z.maxX - z.minX - 0.4));
    return { key: z.zone, tex, w, pos: [(z.minX + z.maxX) / 2, 0.016, z.maxZ - 0.6] as [number, number, number] };
  }), [zones, names]);
  useEffect(() => () => items.forEach((i) => i.tex.dispose()), [items]);
  return (
    <>
      {items.map((i) => (
        <mesh key={i.key} position={i.pos} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[i.w, i.w / 4]} />
          <meshBasicMaterial map={i.tex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

/**
 * Flat floor in the shape of the outline. Built in X / -Z (the mesh is turned flat
 * with -90 deg about X), with UVs over the outer box so the concrete texture matches
 * the rectangle floor.
 */
function shapeGeometry(f: Scene3D['floor']): THREE.ShapeGeometry | null {
  if (!f.outline) return null;
  const shape = new THREE.Shape(f.outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(shape);
  const x0 = f.cx - f.w / 2, z0 = f.cz - f.d / 2;
  const pos = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - x0) / f.w, (-pos.getY(i) - z0) / f.d);
  uv.needsUpdate = true;
  return g;
}

/** Dark band round the floor edge (the warehouse boundary). */
function edgeBand(f: Scene3D['floor']): BoxItem[] {
  if (f.outline) {
    const b = 0.3;
    // each band sits just inside its side; ends overlap at corners so there are no gaps
    return outlineSides(f.outline).map((sd) => ({
      pos: [sd.mid[0] - sd.nx * b / 2, 0.004, sd.mid[1] - sd.nz * b / 2],
      scale: [sd.len + b, 0.006, b],
      rotY: -Math.atan2(sd.uz, sd.ux),
    }));
  }
  const x0 = f.cx - f.w / 2, x1 = f.cx + f.w / 2, z0 = f.cz - f.d / 2, z1 = f.cz + f.d / 2, b = 0.3;
  return [
    { pos: [f.cx, 0.004, z0 + b / 2], scale: [f.w, 0.006, b], rotY: 0 }, { pos: [f.cx, 0.004, z1 - b / 2], scale: [f.w, 0.006, b], rotY: 0 },
    { pos: [x0 + b / 2, 0.004, f.cz], scale: [b, 0.006, f.d], rotY: 0 }, { pos: [x1 - b / 2, 0.004, f.cz], scale: [b, 0.006, f.d], rotY: 0 },
  ];
}

const DIM_GAP = 1.4; // dimension lines sit this far outside the floor edge (m)

/** Real-size dimension lines along the front and left floor edges (only when the warehouse is measured). */
function Dimensions({ floor }: { floor: Scene3D['floor'] }) {
  if (!floor.real) return null;
  if (floor.outline) {
    // Shaped floor: a dimension line outside every side long enough to label.
    const y = 0.02, t = 0.5, g = DIM_GAP * 0.6;
    const segs: [number, number, number][][] = [];
    for (const sd of outlineSides(floor.outline)) {
      if (sd.len < MIN_DIM_SIDE) continue;
      const p0: [number, number, number] = [sd.a[0] + sd.nx * g, y, sd.a[1] + sd.nz * g];
      const p1: [number, number, number] = [sd.b[0] + sd.nx * g, y, sd.b[1] + sd.nz * g];
      segs.push([p0, p1],
        [[p0[0] - sd.nx * t, y, p0[2] - sd.nz * t], [p0[0] + sd.nx * t, y, p0[2] + sd.nz * t]],
        [[p1[0] - sd.nx * t, y, p1[2] - sd.nz * t], [p1[0] + sd.nx * t, y, p1[2] + sd.nz * t]]);
    }
    return <>{segs.map((p, i) => <Line key={i} points={p} color="#64748b" lineWidth={1.2} />)}</>;
  }
  const x0 = floor.cx - floor.w / 2, x1 = floor.cx + floor.w / 2, z0 = floor.cz - floor.d / 2, z1 = floor.cz + floor.d / 2;
  const y = 0.02, zf = z1 + DIM_GAP, xl = x0 - DIM_GAP, t = 0.5;
  const segs: [number, number, number][][] = [
    [[x0, y, zf], [x1, y, zf]], [[x0, y, zf - t], [x0, y, zf + t]], [[x1, y, zf - t], [x1, y, zf + t]],
    [[xl, y, z0], [xl, y, z1]], [[xl - t, y, z0], [xl + t, y, z0]], [[xl - t, y, z1], [xl + t, y, z1]],
  ];
  return <>{segs.map((p, i) => <Line key={i} points={p} color="#64748b" lineWidth={1.2} />)}</>;
}

const MIN_DIM_SIDE = 1; // shaped floors: sides shorter than this (m) get no dimension

export interface DimSpot { key: string; pos: [number, number, number]; value: number }

/** Where the dimension labels sit (world space) and the length they show (m). */
export function dimensionSpots(floor: Scene3D['floor']): DimSpot[] | null {
  if (!floor.real) return null;
  if (floor.outline) {
    const g = DIM_GAP * 0.6 + 0.9; // just outside the dimension line
    return outlineSides(floor.outline)
      .map((sd, i) => ({ key: `dim:${i}`, pos: [sd.mid[0] + sd.nx * g, 0.03, sd.mid[1] + sd.nz * g] as [number, number, number], value: sd.len }))
      .filter((d) => d.value >= MIN_DIM_SIDE);
  }
  return [
    { key: 'dim:w', pos: [floor.cx, 0.03, floor.cz + floor.d / 2 + DIM_GAP], value: floor.real.w },
    { key: 'dim:d', pos: [floor.cx - floor.w / 2 - DIM_GAP, 0.03, floor.cz], value: floor.real.d },
  ];
}

// ─── Environment: operational areas, building structure (no walls) ────────────

const AREA_TINT: Record<AreaRect['type'], string> = {
  RECEIVING_AREA: '#dbeafe', SHIPPING_AREA: '#dcfce7', STAGING_AREA: '#fef3c7', QC_AREA: '#f3e8ff',
  WORK_AREA: '#e0f2fe', STORAGE_AREA: '#f1f5f9', CUSTOM_AREA: '#f1f5f9',
};

function Areas({ areas }: { areas: AreaRect[] }) {
  return (
    <>
      {areas.map((a) => {
        const hw = a.w / 2, hd = a.d / 2;
        const edge = 0.12;
        return (
          <group key={a.id} position={[a.cx, 0, a.cz]} rotation={[0, a.rotY, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} receiveShadow>
              <planeGeometry args={[a.w, a.d]} />
              <meshStandardMaterial color={AREA_TINT[a.type]} roughness={0.95} />
            </mesh>
            {[[0, -hd, a.w, edge], [0, hd, a.w, edge], [-hw, 0, edge, a.d], [hw, 0, edge, a.d]].map(([x, z, sx, sz], i) => (
              <mesh key={i} position={[x, 0.008, z]} receiveShadow>
                <boxGeometry args={[sx, 0.006, sz]} />
                <meshStandardMaterial color={COLORS.line} roughness={0.7} />
              </mesh>
            ))}
          </group>
        );
      })}
    </>
  );
}

// ─── Camera rig ────────────────────────────────────────────────────────────────

const FOV = 42;
const FIT = 0.9; // fraction of the screen the framed box may use

/**
 * Camera position that looks along `dir` at the centre of `b` from the closest
 * distance at which every corner of the box (floor to rack tops) is on screen,
 * clear of the overlays in `inset`.
 */
function viewFor(b: Bounds, dir: THREE.Vector3, aspect = 1.6, inset: Inset = NO_INSET) {
  const target = new THREE.Vector3((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
  const d = dir.clone().normalize();
  const cam = new THREE.PerspectiveCamera(FOV, aspect, 0.1, 5000);
  const corners: THREE.Vector3[] = [];
  for (const x of [b.minX, b.maxX]) for (const y of [0, b.maxY]) for (const z of [b.minZ, b.maxZ]) corners.push(new THREE.Vector3(x, y, z));
  const v = new THREE.Vector3();
  const place = (dist: number) => {
    const off = slideOf(cam, target, d, dist, inset);
    cam.position.add(off);
    cam.updateMatrixWorld();
    return off;
  };
  const fits = (dist: number) => {
    place(dist);
    return corners.every((c) => {
      v.copy(c).project(cam);
      return v.z < 1 && v.x >= -FIT && v.x <= FIT - inset.right && v.y >= -FIT + inset.bottom && v.y <= FIT - inset.top;
    });
  };
  let lo = 2, hi = 20;
  while (!fits(hi) && hi < 4000) hi *= 2;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
  return slid(target, d, hi, place(hi));
}

/** Parts of the stage covered by floating UI, in clip-space units (2 = the whole side). */
interface Inset { top: number; right: number; bottom: number }
const NO_INSET: Inset = { top: 0, right: 0, bottom: 0 };

/**
 * How far to move camera and look-at point together, so that the look-at point lands
 * in the middle of the part of the stage no overlay covers. Leaves `cam` looking at `target`.
 */
function slideOf(cam: THREE.PerspectiveCamera, target: THREE.Vector3, d: THREE.Vector3, dist: number, inset: Inset) {
  cam.position.copy(target).addScaledVector(d, dist);
  cam.up.set(0, 1, 0);
  if (Math.abs(d.y) > 0.999) cam.up.set(0, 0, -1); // straight down
  cam.lookAt(target);
  cam.updateMatrixWorld();
  const h = dist * Math.tan(THREE.MathUtils.degToRad(FOV / 2)); // half the view height at the target
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
  return right.multiplyScalar((inset.right / 2) * h * cam.aspect).addScaledVector(up, ((inset.top - inset.bottom) / 2) * h);
}

/** Camera and look-at point after a slide. A look-at point under the floor comes up along the line of sight (same picture). */
function slid(target: THREE.Vector3, d: THREE.Vector3, dist: number, off: THREE.Vector3) {
  const pos = target.clone().addScaledVector(d, dist).add(off);
  const t = target.clone().add(off);
  if (t.y < 0 && d.y > 0.1) t.addScaledVector(d, Math.min(-t.y / d.y, dist * 0.7));
  return { target: t, pos };
}

/** A focus frames the racks plus this much floor round them (m), so the zone and the faded neighbours stay in view. */
const FOCUS_PAD = 3;
const padded = (b: Bounds, m = FOCUS_PAD): Bounds => ({ ...b, minX: b.minX - m, maxX: b.maxX + m, minZ: b.minZ - m, maxZ: b.maxZ + m });

/** Same horizontal heading as `dir`, looking down at about 50° (focused racks stay clear of those in front). */
function focusDir(dir: THREE.Vector3) {
  const d = dir.clone();
  d.y = 0;
  if (d.lengthSq() < 1e-6) d.set(-0.5, 0, 1);
  return d.normalize().setY(1.2);
}

const PRESET_DIR: Record<CameraPreset, THREE.Vector3> = {
  iso: new THREE.Vector3(-0.5, 0.74, 1),
  top: new THREE.Vector3(0, 1, 0.001),
  front: new THREE.Vector3(0, 0.32, 1),
};

/** Keep the look-at point over the floor (plus a small margin) and between floor and rack tops. */
function clampTarget(v: THREE.Vector3, floor: Scene3D['floor'], maxY: number) {
  const m = 8; // room for a rack at the edge to sit beside the floating panel
  v.x = THREE.MathUtils.clamp(v.x, floor.cx - floor.w / 2 - m, floor.cx + floor.w / 2 + m);
  v.z = THREE.MathUtils.clamp(v.z, floor.cz - floor.d / 2 - m, floor.cz + floor.d / 2 + m);
  v.y = THREE.MathUtils.clamp(v.y, 0, Math.max(1, maxY));
  return v;
}

const CLEAR = 0.4; // m kept between the camera and a rack
/** Move a camera that got inside a rack back out, away from what it looks at. */
function outOfRacks(pos: THREE.Vector3, target: THREE.Vector3, racks: PlacedRack[]) {
  const inside = () => racks.some((p) => {
    if (pos.y > p.height + CLEAR) return false;
    const dx = pos.x - p.center[0], dz = pos.z - p.center[1], c = Math.cos(p.rotY), s = Math.sin(p.rotY);
    return Math.abs(dx * c - dz * s) < p.length / 2 + CLEAR && Math.abs(dx * s + dz * c) < p.depth / 2 + CLEAR;
  });
  const away = pos.clone().sub(target).setLength(0.25);
  let moved = false;
  for (let i = 0; i < 200 && inside(); i++) { pos.add(away); moved = true; }
  return moved;
}

function CameraRig({ apiRef, homeBounds, fitBounds, fitKey, focused, topInset, panelInset, floor, maxY, slotPos, selectedSlotId, rackOfSlot, rackOf, racks, onCamera, onUserCamera }: {
  apiRef: RefObject<SceneApi | null>;
  homeBounds: Bounds; fitBounds: Bounds; fitKey: string;
  /** A subset of racks is in focus (filter / rack or zone label). */
  focused: boolean;
  /** Pixels at the top of the stage covered by floating overlays. */
  topInset: number;
  /** Pixels covered by the floating panel. Only the next camera move uses it: opening or closing the panel moves nothing. */
  panelInset?: { right: number; bottom: number };
  racks: PlacedRack[];
  floor: Scene3D['floor']; maxY: number;
  slotPos: (slotId: string) => [number, number, number] | null;
  selectedSlotId: string | null;
  rackOfSlot: (slotId: string) => PlacedRack | null;
  rackOf: (rackId: string) => PlacedRack | null;
  onCamera?: (c: CameraInfo) => void;
  onUserCamera?: () => void;
}) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useThree((s) => s.controls) as Controls | null;
  const size = useThree((s) => s.size);
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const placed = useRef(false);
  const lastReport = useRef(0);
  const sel = useRef(selectedSlotId);
  sel.current = selectedSlotId;
  const aspect = () => (size.height > 0 ? size.width / size.height : 1.6);
  const cover = useRef({ top: topInset, right: 0, bottom: 0 });
  cover.current = { top: topInset, right: panelInset?.right ?? 0, bottom: panelInset?.bottom ?? 0 };
  const inset = (): Inset => {
    if (!(size.height > 0)) return NO_INSET;
    const c = cover.current;
    return { top: Math.min(0.6, (c.top / size.height) * 2), right: Math.min(1, (c.right / size.width) * 2), bottom: Math.min(1, (c.bottom / size.height) * 2) };
  };
  const frame = (b: Bounds, dir: THREE.Vector3) => viewFor(b, dir, aspect(), inset());

  const report = () => {
    if (!onCamera || !controls) return;
    const now = performance.now();
    if (now - lastReport.current < 80) return;
    lastReport.current = now;
    onCamera({ x: camera.position.x, z: camera.position.z, tx: controls.target.x, tz: controls.target.z });
  };

  useEffect(() => {
    if (!controls) return;
    const v = frame(fitBounds, PRESET_DIR.iso);
    if (!placed.current) {
      camera.position.copy(v.pos); controls.target.copy(v.target); controls.update();
      placed.current = true;
      report();
    } else {
      // Keep the current heading when a filter re-frames the view; a focus also looks down ~50°.
      const raw = camera.position.clone().sub(controls.target);
      const dir = raw.lengthSq() > 0 ? raw : PRESET_DIR.iso;
      goal.current = focused ? frame(padded(fitBounds), focusDir(dir)) : frame(fitBounds, dir);
    }
    invalidate();
  }, [fitKey, controls, topInset]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!controls) return;
    const start = () => { goal.current = null; onUserCamera?.(); };
    // Panning can't leave the warehouse: pull the target (and camera with it) back inside.
    const change = () => {
      const t = controls.target;
      const c = clampTarget(t.clone(), floor, maxY);
      if (!c.equals(t)) { const d = c.sub(t); t.add(d); camera.position.add(d); }
      if (!goal.current && outOfRacks(camera.position, t, racks)) invalidate();
      report();
    };
    controls.addEventListener('start', start);
    controls.addEventListener('change', change);
    return () => { controls.removeEventListener('start', start); controls.removeEventListener('change', change); };
  });

  useFrame((_, dt) => {
    const g = goal.current;
    if (!g || !controls) return;
    const a = 1 - Math.pow(0.0008, Math.min(dt, 0.05));
    // Glide round the look-at point, not in a straight line: the view never dips into
    // the racks on the way, and a top view arrives square to the floor.
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const to = new THREE.Spherical().setFromVector3(g.pos.clone().sub(g.target));
    const turn = Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta)); // the short way round
    from.radius += (to.radius - from.radius) * a;
    from.phi += (to.phi - from.phi) * a;
    from.theta += turn * a;
    controls.target.lerp(g.target, a);
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(from.makeSafe()));
    const there = Math.abs(to.radius - from.radius) < 0.02 && Math.abs(turn) < 0.002 && Math.abs(to.phi - from.phi) < 0.002
      && controls.target.distanceTo(g.target) < 0.02;
    if (there) { camera.position.copy(g.pos); controls.target.copy(g.target); goal.current = null; }
    controls.update();
    if (there) report();
    else invalidate();
  });

  useEffect(() => {
    const current = () => ({
      pos: (goal.current?.pos ?? camera.position).clone(),
      target: (goal.current?.target ?? controls?.target ?? new THREE.Vector3()).clone(),
    });
    const go = (pos: THREE.Vector3, target: THREE.Vector3) => {
      const t = clampTarget(target.clone(), floor, maxY);
      goal.current = { pos: pos.clone().add(t.clone().sub(target)), target: t };
      invalidate();
    };
    const focusPlaced = (r: PlacedRack | null) => {
      if (!r) return;
      const { pos, target } = current();
      const dir = pos.clone().sub(target);
      const v = frame(padded(boundsOf([r])), focusDir(dir.lengthSq() > 0 ? dir : PRESET_DIR.iso));
      go(v.pos, v.target);
    };
    const flyTo = (slotId: string) => {
      const p = slotPos(slotId);
      if (!p) return;
      const { pos, target } = current();
      // Keep the current heading, but come in close and from ~35–55° above.
      const sph = new THREE.Spherical().setFromVector3(pos.clone().sub(target));
      sph.radius = 10;
      sph.phi = THREE.MathUtils.clamp(sph.phi, 0.6, 1.0);
      const t = new THREE.Vector3(p[0], p[1], p[2]);
      const d = new THREE.Vector3().setFromSpherical(sph).normalize();
      const v = slid(t, d, sph.radius, slideOf(new THREE.PerspectiveCamera(FOV, aspect()), t, d, sph.radius, inset()));
      go(v.pos, v.target);
    };
    apiRef.current = {
      zoom: (f) => {
        if (!controls) return;
        const { pos, target } = current();
        const dir = pos.clone().sub(target);
        const was = dir.length();
        const len = THREE.MathUtils.clamp(was * f, controls.minDistance, controls.maxDistance);
        // Zoom on the middle of the free part of the stage, not on a point under the panel.
        const off = slideOf(new THREE.PerspectiveCamera(FOV, aspect()), target, dir.clone().normalize(), was, inset());
        const t = target.clone().addScaledVector(off, len / was - 1);
        go(t.clone().add(dir.setLength(len)), t);
      },
      rotate: (dAz, dPol) => {
        const { pos, target } = current();
        const sph = new THREE.Spherical().setFromVector3(pos.clone().sub(target));
        sph.theta += dAz;
        sph.phi = THREE.MathUtils.clamp(sph.phi + dPol, 0.05, MAX_POLAR);
        go(target.clone().add(new THREE.Vector3().setFromSpherical(sph)), target);
      },
      reset: () => { const v = frame(homeBounds, PRESET_DIR.iso); go(v.pos, v.target); },
      preset: (p) => { const v = frame(homeBounds, PRESET_DIR[p]); go(v.pos, v.target); },
      fit: () => {
        const { pos, target } = current();
        const dir = pos.clone().sub(target);
        const f = floor;
        const v = frame({ minX: f.cx - f.w / 2, maxX: f.cx + f.w / 2, minZ: f.cz - f.d / 2, maxZ: f.cz + f.d / 2, maxY: 0 }, dir.lengthSq() > 0 ? dir : PRESET_DIR.iso);
        go(v.pos, v.target);
      },
      focus: (x, z) => {
        const { pos, target } = current();
        const shift = new THREE.Vector3(x - target.x, 0, z - target.z);
        go(pos.add(shift), target.add(shift));
      },
      flyTo,
      focusSelectedSlot: () => { if (sel.current) flyTo(sel.current); },
      focusSelectedRack: () => focusPlaced(sel.current ? rackOfSlot(sel.current) : null),
      focusRack: (rackId: string) => focusPlaced(rackOf(rackId)),
    };
    return () => { apiRef.current = null; };
  }, [apiRef, camera, controls, homeBounds, invalidate, size, slotPos, floor, maxY, rackOfSlot, rackOf]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

// ─── Selection highlight + DOM label projector ───────────────────────────────

const OUTLINE_GEOM = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));

function Outline({ s, color }: { s: PlacedSlot; color: string }) {
  return (
    <group position={s.pos} rotation={[0, s.rotY, 0]} scale={[s.size[0] * 0.94, s.size[1] * 0.9, s.size[2] * 0.94]}>
      <lineSegments geometry={OUTLINE_GEOM}>
        <lineBasicMaterial color={color} />
      </lineSegments>
    </group>
  );
}

/**
 * Rack in focus (PR8 Phase 2): the same cyan-blue as the selected slot, as an edge
 * round the whole rack plus a soft footprint on the floor. Cyan, not the status
 * blue, so it stays readable over "In use" slots (decided with the user).
 */
function RackHighlight({ p }: { p: PlacedRack }) {
  const pad = 0.12;
  // Wider than the red "data looks wrong" band (FLAG_MARGIN), so both show on a flagged rack.
  const band = useMemo(() => footprintBand(p, FOCUS_MARGIN, FOCUS_W), [p]);
  return (
    <>
      <group position={[p.center[0], 0, p.center[1]]} rotation={[0, p.rotY, 0]}>
        <lineSegments geometry={OUTLINE_GEOM} position={[0, p.height / 2 + 0.02, 0]} scale={[p.length + pad * 2, p.height + 0.08, p.depth + pad * 2]} renderOrder={3}>
          <lineBasicMaterial color="#06b6d4" />
        </lineSegments>
      </group>
      <BoxInstances items={band} color="#22d3ee" roughness={0.6} />
    </>
  );
}
const FOCUS_MARGIN = 0.5; // m around the rack footprint
const FOCUS_W = 0.18;     // band width on the floor

/** Selected slot: translucent cyan volume with a bright edge (the 3D accent colour). */
/**
 * PR8 Phase 5: estimated pick route painted on the floor — a cyan line through the
 * aisles, small arrows every few metres showing the walking direction, and a ring
 * where it starts (and ends). Drawn over the floor markings, under the racks.
 */
const ROUTE_Y = 0.06;
const ROUTE_ARROW_EVERY = 4; // m
const ARROW_GEOM = (() => {
  const g = new THREE.BufferGeometry();
  // Flat chevron pointing along +X, lying on the floor.
  g.setAttribute('position', new THREE.Float32BufferAttribute([0.35, 0, 0, -0.25, 0, -0.3, -0.25, 0, 0.3], 3));
  g.setIndex([0, 1, 2]);
  g.computeVertexNormals();
  return g;
})();
function RouteLine({ path, start }: { path: [number, number][]; start: [number, number] }) {
  const points = useMemo(() => path.map(([x, z]) => new THREE.Vector3(x, ROUTE_Y, z)), [path]);
  const arrows = useMemo(() => {
    const out: { pos: [number, number, number]; rotY: number }[] = [];
    let carry = ROUTE_ARROW_EVERY / 2;
    for (let i = 0; i + 1 < path.length; i++) {
      const [ax, az] = path[i], [bx, bz] = path[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-6) continue;
      const rotY = -Math.atan2(bz - az, bx - ax);
      for (let d = carry; d < len; d += ROUTE_ARROW_EVERY) {
        const t = d / len;
        out.push({ pos: [ax + (bx - ax) * t, ROUTE_Y + 0.01, az + (bz - az) * t], rotY });
      }
      carry = (carry - len) % ROUTE_ARROW_EVERY;
      if (carry < 0) carry += ROUTE_ARROW_EVERY;
    }
    return out;
  }, [path]);
  return (
    <group renderOrder={1}>
      <Line points={points} color="#0891b2" lineWidth={4} transparent opacity={0.9} depthWrite={false} />
      {arrows.map((a, i) => (
        <mesh key={i} geometry={ARROW_GEOM} position={a.pos} rotation={[0, a.rotY, 0]}>
          <meshBasicMaterial color="#0e7490" side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
      <mesh position={[start[0], ROUTE_Y, start[1]]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.7, 32]} />
        <meshBasicMaterial color="#0891b2" side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Highlight({ s }: { s: PlacedSlot }) {
  return (
    <group position={s.pos} rotation={[0, s.rotY, 0]} scale={[s.size[0] * 1.02, s.size[1] * 0.98, s.size[2] * 1.06]}>
      <mesh geometry={UNIT_BOX} renderOrder={2}>
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.32} depthWrite={false} depthTest={false} />
      </mesh>
      <lineSegments geometry={OUTLINE_GEOM} renderOrder={3}>
        <lineBasicMaterial color="#06b6d4" />
      </lineSegments>
    </group>
  );
}

/**
 * `lod`: 'far' = only when zoomed out (zone names), 'near' = only when zoomed in
 * (rack signs). Both skip a label that would overlap one placed before it
 * (`keep` ones go first and always win). undefined = always shown.
 * `around`: a ground rectangle (zone outline). The label goes just outside it on
 * screen — below, above, left or right, the first spot that covers no rack and no
 * other label — and stays hidden if none is free.
 */
interface GroundBox { minX: number; minZ: number; maxX: number; maxZ: number }
interface Label3D { key: string; pos: [number, number, number]; lod?: 'far' | 'near'; keep?: boolean; around?: GroundBox }
interface ScreenRect { x0: number; y0: number; x1: number; y1: number }
const overlaps = (a: ScreenRect, b: ScreenRect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** Below this many screen pixels per metre (at the look-at point) the view counts as zoomed out. */
const FAR_PX_PER_M = 9;

// Positions plain DOM labels every rendered frame by projecting world points,
// writing styles directly (no React re-render). Avoids drei <Html>, which
// mounts a separate React root per label.
function LabelProjector({ labels, els, racks }: { labels: Label3D[]; els: RefObject<Map<string, HTMLElement>>; racks: PlacedRack[] }) {
  const invalidate = useThree((s) => s.invalidate);
  const v = useMemo(() => new THREE.Vector3(), []);
  // Rack signs first that must stay (focused racks), then the rest in data order.
  const ordered = useMemo(() => [...labels.filter((l) => l.keep), ...labels.filter((l) => !l.keep)], [labels]);
  useEffect(() => { invalidate(); }, [labels, invalidate]);
  useFrame(({ camera, size, controls }) => {
    const target = (controls as Controls | null)?.target;
    const dist = target ? camera.position.distanceTo(target) : 50;
    const pxPerM = size.height / (2 * dist * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    const far = pxPerM < FAR_PX_PER_M;
    const taken: ScreenRect[] = [];
    // Screen boxes of the racks (footprint + height); zone tags must not cover them.
    let rackRects: ScreenRect[] | null = null;
    const screenBox = (pts: [number, number, number][]): ScreenRect | null => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [px, py, pz] of pts) {
        v.set(px, py, pz).project(camera);
        if (v.z > 1 || v.z < -1) return null;
        const sx = ((v.x + 1) / 2) * size.width, sy = ((1 - v.y) / 2) * size.height;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      return { x0, y0, x1, y1 };
    };
    for (const l of ordered) {
      const el = els.current?.get(l.key);
      if (!el) continue;
      if (l.around) {
        const b = l.around;
        const zb = !(l.lod === 'far' && !far) && screenBox([[b.minX, 0, b.minZ], [b.maxX, 0, b.minZ], [b.maxX, 0, b.maxZ], [b.minX, 0, b.maxZ]]);
        if (!zb) { el.style.visibility = 'hidden'; continue; }
        rackRects ??= racks.flatMap((p) => {
          const r = screenBox(rackCorners(p).flatMap(([x, z]) => [[x, 0, z], [x, p.height, z]] as [number, number, number][]));
          return r ? [r] : [];
        });
        const w = el.offsetWidth, h = el.offsetHeight, g = 4, cy = (zb.y0 + zb.y1) / 2;
        const spots: [number, number][] = [
          [zb.x0, zb.y1 + g], [zb.x0, zb.y0 - g - h], [zb.x0 - g - w, cy - h / 2], [zb.x1 + g, cy - h / 2],
        ];
        let at: ScreenRect | null = null;
        for (const [sx, sy] of spots) {
          const r = { x0: sx, y0: sy, x1: sx + w, y1: sy + h };
          if (r.x0 < 0 || r.y0 < 0 || r.x1 > size.width || r.y1 > size.height) continue;
          if (rackRects.some((o) => overlaps(r, o)) || taken.some((o) => overlaps(r, o))) continue;
          at = r; break;
        }
        if (!at) { el.style.visibility = 'hidden'; continue; }
        taken.push({ x0: at.x0 - 2, y0: at.y0 - 2, x1: at.x1 + 2, y1: at.y1 + 2 });
        el.style.visibility = 'visible';
        el.style.transform = `translate(${at.x0}px, ${at.y0}px)`;
        continue;
      }
      v.set(l.pos[0], l.pos[1], l.pos[2]).project(camera);
      const hidden = v.z > 1 || v.z < -1 || (l.lod === 'far' && !far) || (l.lod === 'near' && far && !l.keep);
      if (hidden) { el.style.visibility = 'hidden'; continue; }
      const x = ((v.x + 1) / 2) * size.width, y = ((1 - v.y) / 2) * size.height;
      if (l.lod === 'near') {
        // Signs are centred on their point; skip one that would cover a sign already placed.
        const w = el.offsetWidth, h = el.offsetHeight;
        const r = { x0: x - w / 2 - 2, y0: y - h / 2 - 2, x1: x + w / 2 + 2, y1: y + h / 2 + 2 };
        if (taken.some((t) => overlaps(r, t))) { el.style.visibility = 'hidden'; continue; }
        taken.push(r);
      } else if (!l.keep) {
        // Always-on labels (floor areas, dimensions) come first, so zone tags steer around them.
        const w = el.offsetWidth, h = el.offsetHeight;
        taken.push({ x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 });
      }
      el.style.visibility = 'visible';
      el.style.transform = `translate(${x}px, ${y}px) translate(var(--ax, -50%), var(--ay, -50%))`;
    }
  });
  return null;
}

// ─── Rack data warnings ────────────────────────────────────────────────────────

const FLAG_COLOR = '#dc2626';
const FLAG_MARGIN = 0.25; // m around the rack footprint
const FLAG_W = 0.14;      // line width on the floor

/** Red line round the floor footprint of each flagged rack (rack data looks wrong). */
function flagOutline(racks: PlacedRack[], flagged: Set<string> | undefined): BoxItem[] {
  if (!flagged?.size) return [];
  return racks.filter((p) => flagged.has(p.rack.id)).flatMap((p) => footprintBand(p, FLAG_MARGIN, FLAG_W));
}

// ─── Sun shadows ───────────────────────────────────────────────────────────────

// Same sun as the mock-up: high and opposite the default camera, so shadows fall
// beside the racks where they can be seen (not hidden behind them).
const SUN_DIR = new THREE.Vector3(18, 30, 14).normalize();

/**
 * Key light that casts the real shadows of racks and stock on the floor (as in
 * the design mock-up). The shadow box is fitted to the floor so shadows stay sharp
 * on small floors and still cover big ones; the shadow map only re-renders with
 * the scene (frameloop "demand").
 */
function SunLight({ floor, maxY }: { floor: { cx: number; cz: number; w: number; d: number }; maxY: number }) {
  const ref = useRef<THREE.DirectionalLight>(null);
  const gl = useThree((s) => s.gl);
  const r = Math.hypot(floor.w, floor.d) / 2 + 2;
  const dist = r + Math.max(maxY, 6) + 20;
  const mapSize = r > 60 ? 4096 : 2048;
  useLayoutEffect(() => {
    const l = ref.current;
    if (!l) return;
    l.target.position.set(floor.cx, 0, floor.cz);
    l.target.updateMatrixWorld();
    const cam = l.shadow.camera;
    cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r;
    cam.near = 1; cam.far = dist + r + Math.max(maxY, 6);
    cam.updateProjectionMatrix();
    // The shadow map is not redrawn every frame (see SceneContent): ask for it once.
    gl.shadowMap.needsUpdate = true;
  }, [gl, floor.cx, floor.cz, r, dist, maxY]);
  return (
    <directionalLight ref={ref} castShadow intensity={1.7}
      position={[floor.cx + SUN_DIR.x * dist, SUN_DIR.y * dist, floor.cz + SUN_DIR.z * dist]}
      shadow-mapSize={[mapSize, mapSize]} shadow-bias={-0.0005} shadow-normalBias={0.02} shadow-radius={3}>
      <object3D attach="target" />
    </directionalLight>
  );
}

// Editing: left drag on the floor pans, right drag turns the view.
const ORBIT_MOUSE = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
const ARRANGE_MOUSE = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
const ORBIT_TOUCH = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
const ARRANGE_TOUCH = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
// ─── Level of detail, pointer ─────────────────────────────────────────────────

/**
 * True while zoomed out so far that slots in posts, pallet boards and beam lips are
 * smaller than a pixel. Two thresholds, so it does not flip back and forth at the edge.
 */
function useFarDetail() {
  const [far, setFar] = useState(false);
  useFrame(({ camera, size, controls }) => {
    const target = (controls as Controls | null)?.target;
    if (!target) return;
    const pxPerM = size.height / (2 * camera.position.distanceTo(target) * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    if (!far && pxPerM < 11) setFar(true);
    else if (far && pxPerM > 14) setFar(false);
  });
  return far;
}

/**
 * Click and hover for the whole warehouse: one object with its own hit test (pick.ts).
 * A slot selects the slot; a post, beam or sign selects the rack. Racks and slots
 * outside the filter let the pointer through to what is behind them.
 */
function Picker({ scene, active, slotOn, onSlot, onRack, onHover }: {
  scene: Scene3D; active: Set<string> | null; slotOn: boolean[] | null;
  onSlot: (slotId: string) => void; onRack: (rackId: string) => void; onHover: (slot: number | null) => void;
}) {
  const index = useMemo(() => buildPickIndex(scene), [scene]);
  const ref = useRef<THREE.Object3D>(null);
  const raycast = useMemo(() => (rc: THREE.Raycaster, out: THREE.Intersection[]) => {
    const { origin: o, direction: d } = rc.ray;
    const hit = pickRay(index, [o.x, o.y, o.z], [d.x, d.y, d.z], active ? (id) => !active.has(id) : undefined);
    if (!hit || !ref.current) return;
    out.push({ distance: hit.distance, point: rc.ray.at(hit.distance, new THREE.Vector3()), object: ref.current, instanceId: hit.slot ?? undefined, index: hit.rack });
  }, [index, active]);
  const on = (i: number) => !slotOn || !!slotOn[i];
  return (
    <object3D ref={ref} raycast={raycast}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        if (e.delta > DRAG_PX) return;
        if (e.instanceId != null) { if (on(e.instanceId)) onSlot(scene.slots[e.instanceId].slot.id); return; }
        if (e.index != null) onRack(scene.racks[e.index].rack.id);
      }}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        const slot = e.instanceId != null && on(e.instanceId) ? e.instanceId : null;
        document.body.style.cursor = slot != null || e.instanceId == null ? 'pointer' : '';
        onHover(slot);
      }}
      onPointerOut={() => { document.body.style.cursor = ''; onHover(null); }} />
  );
}

// ─── Scene ─────────────────────────────────────────────────────────────────────

function SceneContent({ scene, active, slotOn, colors, colorMode, envMode, roof, hideBoxes, flagged, topInset = 0, panelInset, selectedSlotId, focusRackId, pickSlots, route, arrange, onSelectSlot, onSelectRack, apiRef, onCamera, onUserCamera, onHoverSlot, labels, labelEls, zoneNames }: Scene3DProps & {
  onHoverSlot?: (i: number | null) => void;
  labels: Label3D[]; labelEls: RefObject<Map<string, HTMLElement>>; zoneNames: Record<string, string>;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const rackById = useMemo(() => new Map(scene.racks.map((p) => [p.rack.id, p])), [scene]);

  // Geometry: rebuilt only when the scene (warehouse data / layout) changes.
  const geo = useSlotGeometry(scene, rackById);
  const rs = useRackStructure(scene.racks);
  const far = useFarDetail();
  // Surfaces are drawn once per visit to the tab and freed with it.
  const tex = useMemo(() => ({
    concrete: concreteTexture(), carton: cartonTexture(), mesh: meshTexture(),
    perforation: perforationTexture(), cladding: claddingTexture(), hazard: hazardTexture(),
  }), []);
  useEffect(() => () => { for (const t of Object.values(tex)) t?.dispose(); }, [tex]);
  const gl = useThree((s) => s.gl);
  useLayoutEffect(() => { gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = true; }, [gl]);
  // After a graphics reset the browser gives the canvas back; what was rendered into textures has to be made again.
  const [resets, setResets] = useState(0);
  useEffect(() => {
    const el = gl.domElement;
    const on = () => { gl.shadowMap.needsUpdate = true; setResets((n) => n + 1); };
    el.addEventListener('webglcontextrestored', on);
    return () => el.removeEventListener('webglcontextrestored', on);
  }, [gl]);
  const concrete = tex.concrete;
  useMemo(() => { concrete?.repeat.set(scene.floor.w / CONCRETE_M, scene.floor.d / CONCRETE_M); }, [concrete, scene.floor.w, scene.floor.d]);
  const zLines = useMemo(() => zoneLines(scene.zones), [scene]);
  const aisles = useMemo(() => mainAisles(scene), [scene]);
  const edge = useMemo(() => (scene.floor.real ? edgeBand(scene.floor) : []), [scene]);
  const floorShape = useMemo(() => shapeGeometry(scene.floor), [scene]);
  useEffect(() => () => floorShape?.dispose(), [floorShape]);
  const flags = useMemo(() => flagOutline(scene.racks, flagged), [scene, flagged]);

  // Focus / filter: racks and stock outside it turn see-through (never grey, never hiding the focus).
  const rg = useMemo(() => ({
    uprights: rackGhost(rs.uprights, scene.racks, active),
    braces: rackGhost(rs.braces, scene.racks, active),
    beams: rackGhost(rs.beams, scene.racks, active),
    signs: rackGhost(rs.signs, scene.racks, active),
    hangers: rackGhost(rs.hangers, scene.racks, active),
    connectors: rackGhost(rs.connectors, scene.racks, active),
    feet: rackGhost(rs.feet, scene.racks, active),
    guards: rackGhost(rs.guards, scene.racks, active),
    floorLines: rackGhost(rs.floorLines, scene.racks, active),
  }), [rs, scene, active]);
  const sg = useMemo(() => {
    const off = (items: BoxItem[]) => (slotOn ? items.map((it) => !slotOn[it.ref ?? 0]) : null);
    return {
      decks: off(geo.decks), pallets: off(geo.pallets), cartons: off(geo.cartons),
      marks: off(geo.marks), strips: off(geo.strips),
    };
  }, [geo, slotOn]);
  // Colours: strong status colour only where stock sits; free slots stay pale.
  const sc = useMemo(() => ({
    decks: geo.decks.map((it) => (colorMode === 'status' ? DECK_STATUS[scene.slots[it.ref ?? 0].state] : COLORS.deck)),
    cartons: geo.cartons.map((it) => colors[it.ref ?? 0] ?? COLORS.carton),
    strips: geo.strips.map((it) => STATE_3D[scene.slots[it.ref ?? 0].state].color),
  }), [geo, colors, colorMode, scene]);

  // Home view frames the whole floor when its size is known (dimension lines included), otherwise the racks and areas.
  const homeBounds = useMemo(() => {
    const b = boundsOf(scene.racks);
    for (const a of scene.areas) {
      b.minX = Math.min(b.minX, a.minX); b.maxX = Math.max(b.maxX, a.maxX);
      b.minZ = Math.min(b.minZ, a.minZ); b.maxZ = Math.max(b.maxZ, a.maxZ);
    }
    const f = scene.floor;
    if (f.real) {
      b.minX = Math.min(b.minX, f.cx - f.w / 2 - DIM_GAP); b.maxX = Math.max(b.maxX, f.cx + f.w / 2);
      b.minZ = Math.min(b.minZ, f.cz - f.d / 2); b.maxZ = Math.max(b.maxZ, f.cz + f.d / 2 + DIM_GAP);
      return b;
    }
    return { ...padded(b), maxY: b.maxY + 1 }; // a few racks on their own: keep some floor and their signs in view
  }, [scene]);
  const activeRacks = useMemo(() => (active ? scene.racks.filter((p) => active.has(p.rack.id)) : scene.racks), [scene, active]);
  const fitBounds = useMemo(() => {
    const b = active && activeRacks.length ? boundsOf(activeRacks) : homeBounds;
    if (!route?.path.length) return b;
    // PR8 Phase 5: frame the whole route, start point included.
    const r = { ...b };
    for (const [x, z] of route.path) {
      r.minX = Math.min(r.minX, x); r.maxX = Math.max(r.maxX, x); r.minZ = Math.min(r.minZ, z); r.maxZ = Math.max(r.maxZ, z);
    }
    return r;
  }, [active, activeRacks, homeBounds, route]);
  const fitKey = useMemo(() => activeRacks.map((p) => p.rack.id).join(',') + (route ? `|${route.start.join()}` : ''), [activeRacks, route]);
  const slotIdx = useMemo(() => new Map(scene.slots.map((s, i) => [s.slot.id, i])), [scene]);
  const slotPos = useMemo(() => (id: string) => {
    const i = slotIdx.get(id);
    return i == null ? null : scene.slots[i].pos;
  }, [slotIdx, scene]);
  const rackOfSlot = useMemo(() => (id: string) => {
    const i = slotIdx.get(id);
    return i == null ? null : rackById.get(scene.slots[i].rack.id) ?? null;
  }, [slotIdx, scene, rackById]);

  const f = scene.floor;
  const maxDist = Math.max(f.w, f.d) * 3 + 20;
  const showFloor = envMode !== 'rack';
  const buildingH = scene.building.height;
  const bg = envMode === 'rack' ? '#f5f7f8' : '#e9edf0';
  const span = Math.max(f.w, f.d);

  const selIdx = selectedSlotId ? slotIdx.get(selectedSlotId) : undefined;
  const selected = selIdx != null ? scene.slots[selIdx] : undefined;
  const hovered = hover != null ? scene.slots[hover] : undefined;

  const hoverSlot = (i: number | null) => {
    if (i === hover) return;
    onHoverSlot?.(i);
    setHover(i);
  };
  const rackOf = useMemo(() => (id: string) => rackById.get(id) ?? null, [rackById]);
  const focusRack = focusRackId ? rackById.get(focusRackId) : undefined;
  const picks = useMemo(() => {
    if (!pickSlots?.length) return [];
    const ids = new Set(pickSlots.map((p) => p.slotId));
    return scene.slots.filter((s) => ids.has(s.slot.id) && s.slot.id !== selectedSlotId);
  }, [pickSlots, scene, selectedSlotId]);
  useEffect(() => () => { document.body.style.cursor = ''; }, []);

  return (
    <>
      <color attach="background" args={[bg]} />
      {/* Light fog: far parts of a big floor fade into the background. */}
      <fog attach="fog" args={[bg, span * 1.6 + 20, span * 4 + 60]} />
      <Reflections key={`env:${resets}`} />
      <hemisphereLight args={['#ffffff', '#c7ccd1', 0.6]} />
      <SunLight floor={f} maxY={scene.bounds.maxY} />
      {/* Soft fill from the camera side so rack faces in the sun's shade stay readable */}
      <directionalLight position={[f.cx - 30, 25, f.cz + 30]} intensity={0.4} />

      {showFloor ? (
        <>
          {/* Polished concrete floor (slab joints are in the texture) */}
          {floorShape ? (
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} geometry={floorShape} receiveShadow>
              <meshStandardMaterial map={concrete} color={concrete ? '#ffffff' : COLORS.floor} roughness={0.55} metalness={0.05} />
            </mesh>
          ) : (
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[f.cx, -0.005, f.cz]} receiveShadow>
              <planeGeometry args={[f.w, f.d]} />
              <meshStandardMaterial map={concrete} color={concrete ? '#ffffff' : COLORS.floor} roughness={0.55} metalness={0.05} />
            </mesh>
          )}
          {/* Floor edge = the real warehouse boundary; not drawn until the size is recorded */}
          <BoxInstances items={edge} color="#46504c" roughness={0.9} receiveShadow />
          <Dimensions floor={f} />

          {/* Operational areas from the 2D plan */}
          <Areas areas={scene.areas} />
          {/* Aisles, walkways and doors drawn on the 2D plan: keep-clear floor */}
          <Lanes lanes={scene.lanes} height={buildingH} hazard={tex.hazard} portals={envMode === 'full'} />

          {/* Zones: solid yellow line round each zone, zone name painted in front */}
          <BoxInstances items={zLines} color={COLORS.line} roughness={0.5} receiveShadow />
          <ZoneFloorText zones={scene.zones} names={zoneNames} />
          {/* Main cross aisles from the layout: yellow edges, dashed white centre, crossing */}
          <BoxInstances items={aisles.yellow} color={COLORS.line} roughness={0.5} receiveShadow />
          <BoxInstances items={aisles.white} color="#f4f6f5" roughness={0.5} receiveShadow />

          {/* Yellow aisle markings (floor paint stays solid, even outside a focus) */}
          <BoxInstances items={rs.aisleLines} color={COLORS.line} roughness={0.7} receiveShadow />

          {/* No walls round a floor whose size is unknown: they would claim a scale */}
          {envMode === 'full' && f.real && <Building floor={f} height={buildingH} roof={roof} cladding={tex.cladding} />}
        </>
      ) : (
        <>
        {/* Racks-only mode: an invisible floor that only shows the shadows */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[f.cx, -0.002, f.cz]} receiveShadow>
          <planeGeometry args={[f.w, f.d]} />
          <shadowMaterial opacity={0.18} />
        </mesh>
        <gridHelper args={[Math.ceil(Math.max(f.w, f.d) / 2) * 2, Math.ceil(Math.max(f.w, f.d) / 2), '#cbd5e1', '#e2e8f0']} position={[f.cx, 0, f.cz]} />
        </>
      )}

      {/* Racks whose master data looks wrong (setup health) */}
      <BoxInstances items={flags} color={FLAG_COLOR} roughness={0.6} />

      {/* Pallet-on-floor markings belong to the rack, so they show in every mode */}
      <BoxInstances items={rs.floorLines} ghost={rg.floorLines} color={COLORS.line} roughness={0.7} receiveShadow />

      {/* Soft shadows under racks and stock (rendered once per data change) */}
      <FloorShadow key={`floor:${resets}`} scene={scene} />

      {/* Racks */}
      <BoxInstances items={rs.uprights} ghost={rg.uprights} geometry={far ? UNIT_BOX : UPRIGHT} map={tex.perforation} tile={[0, 6.6]} color={COLORS.upright} metalness={0.45} roughness={0.42} castShadow receiveShadow />
      <BoxInstances items={rs.braces} ghost={rg.braces} color={COLORS.upright} metalness={0.45} roughness={0.45} castShadow receiveShadow />
      <BoxInstances items={rs.beams} ghost={rg.beams} geometry={far ? UNIT_BOX : BEAM} color={COLORS.beam} metalness={0.3} roughness={0.42} castShadow receiveShadow />
      <BoxInstances items={rs.signs} ghost={rg.signs} color={COLORS.sign} roughness={0.6} castShadow receiveShadow />
      <BoxInstances items={rs.hangers} ghost={rg.hangers} color="#64748b" metalness={0.4} roughness={0.5} />
      <BoxInstances items={rs.feet} ghost={rg.feet} color="#475569" metalness={0.5} roughness={0.5} />
      {/* Small parts: not worth drawing once they are under a pixel */}
      <group visible={!far}>
        <BoxInstances items={rs.connectors} ghost={rg.connectors} color="#c2410c" metalness={0.4} roughness={0.45} />
      </group>
      {envMode === 'full' && <BoxInstances items={rs.guards} ghost={rg.guards} color="#ffffff" map={tex.hazard} tile={[2.5, 2.5]} roughness={0.55} castShadow receiveShadow />}

      {/* Slot contents */}
      <BoxInstances items={geo.decks} ghost={sg.decks} colors={sc.decks} color={COLORS.deck} map={tex.mesh} tile={[5, 5]} metalness={0.2} roughness={0.55} castShadow receiveShadow />
      {colorMode === 'status' && <BoxInstances items={geo.strips} ghost={sg.strips} colors={sc.strips} color={STATE_3D.inUse.color} roughness={0.5} />}
      {!hideBoxes && (
        <>
          <BoxInstances items={geo.pallets} ghost={sg.pallets} geometry={far ? PALLET_FAR : PALLET} color={COLORS.pallet} roughness={0.95} castShadow receiveShadow />
          <BoxInstances items={geo.cartons} ghost={sg.cartons} colors={sc.cartons} color={COLORS.carton} map={tex.carton} roughness={0.88} castShadow receiveShadow />
        </>
      )}
      <BoxInstances items={geo.marks} ghost={sg.marks} color={STATE_3D.blocked.color} opacity={0.85} />
      {/* Slots are not clickable while racks are being arranged (F6) */}
      {!arrange && <Picker scene={scene} active={active} slotOn={slotOn} onSlot={onSelectSlot} onRack={onSelectRack} onHover={hoverSlot} />}
      {arrange && <EditLayer scene={scene} a={arrange} />}

      <LabelProjector labels={labels} els={labelEls} racks={scene.racks} />

      {hovered && hovered.slot.id !== selectedSlotId && <Outline s={hovered} color="#334155" />}
      {selected && <Highlight s={selected} />}
      {picks.map((s) => <Highlight key={s.slot.id} s={s} />)}
      {route && route.path.length > 1 && <RouteLine path={route.path} start={route.start} />}
      {focusRack && <RackHighlight p={focusRack} />}

      {/* Arranging (F6): left drag on the floor pans instead of turning the view */}
      <OrbitControls makeDefault enableDamping dampingFactor={0.12} screenSpacePanning={false} rotateSpeed={0.6} zoomSpeed={0.8} zoomToCursor
        maxPolarAngle={MAX_POLAR} minDistance={2} maxDistance={maxDist}
        mouseButtons={arrange ? ARRANGE_MOUSE : ORBIT_MOUSE} touches={arrange ? ARRANGE_TOUCH : ORBIT_TOUCH} />
      <CameraRig apiRef={apiRef} homeBounds={homeBounds} fitBounds={fitBounds} fitKey={fitKey}
        focused={!!active && activeRacks.length > 0 && activeRacks.length < scene.racks.length} topInset={topInset} panelInset={panelInset} racks={scene.racks}
        floor={f} maxY={scene.bounds.maxY} slotPos={slotPos} selectedSlotId={selectedSlotId} rackOfSlot={rackOfSlot} rackOf={rackOf}
        onCamera={onCamera} onUserCamera={onUserCamera} />
    </>
  );
}

/** Small card over the slot under the pointer: code, rack, status, fill. */
function HoverTag({ slot, rack }: { slot: PlacedSlot['slot']; rack: PlacedSlot['rack'] }) {
  const { m, t } = useT();
  const st = slotState3D(slot);
  return (
    <div className="whitespace-nowrap rounded-lg bg-foreground-secondary/90 px-2.5 py-1 text-center text-white shadow-lg">
      <p className="font-mono text-xs font-semibold leading-tight">{slot.code}</p>
      <p className="flex items-center justify-center gap-1.5 text-xs leading-tight text-white/85">
        <span className={`h-1.5 w-1.5 rounded-full ${STATE_3D[st].dot}`} />
        {m.layout3d.w3d.status[st]} · {slotUtil(slot)}% · {t(m.layout3d.view.rackN, { rack: rack.code })}
      </p>
    </div>
  );
}

export interface Scene3DProps {
  scene: Scene3D;
  /** Racks that keep slots in the current filter; null = all. Others are drawn faded. */
  active: Set<string> | null;
  /** Per scene.slots index: in the filter (clickable, coloured) or not; null = no filter. */
  slotOn: boolean[] | null;
  /** Carton colour per scene.slots index (null = empty slot). */
  colors: (string | null)[];
  colorMode: ViewMode;
  envMode: EnvMode;
  roof: boolean;
  /** Hide pallets and cartons so the status decks / strips read on their own. */
  hideBoxes?: boolean;
  /** Rack ids to outline in red on the floor (master data looks wrong). */
  flagged?: Set<string>;
  /** Pixels at the top of the stage covered by floating overlays (filter bar, presets). */
  topInset?: number;
  /** Pixels covered by the floating details panel; the camera frames what is left. */
  panelInset?: { right: number; bottom: number };
  /** Rack signs and zone names. */
  showLabels?: boolean;
  selectedSlotId: string | null;
  /** Rack in focus (one rack picked): drawn with a cyan-blue outline. */
  focusRackId?: string | null;
  /** PR8 Phase 4: slots of the chosen pick task, in pick order (cyan + a number tag each). */
  pickSlots?: { slotId: string; n: number }[];
  /** PR8 Phase 5: estimated walking route (floor x, z) and where it starts. */
  route?: { path: [number, number][]; start: [number, number]; startLabel: string } | null;
  onSelectSlot: (slotId: string) => void;
  onSelectRack: (rackId: string) => void;
  /** A zone name on the floor was clicked: focus every rack in that zone. */
  onSelectZone?: (zone: string) => void;
  apiRef: RefObject<SceneApi | null>;
  onCamera?: (c: CameraInfo) => void;
  /** The user started dragging / zooming the camera themselves. */
  onUserCamera?: () => void;
  /** Card shown above the selected slot. */
  tooltip?: ReactNode;
  /** F6: racks can be dragged on the floor (null = normal view). */
  arrange?: ArrangeProps | null;
}

export default function WarehouseScene3D(props: Scene3DProps) {
  const { scene, active, envMode, selectedSlotId, pickSlots, route, onSelectRack, onSelectZone, tooltip, showLabels = true } = props;
  const { m, t, fmt } = useT();
  const L = m.layout3d.view, A = m.layout3d.w3d.area;
  const labelEls = useRef(new Map<string, HTMLElement>());
  const selected = selectedSlotId ? scene.slots.find((s) => s.slot.id === selectedSlotId) : undefined;
  // Slot under the pointer (never the selected one: that has its own tag).
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const hoverRaw = hoverIdx != null ? scene.slots[hoverIdx] : undefined;
  const hovered = hoverRaw && hoverRaw.slot.id !== selectedSlotId ? hoverRaw : undefined;
  const showFloor = envMode !== 'rack';
  const dims = showFloor ? dimensionSpots(scene.floor) : null;
  // Pick order tags: one per slot (a slot holding two lines shows "1, 3").
  const pickTags = useMemo(() => {
    if (!pickSlots?.length) return [];
    const byId = new Map<string, number[]>();
    for (const p of pickSlots) byId.set(p.slotId, [...(byId.get(p.slotId) ?? []), p.n]);
    return scene.slots.filter((s) => byId.has(s.slot.id)).map((s) => ({ s, ns: byId.get(s.slot.id)! }));
  }, [pickSlots, scene]);
  // A zone is "on" while at least one of its racks is in the focus / filter.
  const zoneOn = (zone: string) => !active || scene.racks.some((p) => p.zone === zone && active.has(p.rack.id));

  const zoneNames = useMemo(
    () => Object.fromEntries(scene.zones.map((z) => [z.zone, z.zone === NO_ZONE ? L.noZone : t(L.zoneN, { zone: z.zone })])),
    [scene, L, t],
  );
  const labels = useMemo<Label3D[]>(() => {
    const out: Label3D[] = [];
    // Floor areas and dimensions first: labels placed later steer around them.
    if (showFloor) for (const a of scene.areas) out.push({ key: `a:${a.id}`, pos: [a.cx, 0.02, a.cz] });
    if (dims) for (const d of dims) out.push({ key: d.key, pos: d.pos });
    // Zone names: small tags just outside the zone outline, never over a rack, only when
    // zoomed out (rack signs take over when zoomed in).
    if (showLabels) for (const z of scene.zones) out.push({ key: `z:${z.zone}`, pos: [z.minX, 0, z.minZ], lod: 'far', around: z });
    if (showLabels) for (const p of scene.racks) {
      const sg = signSpot(p);
      const [x, z] = rackToWorld(p, sg.lx, 0);
      out.push({ key: `r:${p.rack.id}`, pos: [x, sg.y, z], lod: 'near', keep: !!active && active.has(p.rack.id) });
    }
    if (selected) out.push({ key: 'sel', pos: [selected.pos[0], selected.pos[1] + selected.size[1] * 0.55, selected.pos[2]] });
    if (hovered) out.push({ key: 'hov', pos: [hovered.pos[0], hovered.pos[1] + hovered.size[1] * 0.55, hovered.pos[2]] });
    for (const { s } of pickTags) out.push({ key: `pk:${s.slot.id}`, pos: [s.pos[0], s.pos[1] + s.size[1] * 0.5, s.pos[2]], keep: true });
    if (route) out.push({ key: 'pk-start', pos: [route.start[0], 0.1, route.start[1]], keep: true });
    return out;
  }, [scene, selected, hovered, pickTags, route, showFloor, showLabels, active, dims?.map((d) => d.key + d.pos.join()).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const reg = (key: string) => (el: HTMLElement | null) => {
    if (el) labelEls.current.set(key, el); else labelEls.current.delete(key);
  };
  const place = 'absolute left-0 top-0 invisible will-change-transform';

  return (
    <div className="absolute inset-0">
      <Canvas frameloop="demand" dpr={[1, 2]} shadows="percentage" camera={{ fov: FOV, near: 0.1, far: 3000, position: [-20, 30, 30] }}
        gl={{ antialias: true }} className="touch-none">
        <SceneContent {...props} labels={labels} labelEls={labelEls} zoneNames={zoneNames} onHoverSlot={setHoverIdx} />
      </Canvas>

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {showLabels && scene.zones.map((z) => {
          const on = zoneOn(z.zone);
          const name = z.zone === NO_ZONE ? L.noZone : t(L.zoneN, { zone: z.zone });
          return (
            <button key={z.zone} ref={reg(`z:${z.zone}`)} type="button" disabled={!onSelectZone}
              onClick={() => onSelectZone?.(z.zone)} title={t(L.zoneFocusTitle, { zone: name })}
              className={`${place} pointer-events-auto whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wider shadow-sm ring-1 transition-colors ${
                on ? 'bg-card/90 text-foreground-secondary ring-border-strong hover:bg-card hover:text-primary' : 'bg-card/60 text-muted-foreground ring-border'
              }`}>
              {name}
            </button>
          );
        })}
        {dims?.map((d) => (
          <span key={d.key} ref={reg(d.key)}
            className={`${place} whitespace-nowrap rounded bg-background/90 px-1.5 text-xs font-semibold tabular-nums text-foreground-secondary`}>
            {t(L.metres, { value: fmt.number(d.value, 1) })}
          </span>
        ))}
        {showFloor && scene.areas.map((a) => (
          <span key={a.id} ref={reg(`a:${a.id}`)}
            className={`${place} whitespace-nowrap text-center leading-tight text-foreground-secondary/80`}>
            <span className="block text-sm font-bold uppercase tracking-[0.2em]">{A[a.type]}</span>
            {a.name && a.name !== A[a.type] && <span className="block text-xs font-medium">{a.name}</span>}
          </span>
        ))}
        {/* Overhead rack signs: the 3D board carries the code as readable DOM text. */}
        {showLabels && scene.racks.map((p) => {
          const on = !active || active.has(p.rack.id);
          return (
            <button key={p.rack.id} ref={reg(`r:${p.rack.id}`)} type="button" onClick={() => onSelectRack(p.rack.id)}
              title={t(p.rack.zone ? L.rackSignTitleZone : L.rackSignTitle, { rack: p.rack.code, zone: p.rack.zone ?? '' })}
              className={`${place} pointer-events-auto whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-semibold leading-none shadow-sm ${
                on ? 'border-card bg-info text-white hover:bg-info/90' : 'border-border bg-card/60 text-muted-foreground opacity-70 hover:opacity-100'
              }`}>
              {p.rack.code}
            </button>
          );
        })}
        {selected && (
          <div ref={reg('sel')} style={{ ['--ay' as string]: '-100%' }} className={`${place} pb-2`}>
            {tooltip}
          </div>
        )}
        {pickTags.map(({ s, ns }) => (
          <div key={s.slot.id} ref={reg(`pk:${s.slot.id}`)} style={{ ['--ay' as string]: '-100%' }} className={`${place} pb-1`}>
            <span className="grid min-w-6 place-items-center rounded-full bg-info px-1.5 py-0.5 text-xs font-bold tabular-nums text-white shadow-md ring-2 ring-white">
              {ns.join(', ')}
            </span>
          </div>
        ))}
        {route && (
          <div ref={reg('pk-start')} style={{ ['--ay' as string]: '-100%' }} className={`${place} pb-1`}>
            <span className="whitespace-nowrap rounded-full bg-card px-2 py-0.5 text-xs font-semibold text-info-foreground shadow-md ring-1 ring-info">
              {route.startLabel}
            </span>
          </div>
        )}
        {hovered && (
          <div ref={reg('hov')} style={{ ['--ay' as string]: '-100%' }} className={`${place} pb-2`} role="tooltip">
            <HoverTag slot={hovered.slot} rack={hovered.rack} />
          </div>
        )}
      </div>
    </div>
  );
}
