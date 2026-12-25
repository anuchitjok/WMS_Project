'use client';

// Surroundings of the racks: reflections, walls, columns, roof with lamps (Full
// Warehouse mode), and the keep-clear floor from the 2D plan (aisles, doors, walkways).
//
// What is real and what is not: floor size and shape, building height (when recorded),
// aisles, doors and walkways come from the WMS. Wall sheets, columns, lamps and post
// guards are not in the database; they are drawn only in Full Warehouse, which says so
// under the view ("building structure is drawn at an estimated size").

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { COLORS, type LaneRect, type Scene3D } from './scene-geometry';
import { spansAt } from './floor-geometry';
import { BoxInstances, floorSides, type BoxItem } from './scene-instances';
import { H_COLUMN, LAMP, LAMP_GLOW, UNIT_BOX } from './scene-parts';

/** Soft indoor reflections for steel and floor, generated on the GPU once (nothing is downloaded). */
export function Reflections({ intensity = 0.32 }: { intensity?: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = intensity;
    invalidate();
    return () => { scene.environment = null; target.dispose(); room.dispose(); pmrem.dispose(); };
  }, [gl, scene, intensity, invalidate]);
  return null;
}

// ─── Building ──────────────────────────────────────────────────────────────────

const COLUMN_EVERY = 8; // m, estimated bay
const LAMP_EVERY = 9;   // m, estimated
const PLINTH = 1.1;     // m of concrete at the foot of the wall

type Side = ReturnType<typeof floorSides>[number];

/** One wall seen from inside, with UVs in metres (one ribbed-sheet repeat = 1 m). */
function wallGeometry(len: number, y0: number, y1: number) {
  const g = new THREE.PlaneGeometry(len, y1 - y0).translate(0, (y0 + y1) / 2, 0);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len, uv.getY(i) * (y1 - y0));
  return g;
}

function Wall({ side, height, cladding }: { side: Side; height: number; cladding: THREE.Texture | null }) {
  const ref = useRef<THREE.Group>(null);
  const plinth = Math.min(PLINTH, height / 2);
  const geo = useMemo(() => ({ low: wallGeometry(side.len, 0, plinth), high: wallGeometry(side.len, plinth, height) }), [side.len, plinth, height]);
  useEffect(() => () => { geo.low.dispose(); geo.high.dispose(); }, [geo]);
  const columns = useMemo<BoxItem[]>(() => {
    const n = Math.max(1, Math.round(side.len / COLUMN_EVERY));
    // Just inside the wall; the far end belongs to the next side, so corners get one column.
    return Array.from({ length: n }, (_, i) => {
      const s = (i / n) * side.len + 0.12;
      return { pos: [side.a[0] + side.ux * s - side.nx * 0.13, height / 2, side.a[1] + side.uz * s - side.nz * 0.13], scale: [0.18, height, 0.24], rotY: Math.atan2(-side.nx, -side.nz) };
    });
  }, [side, height]);
  // Cutaway: a wall between the camera and the racks is not drawn.
  useFrame(({ camera }) => {
    if (ref.current) ref.current.visible = (camera.position.x - side.mid[0]) * side.nx + (camera.position.z - side.mid[1]) * side.nz < 0;
  }, -1);
  return (
    <group ref={ref}>
      <group position={[side.mid[0], 0, side.mid[1]]} rotation={[0, Math.atan2(-side.nx, -side.nz), 0]}>
        <mesh geometry={geo.low} receiveShadow><meshStandardMaterial color="#b9c0c2" roughness={0.95} /></mesh>
        <mesh geometry={geo.high} receiveShadow><meshStandardMaterial map={cladding} color="#eef2f4" roughness={0.6} metalness={0.15} /></mesh>
        <mesh position={[0, plinth, 0.03]}><boxGeometry args={[side.len, 0.07, 0.06]} /><meshStandardMaterial color="#8d989f" roughness={0.6} metalness={0.4} /></mesh>
        <mesh position={[0, height, 0]}><boxGeometry args={[side.len, 0.14, 0.12]} /><meshStandardMaterial color="#7c8890" roughness={0.6} metalness={0.4} /></mesh>
      </group>
      <BoxInstances items={columns} geometry={H_COLUMN} color="#93a1ab" metalness={0.35} roughness={0.5} receiveShadow />
    </group>
  );
}

/** Roof beams across the short way, and lamps hanging in rows between them. */
function roofParts(f: Scene3D['floor'], height: number) {
  const beams: BoxItem[] = [], lamps: BoxItem[] = [], glow: BoxItem[] = [], cords: BoxItem[] = [];
  const x0 = f.cx - f.w / 2, z0 = f.cz - f.d / 2;
  const nx = Math.max(1, Math.round(f.w / COLUMN_EVERY));
  const outline = f.outline;
  const spans = (z: number): [number, number][] => (outline ? spansAt(outline, z) : [[x0, x0 + f.w]]);
  if (!outline) {
    for (let i = 0; i <= nx; i++) beams.push({ pos: [x0 + (i / nx) * f.w, height - 0.2, f.cz], scale: [0.14, 0.32, f.d], rotY: 0 });
    const nz = Math.max(2, Math.round(f.d / 6));
    for (let i = 0; i <= nz; i++) beams.push({ pos: [f.cx, height - 0.05, z0 + (i / nz) * f.d], scale: [f.w, 0.08, 0.06], rotY: 0 });
  }
  const rows = Math.max(1, Math.round(f.d / LAMP_EVERY));
  for (let r = 0; r < rows; r++) {
    const z = z0 + ((r + 0.5) / rows) * f.d;
    for (const [s0, s1] of spans(z)) {
      const n = Math.max(1, Math.round((s1 - s0) / LAMP_EVERY));
      for (let i = 0; i < n; i++) {
        const x = s0 + ((i + 0.5) / n) * (s1 - s0);
        cords.push({ pos: [x, height - 0.35, z], scale: [0.02, 0.5, 0.02], rotY: 0 });
        lamps.push({ pos: [x, height - 0.72, z], scale: [0.62, 0.26, 0.62], rotY: 0 });
        glow.push({ pos: [x, height - 0.85, z], scale: [0.62, 1, 0.62], rotY: 0 });
      }
    }
  }
  return { beams, lamps, glow, cords };
}

export function Building({ floor, height, roof, cladding }: {
  floor: Scene3D['floor']; height: number;
  /** Keep the roof in view from above too; otherwise it shows only once the camera is under it. */
  roof: boolean; cladding: THREE.Texture | null;
}) {
  const sides = useMemo(() => floorSides(floor), [floor]);
  const top = useMemo(() => roofParts(floor, height), [floor, height]);
  const ref = useRef<THREE.Group>(null);
  useFrame(({ camera }) => { if (ref.current) ref.current.visible = roof || camera.position.y < height; }, -1);
  return (
    <>
      {sides.map((s, i) => <Wall key={i} side={s} height={height} cladding={cladding} />)}
      <group ref={ref}>
        <BoxInstances items={top.beams} geometry={UNIT_BOX} color="#93a1ab" metalness={0.35} roughness={0.5} />
        <BoxInstances items={top.cords} color="#475569" />
        <BoxInstances items={top.lamps} geometry={LAMP} color="#5b6770" metalness={0.5} roughness={0.4} />
        <LampGlow items={top.glow} />
        {/* Ceiling sheet: seen from below only, so it never hides the racks from above */}
        {!floor.outline && (
          <mesh position={[floor.cx, height, floor.cz]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[floor.w, floor.d]} />
            <meshStandardMaterial color="#dfe5e8" roughness={0.9} />
          </mesh>
        )}
      </group>
    </>
  );
}

function LampGlow({ items }: { items: BoxItem[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    items.forEach((it, i) => { o.position.set(...it.pos); o.scale.set(...it.scale); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  return (
    <instancedMesh key={items.length} ref={ref} args={[undefined, undefined, items.length]} geometry={LAMP_GLOW}>
      <meshBasicMaterial color="#fffbe8" toneMapped={false} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

// ─── Keep-clear floor from the plan ────────────────────────────────────────────

const LANE_FILL: Record<LaneRect['kind'], string> = { aisle: '#dde3e6', door: '#fde68a', walkway: '#bbf7d0' };

/** Aisles (yellow edges, direction arrows), walkways (green with a crossing) and doors (stripes and a portal). */
export function Lanes({ lanes, height, hazard, portals }: {
  lanes: LaneRect[]; height: number; hazard: THREE.Texture | null;
  /** Draw a door frame over each door (Full Warehouse). */
  portals: boolean;
}) {
  return <>{lanes.map((l) => <Lane key={l.id} l={l} height={height} hazard={hazard} portal={portals && l.kind === 'door'} />)}</>;
}

function Lane({ l, height, hazard, portal }: { l: LaneRect; height: number; hazard: THREE.Texture | null; portal: boolean }) {
  const long = Math.max(l.w, l.d), short = Math.min(l.w, l.d);
  const parts = useMemo(() => {
    const edges: BoxItem[] = [], white: BoxItem[] = [], frame: BoxItem[] = [];
    if (l.kind === 'door') {
      edges.push({ pos: [0, 0.012, 0], scale: [long, 0.008, short], rotY: 0 });
      const h = Math.min(4, Math.max(2.2, height * 0.7));
      for (const x of [-long / 2, long / 2]) frame.push({ pos: [x, h / 2, 0], scale: [0.18, h, 0.18], rotY: 0 });
      frame.push({ pos: [0, h, 0], scale: [long + 0.18, 0.22, 0.2], rotY: 0 });
    } else {
      for (const z of [-short / 2 + 0.06, short / 2 - 0.06]) edges.push({ pos: [0, 0.012, z], scale: [long, 0.006, 0.12], rotY: 0 });
      if (l.kind === 'walkway') {
        for (let x = -long / 2 + 0.6; x < long / 2 - 0.3; x += 1.1) white.push({ pos: [x, 0.013, 0], scale: [0.5, 0.006, short * 0.6], rotY: 0 });
      } else {
        // Two-way arrows: a shaft and two angled strokes.
        for (let x = -long / 2 + 3, dir = 1; x < long / 2 - 2; x += 6, dir = -dir) {
          const s = Math.min(0.5, short * 0.16);
          white.push({ pos: [x, 0.013, 0], scale: [1.5, 0.006, 0.12], rotY: 0 });
          for (const a of [1, -1]) white.push({ pos: [x + dir * (0.75 - s * 0.35), 0.013, a * s * 0.35], scale: [s, 0.006, 0.12], rotY: a * dir * Math.PI / 4 });
        }
      }
    }
    return { edges, white, frame };
  }, [l.kind, long, short, height]);
  return (
    <group position={[l.cx, 0, l.cz]} rotation={[0, l.rotY + (l.w >= l.d ? 0 : Math.PI / 2), 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} receiveShadow>
        <planeGeometry args={[long, short]} />
        <meshStandardMaterial color={LANE_FILL[l.kind]} roughness={0.8} transparent opacity={0.75} depthWrite={false} />
      </mesh>
      <BoxInstances items={parts.edges} color={l.kind === 'walkway' ? '#16a34a' : l.kind === 'door' ? '#ffffff' : COLORS.line}
        map={l.kind === 'door' ? hazard : null} tile={[2.5, 2.5]} roughness={0.6} receiveShadow />
      <BoxInstances items={parts.white} color="#ffffff" roughness={0.6} receiveShadow />
      {portal && <BoxInstances items={parts.frame} color="#ffffff" map={hazard} tile={[2.5, 2.5]} roughness={0.5} />}
    </group>
  );
}
