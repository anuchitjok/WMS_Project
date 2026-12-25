'use client';

// Instanced building block of the 3D view, and the sides of the floor. Shared by
// scene-3d.tsx (racks, stock) and scene-env.tsx (building, floor markings).

import { useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { type PlacedRack, type Scene3D, rackCorners } from './scene-geometry';
import { pointInPolygon } from './floor-geometry';
import { UNIT_BOX, tileByMetre } from './scene-parts';

// ─── Instanced boxes ───────────────────────────────────────────────────────────

export interface BoxItem {
  pos: [number, number, number];
  scale: [number, number, number];
  rotY: number;
  /** Tilt around the rack's own X axis (diagonal braces). */
  rotX?: number;
  /** Index of the owning rack (structure) or slot (contents) — drives the colour. */
  ref?: number;
  /** Brightness multiplier, so cartons in a stack don't look identical. */
  shade?: number;
}

const TINY = 1e-4;
export const noRaycast = () => null;

/**
 * One InstancedMesh (plus a see-through copy when some instances are ghosted).
 * `items` sets the matrices; `colors` sets per-instance colours in a separate
 * pass. `ghost` moves an instance into the transparent copy: racks and stock
 * outside the focus / filter turn see-through instead of grey, so they never
 * hide what is in focus. Each instance lives in exactly one of the two meshes
 * (a near-zero scale hides it in the other).
 */
export function BoxInstances({ items, color, colors, ghost, geometry = UNIT_BOX, map, tile, roughness = 0.85, metalness = 0, opacity, castShadow = false, receiveShadow = false }: {
  items: BoxItem[]; color: string;
  /** Per-instance colour (same length as items). */
  colors?: string[];
  /** Per-instance: draw see-through (outside the focus / filter). */
  ghost?: boolean[] | null;
  /** Part shape inside a unit cube (scene-parts.ts); a plain box by default. */
  geometry?: THREE.BufferGeometry;
  map?: THREE.Texture | null;
  /** Texture repeats per metre (0 = stretch over the face); needs `map`. */
  tile?: [number, number];
  roughness?: number; metalness?: number; opacity?: number;
  /** Drop a sun shadow (racks, pallets, cartons) / show shadows falling on it. */
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const ghostRef = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const tiling = useMemo(() => (tile ? tileByMetre(tile) : null), [tile?.[0], tile?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const perInstance = !!colors;
  const anyGhost = !!ghost && ghost.some(Boolean);

  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    o.rotation.order = 'YXZ'; // rack heading first, then the brace tilt in rack space
    const write = (m: THREE.InstancedMesh | null, show: (i: number) => boolean) => {
      if (!m) return;
      items.forEach((it, i) => {
        o.position.set(...it.pos);
        o.rotation.set(it.rotX ?? 0, it.rotY, 0);
        // A zero scale makes the matrix non-invertible for raycasting; use a tiny one.
        const k = show(i) ? 1 : 0;
        o.scale.set(Math.max(it.scale[0] * k, TINY), Math.max(it.scale[1] * k, TINY), Math.max(it.scale[2] * k, TINY));
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingBox();
      m.computeBoundingSphere();
    };
    const g = anyGhost ? ghost : null;
    write(ref.current, (i) => !g?.[i]);
    write(ghostRef.current, (i) => !!g?.[i]);
    if (castShadow) gl.shadowMap.needsUpdate = true;
    invalidate();
    // Gone from the scene (e.g. boxes hidden): its shadow has to go too.
    return () => { if (castShadow) { gl.shadowMap.needsUpdate = true; invalidate(); } };
  }, [items, ghost, anyGhost, castShadow, gl, invalidate]);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m || !perInstance || !colors) return;
    const c = new THREE.Color();
    for (let i = 0; i < items.length; i++) {
      c.set(colors[i] ?? color);
      const sh = items[i].shade;
      if (sh != null) c.multiplyScalar(sh);
      m.setColorAt(i, c);
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    invalidate();
  }, [colors, items, color, perInstance, invalidate]);

  if (!items.length) return null;
  return (
    <>
      <instancedMesh
        key={items.length}
        ref={ref}
        args={[undefined, undefined, items.length]}
        geometry={geometry}
        castShadow={castShadow && opacity == null}
        receiveShadow={receiveShadow}
        raycast={noRaycast}
      >
        <meshStandardMaterial key={map ? 'map' : 'plain'} color={perInstance ? '#ffffff' : color} map={map ?? null} roughness={roughness} metalness={metalness}
          transparent={opacity != null} opacity={opacity ?? 1} {...tiling} />
      </instancedMesh>
      {anyGhost && (
        <instancedMesh key={`g${items.length}`} ref={ghostRef} args={[UNIT_BOX, undefined, items.length]} renderOrder={2} raycast={noRaycast}>
          <meshBasicMaterial color={GHOST_TINT} transparent opacity={GHOST_OPACITY} depthWrite={false} />
        </instancedMesh>
      )}
    </>
  );
}

const GHOST_TINT = '#8f9ba3';
const GHOST_OPACITY = 0.3; // faded but still readable: the racks around the focus stay in view

// ─── Floor sides ───────────────────────────────────────────────────────────────

export type XZ = [number, number];

/** Sides of a shaped floor: ends, length, unit direction and the normal pointing OUT of the floor. */
export function outlineSides(pts: XZ[]) {
  return pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
    const mid: XZ = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // left-hand normal; flip it when a small step that way lands inside the floor
    let nx = -uz, nz = ux;
    if (pointInPolygon([mid[0] + nx * 0.05, mid[1] + nz * 0.05], pts)) { nx = -nx; nz = -nz; }
    return { a, b, len, ux, uz, nx, nz, mid };
  });
}

/** Sides of the floor slab, whatever its shape. */
export function floorSides(f: Scene3D['floor']) {
  const x0 = f.cx - f.w / 2, x1 = f.cx + f.w / 2, z0 = f.cz - f.d / 2, z1 = f.cz + f.d / 2;
  return outlineSides(f.outline ?? [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
}

/** Four flat bars on the floor round a rack footprint, `margin` m out, `w` m wide. */
export function footprintBand(p: PlacedRack, margin: number, w: number): BoxItem[] {
  const c = rackCorners({ ...p, length: p.length + margin * 2, depth: p.depth + margin * 2 });
  const out: BoxItem[] = [];
  for (let i = 0; i < 4; i++) {
    const [x0, z0] = c[i], [x1, z1] = c[(i + 1) % 4];
    const len = Math.hypot(x1 - x0, z1 - z0) + w;
    out.push({ pos: [(x0 + x1) / 2, 0.012, (z0 + z1) / 2], scale: [len, 0.012, w], rotY: -Math.atan2(z1 - z0, x1 - x0) });
  }
  return out;
}
