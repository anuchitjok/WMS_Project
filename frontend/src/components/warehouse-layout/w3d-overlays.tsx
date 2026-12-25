'use client';

// Controls drawn on top of the 3D canvas: camera presets, display menu, camera
// buttons, minimap, colour legend. UI only — they talk to the scene through SceneApi.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Box, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Plus, Minus, RotateCcw, Maximize, Minimize,
  Maximize2, Minimize2, Crosshair, Expand, Columns3, Grid2x2, PanelTop, Loader2, Activity, BarChart3, Clock, Eye,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n';
import {
  type EnvMode, type Scene3D, type ViewMode, type Band, type SlotState3D,
  rackCorners, STATE_3D, STATE_ORDER, FILL_BANDS, AGE_BANDS, NO_AGE_COLOR, PALLET_COLOR,
} from './scene-geometry';
import { ENV_MODES } from './w3d-panels';
import type { SceneApi, CameraInfo, CameraPreset } from './scene-3d';

const card = 'rounded-xl border border-card bg-card/95 shadow-md ring-1 ring-border';
const iconBtn = 'grid place-items-center text-foreground-secondary hover:text-primary hover:bg-accent transition-colors disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-foreground-secondary';

// ─── Camera presets (top-left) ────────────────────────────────────────────────

const PRESETS: { id: CameraPreset; icon: React.ElementType }[] = [
  { id: 'iso', icon: Box },
  { id: 'top', icon: Grid2x2 },
  { id: 'front', icon: PanelTop },
];

export function CameraPresets({ active, onPick, top = 12, right = 12, children }: {
  active: CameraPreset | null; onPick: (p: CameraPreset) => void;
  /** Distance from the top of the stage (px): below the floating filter bar when it is in the scene. */
  top?: number;
  /** Kept free on the right (px): camera buttons and floating panel. */
  right?: number;
  children?: ReactNode;
}) {
  const { m } = useT();
  const C = m.layout3d.w3d.camera;
  return (
    <div className="pointer-events-none absolute left-3 z-40 flex flex-wrap items-start gap-1.5 [&>*]:pointer-events-auto" style={{ top, right }}>
        {PRESETS.map((p) => (
          <button key={p.id} type="button" onClick={() => onPick(p.id)} aria-pressed={active === p.id} aria-label={C[p.id]} title={C[p.id]}
            className={cn('inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-sm font-medium shadow-md ring-1 transition-colors sm:px-3',
              active === p.id ? 'bg-primary text-white ring-ring' : 'bg-card/95 text-foreground-secondary ring-border hover:bg-card')}>
            {/* Phones: icon only, so the presets stay on one row (the overlays below assume one row). */}
            <p.icon className="h-4 w-4" /> <span className="hidden sm:inline">{C[p.id]}</span>
          </button>
        ))}
      {children}
    </div>
  );
}

/** What is drawn: building, roof, names, goods. One button, so the stage stays clear. */
export function DisplayMenu({ mode, onMode, roof, onRoof, labels, onLabels, goods, onGoods }: {
  mode: EnvMode; onMode: (m: EnvMode) => void;
  /** null = no roof to show here. */
  roof: boolean; onRoof: ((v: boolean) => void) | null;
  labels: boolean; onLabels: (v: boolean) => void;
  /** null = goods carry the colours in this mode, so they stay on. */
  goods: boolean; onGoods: ((v: boolean) => void) | null;
}) {
  const W = useT().m.layout3d.w3d, D = W.display;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    // Before the page's own Esc, which closes the details panel.
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  const check = (label: string, on: boolean, set: ((v: boolean) => void) | null, hint?: string) => (
    <label className={cn('flex min-h-8 items-center gap-2 text-sm', set ? 'cursor-pointer text-foreground-secondary' : 'text-muted-foreground')} title={set ? undefined : hint}>
      <input type="checkbox" checked={on} disabled={!set} onChange={(e) => set?.(e.target.checked)} className="h-4 w-4 accent-primary" /> {label}
    </label>
  );
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={D.title} title={D.title}
        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-card/95 px-2.5 text-sm font-medium text-foreground-secondary shadow-md ring-1 ring-border hover:bg-card sm:px-3">
        <Eye className="h-4 w-4" /> <span className="hidden sm:inline">{D.title}</span>
      </button>
      {open && (
        <div className="absolute left-0 top-full mt-1.5 w-56 rounded-xl border border-border bg-card p-3 shadow-lg">
          <fieldset>
            <legend className="text-xs text-muted-foreground">{D.building}</legend>
            {ENV_MODES.map((x) => (
              <label key={x.id} className="flex min-h-8 cursor-pointer items-center gap-2 text-sm text-foreground-secondary">
                <input type="radio" name="w3d-building" checked={mode === x.id} onChange={() => onMode(x.id)} className="h-4 w-4 accent-primary" /> {W.viewMode[x.id]}
              </label>
            ))}
          </fieldset>
          <div className="mt-2 border-t border-border pt-2">
            {onRoof && check(W.viewMode.roof, roof, onRoof)}
            {check(D.labels, labels, onLabels)}
            {check(D.boxes, goods, onGoods, D.boxesHint)}
            {!onGoods && <p className="text-xs text-muted-foreground">{D.boxesHint}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Camera buttons (top-right) ───────────────────────────────────────────────

export function ViewControls({ api, onReset, onFocusRack, hasSlot, fullscreen, onFullscreen, top = 12, right = 12, touch = false }: {
  api: React.RefObject<SceneApi | null>;
  /** Start view; also leaves any rack / zone focus. */
  onReset: () => void;
  /** Glide to the rack in focus (or the rack of the picked slot); null = none picked. */
  onFocusRack: (() => void) | null;
  hasSlot: boolean;
  fullscreen: boolean;
  /** null = not available (while editing: its dialogs open outside the stage). */
  onFullscreen: (() => void) | null;
  /** Distance from the top and right of the stage (px). */
  top?: number; right?: number;
  /** Phones: fingers turn and zoom the view, so those buttons are left out. */
  touch?: boolean;
}) {
  const { m } = useT();
  const C = m.layout3d.controls, W = m.layout3d.w3d.camera;
  const STEP = Math.PI / 12;
  const b = (label: string, onClick: () => void, icon: ReactNode, disabled = false) => (
    <button type="button" className={cn(iconBtn, 'h-9 w-9')} onClick={onClick} aria-label={label} title={label} disabled={disabled}>{icon}</button>
  );
  return (
    <div className="absolute z-30 flex flex-col items-center gap-2 transition-[right] motion-reduce:transition-none" style={{ top, right }}>
      {!touch && <>
      <div className={cn('relative h-[76px] w-[76px] !rounded-full', card)} role="group" aria-label={C.rotateView}>
        <button type="button" className={cn(iconBtn, 'absolute left-1/2 top-1 h-6 w-6 -translate-x-1/2 rounded-full')} onClick={() => api.current?.rotate(0, -STEP)} aria-label={C.tiltUp} title={C.tiltUp}><ChevronUp className="h-4 w-4" /></button>
        <button type="button" className={cn(iconBtn, 'absolute bottom-1 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full')} onClick={() => api.current?.rotate(0, STEP)} aria-label={C.tiltDown} title={C.tiltDown}><ChevronDown className="h-4 w-4" /></button>
        <button type="button" className={cn(iconBtn, 'absolute left-1 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full')} onClick={() => api.current?.rotate(-STEP, 0)} aria-label={C.rotateLeft} title={C.rotateLeft}><ChevronLeft className="h-4 w-4" /></button>
        <button type="button" className={cn(iconBtn, 'absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full')} onClick={() => api.current?.rotate(STEP, 0)} aria-label={C.rotateRight} title={C.rotateRight}><ChevronRight className="h-4 w-4" /></button>
        <span className="absolute left-1/2 top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-border-strong" />
      </div>
      <div className={cn('flex flex-col overflow-hidden', card)}>
        {b(C.zoomIn, () => api.current?.zoom(0.75), <Plus className="h-4 w-4" />)}
        <span className="h-px bg-border" />
        {b(C.zoomOut, () => api.current?.zoom(1.33), <Minus className="h-4 w-4" />)}
      </div>
      </>}
      <div className={cn('flex flex-col overflow-hidden', card)}>
        {b(W.fit, () => api.current?.fit(), <Expand className="h-4 w-4" />)}
        <span className="h-px bg-border" />
        {b(W.focusRack, () => onFocusRack?.(), <Columns3 className="h-4 w-4" />, !onFocusRack)}
        <span className="h-px bg-border" />
        {b(W.focusSlot, () => api.current?.focusSelectedSlot(), <Crosshair className="h-4 w-4" />, !hasSlot)}
        <span className="h-px bg-border" />
        {b(W.reset, onReset, <RotateCcw className="h-4 w-4" />)}
        {onFullscreen && <span className="h-px bg-border" />}
        {onFullscreen && b(fullscreen ? W.exitFullscreen : W.fullscreen, onFullscreen, fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />)}
      </div>
    </div>
  );
}

// ─── Minimap (bottom-left) ────────────────────────────────────────────────────

export function Minimap({ scene, active, camera, selected, expanded, onToggle, onPick }: {
  scene: Scene3D; active: Set<string> | null; camera: CameraInfo | null;
  selected: [number, number] | null;
  expanded: boolean; onToggle: () => void; onPick: (x: number, z: number) => void;
}) {
  const { m: msg } = useT();
  const C = msg.layout3d.controls;
  const svgRef = useRef<SVGSVGElement>(null);
  const b = scene.bounds;
  const mg = 2.5;
  // The whole floor when its size is known, otherwise whatever is on it.
  const f = scene.floor, on = [b, ...scene.areas, ...scene.lanes, ...(f.real ? [{ minX: f.cx - f.w / 2, maxX: f.cx + f.w / 2, minZ: f.cz - f.d / 2, maxZ: f.cz + f.d / 2 }] : [])];
  const minX = Math.min(...on.map((a) => a.minX)), maxX = Math.max(...on.map((a) => a.maxX));
  const minZ = Math.min(...on.map((a) => a.minZ)), maxZ = Math.max(...on.map((a) => a.maxZ));
  const vb = { x: minX - mg, y: minZ - mg, w: maxX - minX + mg * 2, h: maxZ - minZ + mg * 2 };
  const unit = Math.max(vb.w, vb.h) / 60;

  function click(e: React.MouseEvent<SVGSVGElement>) {
    const ctm = svgRef.current?.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    onPick(p.x, p.y);
  }

  let cam: ReactNode = null;
  if (camera) {
    const dx = camera.x - camera.tx, dz = camera.z - camera.tz;
    const len = Math.hypot(dx, dz) || 1;
    const l = Math.min(len, unit * 9);
    const ang = Math.atan2(-dz, -dx), spread = 0.45;
    const ox = camera.tx + (dx / len) * l, oz = camera.tz + (dz / len) * l;
    const r = l * 1.1;
    cam = (
      <g pointerEvents="none">
        <polygon points={`${ox},${oz} ${ox + Math.cos(ang - spread) * r},${oz + Math.sin(ang - spread) * r} ${ox + Math.cos(ang + spread) * r},${oz + Math.sin(ang + spread) * r}`}
          fill="#16a34a" opacity={0.18} />
        <circle cx={camera.tx} cy={camera.tz} r={unit * 1.3} fill="#16a34a" stroke="#fff" strokeWidth={unit * 0.5} />
      </g>
    );
  }

  return (
    <div className={cn('absolute bottom-3 left-3 z-30 p-1.5', card)}>
      <svg ref={svgRef} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet"
        className={cn('block cursor-crosshair rounded-lg bg-background transition-[width,height]', expanded ? 'h-44 w-60 sm:h-56 sm:w-80' : 'h-24 w-32 sm:h-28 sm:w-40')}
        onClick={click} role="img" aria-label={C.minimapAria}>
        {f.real && (f.outline
          ? <polygon points={f.outline.map(([x, z]) => `${x},${z}`).join(' ')} fill="#fff" stroke="#64748b" strokeWidth={unit * 0.4} />
          : <rect x={f.cx - f.w / 2} y={f.cz - f.d / 2} width={f.w} height={f.d} fill="#fff" stroke="#64748b" strokeWidth={unit * 0.4} />)}
        {scene.lanes.map((l) => <rect key={l.id} x={l.minX} y={l.minZ} width={l.maxX - l.minX} height={l.maxZ - l.minZ} fill={l.kind === 'door' ? '#facc15' : '#e2e8f0'} />)}
        {scene.areas.map((a) => (
          <rect key={a.id} x={a.minX} y={a.minZ} width={a.maxX - a.minX} height={a.maxZ - a.minZ}
            fill="#fefce8" stroke="#eab308" strokeWidth={unit * 0.25} strokeDasharray={`${unit} ${unit * 0.7}`} />
        ))}
        {scene.zones.map((z) => (
          <rect key={z.zone} x={z.minX} y={z.minZ} width={z.maxX - z.minX} height={z.maxZ - z.minZ}
            fill="#f1f5f9" stroke="#94a3b8" strokeWidth={unit * 0.25} strokeDasharray={`${unit} ${unit * 0.7}`} />
        ))}
        {scene.racks.map((p) => {
          const on = !active || active.has(p.rack.id);
          return (
            <polygon key={p.rack.id} points={rackCorners(p).map(([x, z]) => `${x},${z}`).join(' ')}
              fill={!on ? '#e2e8f0' : p.kind === 'floor' ? '#fef08a' : '#bfdbfe'} stroke={!on ? '#cbd5e1' : p.kind === 'floor' ? '#ca8a04' : '#1d4ed8'} strokeWidth={unit * 0.3} />
          );
        })}
        {selected && <circle cx={selected[0]} cy={selected[1]} r={unit * 1.4} fill="#22d3ee" stroke="#fff" strokeWidth={unit * 0.5} pointerEvents="none" />}
        {cam}
      </svg>
      <button type="button" onClick={onToggle} aria-label={expanded ? C.shrinkMinimap : C.expandMinimap}
        className="absolute bottom-2.5 right-2.5 grid h-6 w-6 place-items-center rounded-md bg-card/95 text-muted-foreground shadow-sm ring-1 ring-border hover:text-primary">
        {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

// ─── Legend + colour-by switch (bottom-right) ─────────────────────────────────

const MODES: { id: ViewMode; icon: React.ElementType }[] = [
  { id: 'status', icon: Activity },
  { id: 'fill', icon: BarChart3 },
  { id: 'age', icon: Clock },
];

function Swatch({ color, label, count }: { color: string; label: string; count?: number }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-foreground-secondary">
      <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full ring-1 ring-black/10" style={{ background: color }} />{label}
      {count != null && <span className="tabular-nums text-muted-foreground">{count.toLocaleString()}</span>}
    </span>
  );
}

export function Legend({ mode, onMode, counts, ageState, onRetryAge, reservedState, reservedPartial, onRetryReserved, right = 12, left = 12 }: {
  mode: ViewMode; onMode: (m: ViewMode) => void;
  counts: Record<SlotState3D, number>;
  ageState: 'idle' | 'loading' | 'error' | 'ready';
  onRetryAge: () => void;
  /** Reserved stock (status mode): loading / error / no access are said in the legend, never guessed. */
  reservedState?: 'loading' | 'ready' | 'error' | 'denied';
  reservedPartial?: boolean;
  onRetryReserved?: () => void;
  /** Pixels taken by the floating panel on the right and the minimap on the left. */
  right?: number; left?: number;
}) {
  const { m } = useT();
  const L = m.layout3d.legend, W = m.layout3d.w3d;
  const B = m.layout3d.bands as Record<string, string>;
  let body: ReactNode;
  if (mode === 'status') {
    body = (
      <>
        {STATE_ORDER.map((k) => <Swatch key={k} color={STATE_3D[k].color} label={W.status[k]} count={counts[k]} />)}
        {reservedState === 'loading' && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> {L.reservedLoading}</span>
        )}
        {reservedState === 'error' && (
          <span className="flex items-center gap-2 text-xs text-danger-foreground">{L.reservedError}
            {onRetryReserved && <button type="button" onClick={onRetryReserved} className="font-medium underline">{L.retry}</button>}</span>
        )}
        {reservedState === 'denied' && <span className="text-xs text-muted-foreground">{L.reservedDenied}</span>}
        {reservedState === 'ready' && reservedPartial && <span className="text-xs text-warning-foreground">{L.reservedPartial}</span>}
      </>
    );
  } else if (mode === 'age' && ageState === 'loading') {
    body = <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {L.loadingAge}</span>;
  } else if (mode === 'age' && ageState === 'error') {
    body = <span className="flex items-center gap-2 text-xs text-danger-foreground">{L.ageError}<button type="button" onClick={onRetryAge} className="font-medium underline">{L.retry}</button></span>;
  } else {
    const bands: Band[] = mode === 'fill' ? FILL_BANDS : [...AGE_BANDS, { key: 'noDate', label: L.noDate, color: NO_AGE_COLOR }];
    body = [{ key: 'empty', label: L.empty, color: PALLET_COLOR }, ...bands, { key: 'blocked', label: W.status.blocked, color: STATE_3D.blocked.color }]
      .map((b) => <Swatch key={b.key} color={b.color} label={B[b.key] ?? b.label} />);
  }
  return (
    <div className={cn('absolute bottom-3 z-30 px-3 py-2 transition-[right] motion-reduce:transition-none', card)} style={{ right, maxWidth: `calc(100% - ${right + left}px)` }}>
      <div className="mb-1.5 flex items-center gap-2">
        <span className="text-xs text-muted-foreground">{W.colorBy}</span>
        <div className="inline-flex rounded-lg bg-muted p-0.5" role="radiogroup" aria-label={m.layout3d.modes.aria}>
          {MODES.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={mode === x.id} onClick={() => onMode(x.id)}
              className={cn('flex items-center gap-1 rounded-md px-2 py-0.5 text-xs transition-colors',
                mode === x.id ? 'bg-card font-medium text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground-secondary')}>
              <x.icon className="h-3.5 w-3.5" /> {m.layout3d.modes[x.id]}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">{body}</div>
    </div>
  );
}
