'use client';

// Editing racks inside the 3D view: grab and drag on the floor, and the gizmo of the
// picked rack (Move arrows, Rotate ring, Resize handles). Nothing is stored here —
// every finished gesture is handed to the editor (use-w3d-editor.ts) as one undo step.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { type PlacedRack, type Scene3D, rackToWorld } from './scene-geometry';
import { BoxInstances, footprintBand, noRaycast } from './scene-instances';
import { UNIT_BOX } from './scene-parts';
import { buildPickIndex, pickRay } from './pick';

export type GizmoMode = 'move' | 'rotate' | 'resize';

/** What the 3D view needs to let racks be edited (the editor owns the draft). */
export interface ArrangeProps {
  /** Racks that move together (the picked rack, or its whole zone). */
  selected: Set<string>;
  /** Racks off the floor, overlapping or on a keep-clear area (drawn red). */
  bad: Set<string>;
  /** Drag step (m). */
  snap: number;
  mode: GizmoMode;
  /** The picked rack has its own size (no Rack Type), so it can be resized here. */
  canResize: boolean;
  /** Changes are being saved: nothing can be dragged. */
  locked: boolean;
  /** Would the racks fit if shifted by (dx, dz)? Colours the ghost while dragging. */
  check: (ids: Set<string>, dx: number, dz: number) => boolean;
  /** A rack was pressed: returns the ids that move with it. */
  onPick: (rackId: string) => string[];
  /** Dropped: shift these racks by (dx, dz) metres. */
  onMove: (ids: string[], dx: number, dz: number) => void;
  /** Turned by this many quarter turns (clockwise from above, 1…3). */
  onTurn: (ids: string[], quarters: number) => void;
  /** New length / depth (m) and centre: the side opposite the handle stays put. */
  onResize: (id: string, length: number, depth: number, center: [number, number]) => void;
}

const DRAG_PX = 5;      // moved further than this = a drag, not a click
const MARGIN = 0.3;     // m round the rack footprint
const BAND = 0.22;      // outline width on the floor (m)
const MIN_SIDE = 0.3;   // m, smallest rack side a handle allows
const RESIZE_STEP = 0.1; // m
const GIZMO_PX = 92;    // on-screen length of an arrow
const FLOOR_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const BLUE = '#2563eb', RED = '#dc2626', IDLE = '#94a3b8';
const X_COLOR = '#ef4444', Z_COLOR = '#2563eb', TURN_COLOR = '#d97706', SIZE_COLOR = '#0891b2';

type Handle = { kind: 'free' } | { kind: 'x' } | { kind: 'z' } | { kind: 'turn' } | { kind: 'length' | 'depth'; side: 1 | -1 };
interface Drag { handle: Handle; ids: Set<string>; x0: number; z0: number; px: number; py: number; live: Live }
interface Live { ids: Set<string>; dx: number; dz: number; quarters: number; size: { length: number; depth: number; center: [number, number] } | null; ok: boolean }

interface CameraSwitch { enabled: boolean }

export function EditLayer({ scene, a }: { scene: Scene3D; a: ArrangeProps }) {
  const { racks, floor } = scene;
  const controls = useThree((s) => s.controls) as unknown as CameraSwitch | null;
  const invalidate = useThree((s) => s.invalidate);
  const drag = useRef<Drag | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const ground = (ray: THREE.Ray): [number, number] | null => (ray.intersectPlane(FLOOR_PLANE, hit) ? [hit.x, hit.z] : null);

  const picked = useMemo(() => racks.filter((p) => a.selected.has(p.rack.id)), [racks, a.selected]);
  const pivot = useMemo(() => middleOf(picked), [picked]);
  const single = picked.length === 1 ? picked[0] : null;

  // Release anywhere (even outside the canvas) ends the drag.
  const aRef = useRef(a);
  aRef.current = a;
  useEffect(() => {
    const end = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      setLive(null);
      if (controls) controls.enabled = true;
      document.body.style.cursor = '';
      invalidate();
      if (e.type === 'pointercancel') return;
      const far = Math.hypot(e.clientX - d.px, e.clientY - d.py) > DRAG_PX;
      const ids = [...d.ids], l = d.live;
      // A click on the ring turns the rack a quarter; a drag turns it as far as it was dragged.
      if (d.handle.kind === 'turn') { const q = far ? l.quarters : 1; if (q) aRef.current.onTurn(ids, q); return; }
      if (!far) return;
      if (l.size) aRef.current.onResize(ids[0], l.size.length, l.size.depth, l.size.center);
      else if (l.dx || l.dz) aRef.current.onMove(ids, l.dx, l.dz);
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => { window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); };
  }, [controls, invalidate]);
  // Leaving the editor mid-drag must not leave the camera switched off.
  useEffect(() => () => { if (controls) controls.enabled = true; document.body.style.cursor = ''; }, [controls]);

  const begin = (e: ThreeEvent<PointerEvent>, handle: Handle, ids: Set<string>) => {
    if (e.button !== 0 || a.locked) return;
    e.stopPropagation();
    const g = ground(e.ray);
    if (!g) return;
    if (controls) controls.enabled = false;
    const start: Live = { ids, dx: 0, dz: 0, quarters: 0, size: null, ok: true };
    drag.current = { handle, ids, x0: g[0], z0: g[1], px: e.clientX, py: e.clientY, live: start };
    setLive(start);
    document.body.style.cursor = 'grabbing';
    invalidate();
  };

  const move = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d) return;
    const g = ground(e.ray);
    if (!g) return;
    const snap = (v: number, step = a.snap) => Math.round(v / step) * step;
    const was = d.live, h = d.handle;
    let next: Live = was;
    if (h.kind === 'turn') {
      const angle = (x: number, z: number) => Math.atan2(z - pivot[1], x - pivot[0]);
      const quarters = ((Math.round((angle(g[0], g[1]) - angle(d.x0, d.z0)) / (Math.PI / 2)) % 4) + 4) % 4;
      if (quarters !== was.quarters) next = { ...was, quarters };
    } else if (h.kind === 'length' || h.kind === 'depth') {
      if (single) next = { ...was, size: resized(single, h, g[0] - d.x0, g[1] - d.z0) };
    } else {
      const dx = h.kind === 'z' ? 0 : snap(g[0] - d.x0), dz = h.kind === 'x' ? 0 : snap(g[1] - d.z0);
      if (dx !== was.dx || dz !== was.dz) next = { ...was, dx, dz, ok: a.check(d.ids, dx, dz) };
    }
    if (next === was) return;
    d.live = next;
    setLive(next);
    invalidate();
  };

  // Grab box: the whole rack volume, through the same hit test as the normal view (one object, not one mesh per rack).
  const index = useMemo(() => buildPickIndex({ racks, slots: [] }), [racks]);
  const grabRef = useRef<THREE.Object3D>(null);
  const grabRaycast = useMemo(() => (rc: THREE.Raycaster, out: THREE.Intersection[]) => {
    const { origin: o, direction: r } = rc.ray;
    const at = pickRay(index, [o.x, o.y, o.z], [r.x, r.y, r.z]);
    if (at && grabRef.current) out.push({ distance: at.distance, point: rc.ray.at(at.distance, new THREE.Vector3()), object: grabRef.current, index: at.rack });
  }, [index]);

  // Outlines on the floor round the footprint (a pad under the rack would be hidden by it).
  const bands = useMemo(() => ({
    sel: racks.filter((p) => a.selected.has(p.rack.id) && !a.bad.has(p.rack.id)).flatMap((p) => footprintBand(p, MARGIN, BAND)),
    bad: racks.filter((p) => a.bad.has(p.rack.id)).flatMap((p) => footprintBand(p, MARGIN, BAND)),
    idle: racks.filter((p) => !a.selected.has(p.rack.id) && !a.bad.has(p.rack.id)).flatMap((p) => footprintBand(p, MARGIN, BAND / 2)),
  }), [racks, a.selected, a.bad]);

  const ghosts = live && (live.dx || live.dz || live.quarters || live.size)
    ? racks.filter((p) => live.ids.has(p.rack.id)).map((p) => ghostOf(p, live, pivot)) : [];
  const span = Math.max(floor.w, floor.d) * 4 + 200;

  return (
    <group>
      <BoxInstances items={bands.idle} color={IDLE} opacity={0.5} />
      <BoxInstances items={bands.sel} color={BLUE} />
      <BoxInstances items={bands.bad} color={RED} />
      {/* Catches the pointer anywhere on the floor while dragging */}
      {live && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[floor.cx, 0, floor.cz]} onPointerMove={move}>
          <planeGeometry args={[span, span]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
      <object3D ref={grabRef} raycast={grabRaycast}
        onPointerDown={(e: ThreeEvent<PointerEvent>) => {
          if (e.button !== 0 || a.locked || e.index == null) return;
          begin(e, { kind: 'free' }, new Set(a.onPick(racks[e.index].rack.id)));
        }}
        onPointerOver={() => { if (!drag.current && !a.locked) document.body.style.cursor = 'grab'; }}
        onPointerOut={() => { if (!drag.current) document.body.style.cursor = ''; }} />
      {/* Ghost at the drop spot */}
      {ghosts.map((g, i) => (
        <mesh key={i} geometry={UNIT_BOX} position={[g.center[0], g.height / 2, g.center[1]]} rotation={[0, g.rotY, 0]}
          scale={[g.length, g.height, g.depth]} raycast={noRaycast} renderOrder={4}>
          <meshBasicMaterial color={live?.ok ? BLUE : RED} transparent opacity={0.35} depthWrite={false} />
        </mesh>
      ))}
      {picked.length > 0 && !a.locked && !live && (
        <Gizmo pivot={pivot} mode={a.mode} single={single} canResize={a.canResize}
          onDown={(h) => (e) => begin(e, h, new Set(a.selected))} />
      )}
    </group>
  );
}

const middleOf = (racks: PlacedRack[]): [number, number] => {
  if (!racks.length) return [0, 0];
  const xs = racks.map((p) => p.center[0]), zs = racks.map((p) => p.center[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]; // same middle as rotatePoses
};

/** Rack size after dragging a side handle by (dx, dz): that side moves, the opposite one stays. */
function resized(p: PlacedRack, h: { kind: 'length' | 'depth'; side: 1 | -1 }, dx: number, dz: number) {
  const c = Math.cos(p.rotY), s = Math.sin(p.rotY);
  const along = h.kind === 'length' ? dx * c - dz * s : dx * s + dz * c; // floor → rack-local
  const was = h.kind === 'length' ? p.length : p.depth;
  const now = Math.max(MIN_SIDE, Math.round((was + along * h.side) / RESIZE_STEP) * RESIZE_STEP);
  const push = ((now - was) / 2) * h.side;
  return {
    length: h.kind === 'length' ? now : p.length, depth: h.kind === 'depth' ? now : p.depth,
    center: rackToWorld(p, h.kind === 'length' ? push : 0, h.kind === 'depth' ? push : 0),
  };
}

function ghostOf(p: PlacedRack, l: Live, pivot: [number, number]) {
  if (l.size) return { ...l.size, height: p.height, rotY: p.rotY };
  let dx = p.center[0] - pivot[0], dz = p.center[1] - pivot[1];
  for (let i = 0; i < l.quarters; i++) [dx, dz] = [-dz, dx];
  return {
    center: [pivot[0] + dx + l.dx, pivot[1] + dz + l.dz] as [number, number],
    length: p.length, depth: p.depth, height: p.height, rotY: p.rotY - (l.quarters * Math.PI) / 2,
  };
}

// ─── Gizmo ─────────────────────────────────────────────────────────────────────

const SHAFT = new THREE.CylinderGeometry(0.018, 0.018, 0.8, 10).rotateZ(-Math.PI / 2).translate(0.4, 0, 0);
const HEAD = new THREE.ConeGeometry(0.06, 0.2, 16).rotateZ(-Math.PI / 2).translate(0.9, 0, 0);
const GRIP = new THREE.BoxGeometry(1.05, 0.22, 0.22).translate(0.5, 0, 0); // invisible, easier to hit (also by finger)
const RING = new THREE.TorusGeometry(0.85, 0.022, 10, 64).rotateX(Math.PI / 2);
const RING_GRIP = new THREE.TorusGeometry(0.85, 0.12, 6, 40).rotateX(Math.PI / 2);
const KNOB = new THREE.BoxGeometry(0.17, 0.17, 0.17);
const KNOB_GRIP = new THREE.BoxGeometry(0.34, 0.34, 0.34);

/** Handles win over the rack behind them, whatever the real distance. */
function nearRaycast(this: THREE.Mesh, rc: THREE.Raycaster, out: THREE.Intersection[]) {
  const n = out.length;
  THREE.Mesh.prototype.raycast.call(this, rc, out);
  for (let i = n; i < out.length; i++) out[i].distance *= 1e-3;
}

function Gizmo({ pivot, mode, single, canResize, onDown }: {
  pivot: [number, number]; mode: GizmoMode; single: PlacedRack | null; canResize: boolean;
  onDown: (h: Handle) => (e: ThreeEvent<PointerEvent>) => void;
}) {
  if (mode === 'resize') {
    if (!single || !canResize) return null;
    const sides: { h: Handle; x: number; z: number }[] = [
      { h: { kind: 'length', side: 1 }, x: single.length / 2 + MARGIN, z: 0 }, { h: { kind: 'length', side: -1 }, x: -single.length / 2 - MARGIN, z: 0 },
      { h: { kind: 'depth', side: 1 }, x: 0, z: single.depth / 2 + MARGIN }, { h: { kind: 'depth', side: -1 }, x: 0, z: -single.depth / 2 - MARGIN },
    ];
    return <>{sides.map((s, i) => {
      const [x, z] = rackToWorld(single, s.x, s.z);
      return <ScreenSize key={i} at={[x, 0.15, z]} rotY={single.rotY}><Part shape={KNOB} grip={KNOB_GRIP} color={SIZE_COLOR} onDown={onDown(s.h)} /></ScreenSize>;
    })}</>;
  }
  // Above the rack, so the handles never sink into the stock.
  const y = single ? single.height + 0.25 : 0.4;
  return (
    <ScreenSize at={[pivot[0], y, pivot[1]]}>
      {mode === 'rotate' ? <Part shape={RING} grip={RING_GRIP} color={TURN_COLOR} onDown={onDown({ kind: 'turn' })} /> : (
        <>
          <Arrow color={X_COLOR} rotY={0} onDown={onDown({ kind: 'x' })} />
          <Arrow color={X_COLOR} rotY={Math.PI} onDown={onDown({ kind: 'x' })} />
          <Arrow color={Z_COLOR} rotY={-Math.PI / 2} onDown={onDown({ kind: 'z' })} />
          <Arrow color={Z_COLOR} rotY={Math.PI / 2} onDown={onDown({ kind: 'z' })} />
        </>
      )}
    </ScreenSize>
  );
}

function Arrow({ color, rotY, onDown }: { color: string; rotY: number; onDown: (e: ThreeEvent<PointerEvent>) => void }) {
  return (
    <group rotation={[0, rotY, 0]}>
      <mesh geometry={HEAD} raycast={noRaycast} renderOrder={11}><meshBasicMaterial color={color} depthTest={false} transparent toneMapped={false} /></mesh>
      <Part shape={SHAFT} grip={GRIP} color={color} onDown={onDown} />
    </group>
  );
}

function Part({ shape, grip, color, onDown }: { shape: THREE.BufferGeometry; grip: THREE.BufferGeometry; color: string; onDown: (e: ThreeEvent<PointerEvent>) => void }) {
  const [on, setOn] = useState(false);
  return (
    <>
      <mesh geometry={shape} raycast={noRaycast} renderOrder={11}>
        <meshBasicMaterial color={on ? '#facc15' : color} depthTest={false} transparent toneMapped={false} />
      </mesh>
      <mesh geometry={grip} raycast={nearRaycast} onPointerDown={onDown}
        onPointerOver={(e) => { e.stopPropagation(); setOn(true); document.body.style.cursor = 'grab'; }}
        onPointerOut={() => { setOn(false); document.body.style.cursor = ''; }}>
        <meshBasicMaterial transparent opacity={0} depthWrite={false} depthTest={false} />
      </mesh>
    </>
  );
}

/** Children keep the same size on screen at every zoom. */
function ScreenSize({ at, rotY = 0, children }: { at: [number, number, number]; rotY?: number; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ camera, size }) => {
    const g = ref.current;
    if (!g) return;
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 42;
    const pxPerM = size.height / (2 * camera.position.distanceTo(g.position) * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
    g.scale.setScalar(GIZMO_PX / Math.max(pxPerM, 1e-3));
  }, -1);
  return <group ref={ref} position={at} rotation={[0, rotY, 0]}>{children}</group>;
}
