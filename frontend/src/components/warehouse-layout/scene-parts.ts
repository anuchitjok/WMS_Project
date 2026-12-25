// Shapes and surfaces of the 3D warehouse: rack steel, pallets, cartons, cladding,
// concrete. Everything is made in code — no model or image file is downloaded — and
// every shape fills a 1 × 1 × 1 box, so one InstancedMesh can stretch it to any size.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Box inside the unit cube: centre and size, each 0…1 of the whole part. */
function bar(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) {
  return new THREE.BoxGeometry(sx, sy, sz).translate(cx, cy, cz);
}
function merged(parts: THREE.BufferGeometry[]) {
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

/** Rack post: an open channel (web towards the aisle at +z, two flanges behind it). */
export const UPRIGHT = merged([bar(0, 0, 0.42, 1, 1, 0.16), bar(-0.42, 0, -0.08, 0.16, 1, 0.84), bar(0.42, 0, -0.08, 0.16, 1, 0.84)]);

/** Load beam: step profile (lower lip at +z carries the deck). */
export const BEAM = merged([bar(0, 0, -0.2, 1, 1, 0.6), bar(0, -0.2, 0.3, 1, 0.6, 0.4)]);

/** Wall column / truss: H section standing on y. */
export const H_COLUMN = merged([bar(0, 0, -0.44, 1, 1, 0.12), bar(0, 0, 0.44, 1, 1, 0.12), bar(0, 0, 0, 0.1, 1, 0.76)]);

/** Wooden pallet: seven top boards on three stringers with three skids below. */
export const PALLET = merged([
  ...Array.from({ length: 7 }, (_, i) => bar(-0.44 + i * (0.88 / 6), 0.42, 0, 0.12, 0.16, 1)),
  ...[-0.45, 0, 0.45].map((z) => bar(0, 0.04, z, 1, 0.6, 0.1)),
  ...[-0.44, 0, 0.44].map((x) => bar(x, -0.38, 0, 0.12, 0.16, 1)),
]);
/** Same outline for far-away views. */
export const PALLET_FAR = merged([bar(0, 0.35, 0, 1, 0.3, 1), ...[-0.45, 0, 0.45].map((z) => bar(0, -0.15, z, 1, 0.7, 0.1))]);

/** High-bay lamp: a flat bell, open side down. */
export const LAMP = new THREE.CylinderGeometry(0.22, 0.5, 1, 20, 1, true);
export const LAMP_GLOW = new THREE.CircleGeometry(0.47, 20).rotateX(Math.PI / 2);

// ─── Surfaces ──────────────────────────────────────────────────────────────────

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  // Kept in ordinary memory: a canvas on the GPU comes back blank after a graphics reset, and the floor turns black.
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Repeatable random numbers, so the floor looks the same after every refresh. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Metres of floor covered by one repeat of the concrete texture. */
export const CONCRETE_M = 12;

/** Power-floated concrete: fine grain, soft patches, hairline marks, a slab joint every 6 m. */
export const concreteTexture = () => canvasTexture(1024, 1024, (g) => {
  const S = 1024, rnd = seeded(7);
  g.fillStyle = '#cfd3d0'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 46; i++) {
    const x = rnd() * S, y = rnd() * S, r = 60 + rnd() * 190, dark = rnd() > 0.45;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const c = dark ? '146,153,149' : '232,235,233';
    gr.addColorStop(0, `rgba(${c},.20)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 26000; i++) {
    const v = 172 + Math.floor(rnd() * 64);
    g.fillStyle = `rgba(${v},${v + 3},${v},.30)`; g.fillRect(rnd() * S, rnd() * S, 2, 2);
  }
  // Trowel arcs and tyre scuffs.
  g.lineWidth = 1.5;
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = `rgba(110,118,114,${0.03 + rnd() * 0.05})`;
    g.beginPath(); g.arc(rnd() * S, rnd() * S, 40 + rnd() * 160, rnd() * 6, rnd() * 6 + 1); g.stroke();
  }
  // Joints: a dark cut with a light edge.
  for (let k = 0; k < S; k += S / 2) {
    g.fillStyle = 'rgba(92,101,96,.62)'; g.fillRect(k, 0, 2.5, S); g.fillRect(0, k, S, 2.5);
    g.fillStyle = 'rgba(245,247,246,.4)'; g.fillRect(k + 2.5, 0, 1.5, S); g.fillRect(0, k + 2.5, S, 1.5);
  }
});

/** Carton side: faint flutes, folded edges, one tape line, a plain label (no product data). Tinted per carton. */
export const cartonTexture = () => canvasTexture(256, 256, (g) => {
  const S = 256, rnd = seeded(21);
  g.fillStyle = '#f4f0ea'; g.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 4) { g.fillStyle = `rgba(120,96,66,${0.03 + rnd() * 0.04})`; g.fillRect(x, 0, 2, S); }
  const edge = (x0: number, y0: number, x1: number, y1: number, r: [number, number, number, number]) => {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(74,54,32,.50)'); gr.addColorStop(1, 'rgba(74,54,32,0)');
    g.fillStyle = gr; g.fillRect(...r);
  };
  edge(0, 0, 13, 0, [0, 0, 13, S]); edge(S, 0, S - 13, 0, [S - 13, 0, 13, S]);
  edge(0, 0, 0, 13, [0, 0, S, 13]); edge(0, S, 0, S - 16, [0, S - 16, S, 16]);
  g.fillStyle = 'rgba(214,190,150,.75)'; g.fillRect(S / 2 - 15, 0, 30, S);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(S / 2 - 15, 0, 2, S);
  g.fillStyle = '#ffffff'; g.fillRect(166, 150, 66, 44);
  g.fillStyle = 'rgba(60,64,68,.75)';
  for (let x = 172; x < 226; x += 2 + Math.floor(rnd() * 4)) g.fillRect(x, 157, 1 + Math.floor(rnd() * 2), 18);
  g.fillRect(172, 181, 40, 3); g.fillRect(172, 187, 28, 2);
});

/** Wire-mesh deck, tinted per slot. One repeat = 0.2 m. */
export const meshTexture = () => canvasTexture(64, 64, (g) => {
  g.fillStyle = '#b3bac0'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#ffffff';
  for (const k of [0, 32]) { g.fillRect(k, 0, 9, 64); g.fillRect(0, k, 64, 9); }
});

/** Post face with a row of slots. One repeat = 0.15 m of height. */
export const perforationTexture = () => canvasTexture(64, 64, (g) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#5b6470';
  for (const x of [17, 41]) { g.beginPath(); g.ellipse(x + 3, 32, 5, 15, 0, 0, Math.PI * 2); g.fill(); }
});

/** Ribbed wall sheet. One repeat = 1 m. */
export const claddingTexture = () => canvasTexture(128, 16, (g) => {
  g.fillStyle = '#e8ecef'; g.fillRect(0, 0, 128, 16);
  for (let x = 0; x < 128; x += 32) {
    g.fillStyle = '#c6ced5'; g.fillRect(x, 0, 4, 16);
    g.fillStyle = '#d5dce1'; g.fillRect(x + 4, 0, 5, 16);
    g.fillStyle = '#f8fafb'; g.fillRect(x + 22, 0, 6, 16);
  }
});

/** Yellow / black warning stripes. One repeat = 0.4 m. */
export const hazardTexture = () => canvasTexture(64, 64, (g) => {
  g.fillStyle = '#facc15'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#1f2937';
  for (const k of [-64, 0, 64]) { g.beginPath(); g.moveTo(k, 64); g.lineTo(k + 32, 64); g.lineTo(k + 96, 0); g.lineTo(k + 64, 0); g.fill(); }
});

/**
 * Lets one texture keep its real size on instances of any size: UVs are multiplied by
 * the instance's own scale (metres) × `tile` (repeats per metre). 0 = stretch over the
 * face instead. Without this a beam 3 m long and one 1 m long would show different patterns.
 */
export function tileByMetre(tile: [number, number]) {
  return {
    onBeforeCompile: (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uTile = { value: new THREE.Vector2(...tile) };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec2 uTile;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
#if defined( USE_MAP ) && defined( USE_INSTANCING )
  vec3 iScale = vec3( length( instanceMatrix[0].xyz ), length( instanceMatrix[1].xyz ), length( instanceMatrix[2].xyz ) );
  vec3 nAbs = abs( normal );
  vec2 face = nAbs.x > 0.5 ? iScale.zy : ( nAbs.y > 0.5 ? iScale.xz : iScale.xy );
  vMapUv = uv * vec2( uTile.x > 0.0 ? face.x * uTile.x : 1.0, uTile.y > 0.0 ? face.y * uTile.y : 1.0 );
#endif`);
    },
    customProgramCacheKey: () => 'wms-tile-by-metre',
  };
}
