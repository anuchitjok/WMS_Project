'use client';

// Warehouse Operations — 3D view tab (control-tower layout).
//
//   header bar (warehouse · system status · last refresh · view mode) → search & filters
//   → 3D scene | panel for what is picked → 6 KPI cards → tasks → bottom summary
//
// Read-only, except the layout editor (use-w3d-editor.ts, admins and warehouse
// managers). Every figure comes from real data through existing APIs:
//   • warehouse tree from the page (/warehouse: racks, slots, placement counts)
//   • rack positions + operational areas from the 2D floor plan (/warehouse-layout/:id)
//   • slot contents from /warehouse/slots/:id/detail (same call as Racks & slots)
//   • SKU / serial search and Related from /inventory?search= (existing stock search)
//   • stock age from /warehouse/:id/slot-stock-age (oldest receivedDate per slot)
//   • History from /inventory/:id/detail-full (audit log of the newest stock row)
//   • header + KPI row (PR8 Phase 1): see use-tower-data.ts — Slots Used / Empty Slots
//     use the same whMetrics() as the page's KPI strip and the Racks & slots tab
//
// Split: w3d-editor.tsx (editor UI), w3d-panels.tsx (UI around the scene), w3d-overlays.tsx (UI on the scene),
// use-w3d-data.ts (data), scene-geometry.ts (pure layout), scene-3d.tsx (WebGL).

import { Component, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode, type RefObject } from 'react';
import dynamic from 'next/dynamic';
import { Box, AlertTriangle, Loader2, Info, PencilRuler, Eye, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DiscardChangesDialog } from '@/components/ui/discard-changes-dialog';
import { toast } from 'sonner';
import { layoutApi, localizeError } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';
import { Skeleton } from '@/components/ui/skeleton';
import { useRealtime } from '@/hooks/use-realtime';
import { useT } from '@/i18n';
import { type WarehouseData, type RackData, type SlotData, slotItems, slotUtil, whMetrics, withRate, isOccupied } from './occupancy';
import {
  type ViewMode, type EnvMode, type SlotState3D,
  buildScene, slotState3D, slotColor, zoneOf, ageDays, fillBucket, NO_ZONE,
} from './scene-geometry';
import type { SceneApi, CameraInfo, CameraPreset } from './scene-3d';
import { useW3dEditor } from './use-w3d-editor';
import { AddRackDialog, AutoLayoutDialog, DeleteRackDialog, EditorBar, EditorPanel, SaveLayoutDialog } from './w3d-editor';
import { useLayoutPlan, useStockAge, useSlotDetail, useStockHistory, useRelatedStock, useReservedStock, type LayoutPlan, type ReservedSlot } from './use-w3d-data';
import {
  ALL, NO_FILTERS, PopupContainer, type Filters, type DetailTab,
  FilterBar, LocationDetails, BottomSummary, WarehouseOverview, summarizeSlot,
} from './w3d-panels';
import { TowerHeader, TowerKpis } from './w3d-tower';
import { RackPanel } from './w3d-rack-panel';
import { TaskPanel, PICK_STAGE, lineLeft, type TaskTab } from './w3d-tasks';
import type { TaskLine } from './use-tower-data';
import { pickRoute } from './pick-route';
import { useTowerData } from './use-tower-data';
import { SetupHealthCard } from './setup-health-card';
import { setupHealth } from './setup-health';
import { CameraPresets, ViewControls, Minimap, Legend } from './w3d-overlays';

const WarehouseScene3D = dynamic(() => import('./scene-3d'), {
  ssr: false,
  loading: () => <SceneLoading />,
});

function SceneLoading() {
  const { m } = useT();
  return (
    <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">
      <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> {m.layout3d.view.loading}</span>
    </div>
  );
}

// ─── WebGL guard ───────────────────────────────────────────────────────────────

let webgl: boolean | null = null; // asked once per page: browsers allow only a few live contexts
function webglAvailable() {
  if (webgl != null) return webgl;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    webgl = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { webgl = false; }
  return webgl;
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <NoWebGL /> : this.props.children; }
}

function NoWebGL() {
  const { m } = useT();
  return (
    <div className="absolute inset-0 grid place-items-center p-6 text-center">
      <div>
        <AlertTriangle className="mx-auto h-8 w-8 text-warning-foreground" />
        <p className="mt-2 text-sm font-medium text-foreground-secondary">{m.layout3d.view.noWebglTitle}</p>
        <p className="mt-1 text-xs text-muted-foreground">{m.layout3d.view.noWebglBody}</p>
      </div>
    </div>
  );
}

// ─── Selected-slot tag (inside the 3D view) ───────────────────────────────────

function SlotTag({ slot }: { slot: SlotData }) {
  const { m } = useT();
  return (
    <div className="whitespace-nowrap rounded-lg bg-info px-3 py-1.5 text-center text-white shadow-lg shadow-info/30">
      <p className="font-mono text-sm font-semibold leading-tight">{slot.code}</p>
      <p className="text-xs leading-tight text-white/85">{m.layout3d.w3d.status[slotState3D(slot)]} · {slotUtil(slot)}%</p>
    </div>
  );
}

/** Same roles as Floor Plan and rack editing (backend WRITE_ROLES); the API checks them again. */
const EDIT_ROLES = ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER'];

/** Copy of the warehouse with each slot's reserved stock (3D only; the tree itself is untouched). */
function withReserved(wh: WarehouseData | null, bySlot: Map<string, ReservedSlot> | null): WarehouseData | null {
  if (!wh || !bySlot?.size) return wh;
  return {
    ...wh,
    racks: wh.racks.map((r) => ({
      ...r,
      slots: (r.slots ?? []).map((s) => {
        const x = bySlot.get(s.id);
        return x ? { ...s, reservedRows: x.rows, reservedQty: x.qty } : s;
      }),
    })),
  };
}

// ─── Main ──────────────────────────────────────────────────────────────────────

export function Warehouse3D({ warehouses, wh: whTree, onSelectWarehouse, loading, onReload, onViewStock, previewPlan, onExitPreview, dirtyRef }: {
  warehouses: WarehouseData[];
  wh: WarehouseData | null;
  onSelectWarehouse: (id: string) => void;
  loading: boolean;
  onReload: () => void | Promise<void>;
  onViewStock: (slotId: string) => void;
  /** RQ13: a plan being drawn in the 2D editor, shown here before it is saved. */
  previewPlan?: LayoutPlan | null;
  onExitPreview?: () => void;
  /** Set while there are unsaved layout changes, so the page can ask before leaving this tab. */
  dirtyRef?: RefObject<boolean>;
}) {
  const { m, t } = useT();
  const V = m.layout3d.view, W = m.layout3d.w3d;
  const warehouseId = whTree?.id ?? '';
  const { plan: savedPlan, setPlan } = useLayoutPlan(warehouseId);
  // RQ13: while previewing, the scene is built from the unsaved drawing instead
  // of the stored one. Nothing here writes — the preview is read-only by nature.
  const plan = previewPlan ?? savedPlan;
  const objects = plan ? plan.objects : null;
  const age = useStockAge(warehouseId);
  const tower = useTowerData(warehouseId);
  const reserved = useReservedStock(warehouseId);
  const wh = useMemo(() => withReserved(whTree, reserved.bySlot), [whTree, reserved.bySlot]);

  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [colorMode, setColorMode] = useState<ViewMode>('status');
  const [envMode, setEnvMode] = useState<EnvMode>('full');
  const [roof, setRoof] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [tab, setTab] = useState<DetailTab>('stock');
  // Camera position for the minimap only (see cameraStore): moving the camera must not re-render the page.
  const [camStore] = useState(cameraStore);
  const [preset, setPreset] = useState<CameraPreset | null>('iso');
  const [miniOpen, setMiniOpen] = useState(false);
  const [gl, setGl] = useState<boolean | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [hideBoxes, setHideBoxes] = useState(false);
  const [taskTab, setTaskTab] = useState<TaskTab>('now');
  // PR8 Phase 4: the task whose lines are shown (its slots still to pick light up in 3D).
  const [pickTaskId, setPickTaskId] = useState<string | null>(null);
  // Layout editor
  const role = useAuthStore((x) => x.user?.role);
  const canEdit = !!role && EDIT_ROLES.includes(role) && !previewPlan;
  const [dialog, setDialog] = useState<'save' | 'add' | 'auto' | 'discard' | null>(null);
  const [toDelete, setToDelete] = useState<RackData | null>(null);
  const [resetting, setResetting] = useState(false);
  const api = useRef<SceneApi | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageW, setStageW] = useState(0);
  const [barH, setBarH] = useState(0);
  // Wide stage: the filter bar floats over the top of the 3D scene (one-screen layout).
  const barInScene = stageW > 760;


  useEffect(() => { setGl(webglAvailable()); }, []);
  useEffect(() => {
    const on = () => setFullscreen(document.fullscreenElement === stageRef.current && !!stageRef.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  // One refresh signal for everything on this tab: server events, a 60 s poll while
  // the browser tab is visible, and coming back to the tab (debounced together).
  // No duplicates: skipped while a refresh is still running or within 3 s of the last one.
  const { reload: reloadAge } = age, { reload: reloadTower } = tower, { reload: reloadReserved } = reserved;
  const lastRefresh = useRef(0);
  const refreshing = useRef(false);
  const refreshAll = useCallback(() => {
    const now = Date.now();
    if (refreshing.current || now - lastRefresh.current < 3_000) return;
    lastRefresh.current = now;
    refreshing.current = true;
    reloadAge();
    void Promise.allSettled([onReload(), reloadTower(), reloadReserved()]).finally(() => { refreshing.current = false; });
  }, [onReload, reloadAge, reloadTower, reloadReserved]);
  useRealtime(['inventory:update', 'request:update'], refreshAll, { enabled: !!warehouseId });

  // The saved layout; while editing, `scene` shows the unsaved draft instead.
  const savedScene = useMemo(() => buildScene(wh, plan?.objects ?? [], plan?.layout ?? null), [wh, plan]);
  const ed = useW3dEditor({ wh, plan, setPlan, savedScene, onReload });
  const scene = ed.scene;
  const goToEditRack = useCallback((rackId: string) => {
    ed.pick(rackId);
    setPreset(null);
    api.current?.focusRack(rackId);
  }, [ed]);
  useEffect(() => {
    if (dirtyRef) dirtyRef.current = ed.on && ed.dirty;
    if (!ed.on || !ed.dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [ed.on, ed.dirty, dirtyRef]);
  useEffect(() => () => { if (dirtyRef) dirtyRef.current = false; }, [dirtyRef]);
  // Editor keys: undo / redo, arrows nudge by one step, R turns, Esc lets go of the rack.
  const edRef = useRef(ed);
  edRef.current = ed;
  const editorKeys = ed.on && !ed.saving && !dialog && !toDelete;
  useEffect(() => {
    if (!editorKeys) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('input, select, textarea, [contenteditable=true], [role=dialog]')) return;
      const x = edRef.current, k = e.key.toLowerCase();
      const act = (f: () => void) => { e.preventDefault(); f(); };
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z') act(e.shiftKey ? x.redo : x.undo);
        else if (k === 'y') act(x.redo);
        return;
      }
      if (e.altKey || !x.sel.length) return;
      const step: Record<string, [number, number]> = { arrowleft: [-x.snap, 0], arrowright: [x.snap, 0], arrowup: [0, -x.snap], arrowdown: [0, x.snap] };
      if (step[k]) act(() => x.move(x.sel, ...step[k]));
      else if (k === 'r') act(() => x.turn(x.sel, 1));
      else if (k === 'escape') act(() => x.select([]));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editorKeys]);
  const madeBy3d = useMemo(() => (plan?.objects ?? []).some((o) => {
    if (o.objectType !== 'RACK' || !o.rackId || !o.metadata) return false;
    try { return JSON.parse(o.metadata)?.source === '3d'; } catch { return false; }
  }), [plan]);

  // ── Pick task → slots (PR8 Phase 4) ──
  // Where a line's stock is now: its reserved stock row (live), else the location
  // saved on the line at allocation ("WH|RACK|SLOT"), else unknown.
  const slotByCode = useMemo(() => {
    const out = new Map<string, { id: string; code: string }>();
    for (const s of scene.slots) out.set(`${s.rack.code}|${s.slot.code}`, { id: s.slot.id, code: s.slot.code });
    return out;
  }, [scene]);
  const slotCodeById = useMemo(() => new Map(scene.slots.map((s) => [s.slot.id, s.slot.code])), [scene]);
  const slotOfStock = reserved.slotOfStock;
  const locate = useCallback((l: TaskLine) => {
    const sid = l.stockItemId ? slotOfStock?.get(l.stockItemId) : undefined;
    if (sid && slotCodeById.has(sid)) return { slotId: sid, code: slotCodeById.get(sid)! };
    const parts = (l.binLocation ?? '').split('|');
    if (parts.length >= 2) {
      const hit = slotByCode.get(`${parts[parts.length - 2]}|${parts[parts.length - 1]}`);
      if (hit) return { slotId: hit.id, code: hit.code };
    }
    return null;
  }, [slotOfStock, slotCodeById, slotByCode]);
  const pickTask = pickTaskId ? (tower.open.data ?? []).find((t) => t.id === pickTaskId) ?? null : null;
  // Lines still to pick, with their order line number.
  const lineSlots = useMemo(() => {
    if (!pickTask || !PICK_STAGE.has(pickTask.status)) return [];
    const out: { slotId: string; n: number }[] = [];
    (pickTask.items ?? []).forEach((l, i) => {
      const at = lineLeft(l) > 0 ? locate(l) : null;
      if (at) out.push({ slotId: at.slotId, n: i + 1 });
    });
    return out;
  }, [pickTask, locate]);
  // PR8 Phase 5: estimated walking route; stops are numbered in walking order.
  const route = useMemo(() => (lineSlots.length ? pickRoute(scene, lineSlots) : null), [scene, lineSlots]);
  const pickSlots = useMemo(() => (route ? route.stops.map((st) => ({ slotId: st.slotId, n: st.order })) : []), [route]);
  const stopOf = useMemo(() => (route ? new Map(route.stops.map((st) => [st.slotId, { order: st.order, reachable: !!st.at }])) : null), [route]);
  const routeDraw = useMemo(() => (route && route.path.length > 1 ? {
    path: route.path, start: route.start,
    startLabel: route.startKind === 'shipping' ? W.tasks.startShip : W.tasks.startEntrance,
  } : null), [route, W.tasks.startShip, W.tasks.startEntrance]);
  const pickSet = useMemo(() => (pickSlots.length ? new Set(pickSlots.map((p) => p.slotId)) : null), [pickSlots]);

  // Track the stage width whenever the stage mounts (it appears once loading is over and there are racks).
  const stageObs = useRef<ResizeObserver | null>(null);
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const stageCallbackRef = useCallback((el: HTMLDivElement | null) => {
    stageRef.current = el;
    setStageEl(el);
    stageObs.current?.disconnect();
    stageObs.current = null;
    if (!el) return;
    setStageW(el.clientWidth);
    if (typeof ResizeObserver !== 'undefined') {
      stageObs.current = new ResizeObserver(() => setStageW(el.clientWidth));
      stageObs.current.observe(el);
    }
  }, []);
  // Measure the floating bar whenever it mounts (it appears only once WebGL is confirmed).
  const barObs = useRef<ResizeObserver | null>(null);
  const barRef = useCallback((el: HTMLDivElement | null) => {
    barObs.current?.disconnect();
    barObs.current = null;
    if (!el) { setBarH(0); return; }
    setBarH(el.offsetHeight);
    if (typeof ResizeObserver !== 'undefined') {
      barObs.current = new ResizeObserver(() => setBarH(el.offsetHeight));
      barObs.current.observe(el);
    }
  }, []);
  const fromPlan = useMemo(() => {
    const ids = new Set((objects ?? []).filter((o) => o.objectType === 'RACK' && o.rackId).map((o) => o.rackId));
    return scene.racks.filter((p) => ids.has(p.rack.id)).length;
  }, [objects, scene]);

  const ageMap = useMemo(() => {
    const out = new Map<string, { days: number; oldest: string }>();
    const d = age.data;
    if (d) for (const s of d.slots) out.set(s.slotId, { days: ageDays(s.oldestReceivedDate, d.asOf), oldest: s.oldestReceivedDate });
    return out;
  }, [age.data]);

  const colors = useMemo(() => {
    const ageOf = (id: string) => ageMap.get(id)?.days ?? null;
    return scene.slots.map((s) => slotColor(s.slot, colorMode, ageOf));
  }, [scene, colorMode, ageMap]);

  // ── Filters ──
  const allRacks = useMemo(() => scene.racks.map((p) => p.rack), [scene]);
  const zones = useMemo(() => [...new Set(allRacks.map(zoneOf))].sort((a, b) => (a === NO_ZONE ? 1 : b === NO_ZONE ? -1 : a.localeCompare(b, undefined, { numeric: true }))), [allRacks]);
  const zoneRacks = useMemo(() => allRacks.filter((r) => filters.zone === ALL || zoneOf(r) === filters.zone)
    .slice().sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })), [allRacks, filters.zone]);

  const filtered = filters.zone !== ALL || filters.rackId !== ALL || filters.status !== ALL || filters.fill !== ALL;
  const matches = useCallback((s: SlotData, r: RackData) => (
    (filters.zone === ALL || zoneOf(r) === filters.zone)
    && (filters.rackId === ALL || r.id === filters.rackId)
    && (filters.status === ALL || slotState3D(s) === filters.status)
    && (filters.fill === ALL || fillBucket(s) === filters.fill)
  ), [filters]);

  // Per scene slot: in the filter or not (null = no filter).
  // A pick task on show replaces the filter: only its slots stay lit and the camera frames them.
  const slotOn = useMemo(() => (
    pickSet ? scene.slots.map((s) => pickSet.has(s.slot.id))
      : filtered ? scene.slots.map((s) => matches(s.slot, s.rack)) : null
  ), [pickSet, filtered, scene, matches]);
  // Racks that keep at least one slot in the filter (frame the camera on them).
  const active = useMemo(() => {
    if (!slotOn) return null;
    const set = new Set<string>();
    scene.slots.forEach((s, i) => { if (slotOn[i]) set.add(s.rack.id); });
    // A rack with no slots yet still shows when it is picked by zone/rack.
    if (!pickSet) for (const r of zoneRacks) if (!(r.slots ?? []).length && (filters.rackId === ALL || r.id === filters.rackId) && filters.status === ALL && filters.fill === ALL) set.add(r.id);
    return set;
  }, [slotOn, scene, zoneRacks, filters, pickSet]);

  const counts = useMemo(() => {
    const c: Record<SlotState3D, number> = { empty: 0, inUse: 0, full: 0, reserved: 0, blocked: 0 };
    scene.slots.forEach((s, i) => { if (!slotOn || slotOn[i]) c[s.state]++; });
    return c;
  }, [scene, slotOn]);
  const inFilter = counts.empty + counts.inUse + counts.full + counts.reserved + counts.blocked;

  const slotIndex = useMemo(() => {
    const out = new Map<string, { slot: SlotData; rack: RackData; i: number }>();
    scene.slots.forEach((s, i) => out.set(s.slot.id, { slot: s.slot, rack: s.rack, i }));
    return out;
  }, [scene]);
  const selected = selectedSlotId ? slotIndex.get(selectedSlotId) ?? null : null;
  const isOn = useCallback((slotId: string) => {
    const s = slotIndex.get(slotId);
    return !!s && (!slotOn || slotOn[s.i]);
  }, [slotIndex, slotOn]);

  // A slot outside the filter (or deleted by a refresh) is no longer selectable.
  // One rack in focus: clear it, so the rack panel shows (PR8 Phase 2).
  // A zone in focus: move the selection to the first slot with stock inside it
  // (none → clear), so the details panel follows the focus.
  useEffect(() => {
    if (!selectedSlotId || isOn(selectedSlotId)) return;
    const zoneFocus = filters.rackId === ALL && filters.zone !== ALL;
    const next = zoneFocus && slotOn ? scene.slots.find((s, i) => slotOn[i] && isOccupied(s.slot)) : undefined;
    setSelectedSlotId(next ? next.slot.id : null);
  }, [selectedSlotId, isOn, filters.rackId, filters.zone, slotOn, scene]);

  // ── Selected slot data ──
  const stamp = selected ? `${slotItems(selected.slot)}|${selected.slot.updatedAt ?? ''}` : '';
  const slotDetail = useSlotDetail(selectedSlotId, stamp);
  const summary = selected ? summarizeSlot(selected.slot, slotDetail.detail) : null;
  const history = useStockHistory(summary?.first?.id ?? null, tab === 'history');
  const related = useRelatedStock(warehouseId, summary?.skus[0] ?? null, selectedSlotId, tab === 'related',
    (id) => slotIndex.has(id));

  const selectRack = useCallback((id: string) => {
    const r = allRacks.find((x) => x.id === id);
    if (!r) return;
    setFilters((f) => ({ ...f, zone: f.zone !== ALL && zoneOf(r) !== f.zone ? zoneOf(r) : f.zone, rackId: id }));
    setPreset(null);
  }, [allRacks]);
  // Rack sign / setup card: focus the rack and show its panel (no slot picked).
  const openRack = useCallback((id: string) => {
    selectRack(id);
    setSelectedSlotId(null);
  }, [selectRack]);
  const focusedRack = filters.rackId !== ALL ? allRacks.find((r) => r.id === filters.rackId) ?? null : null;
  // Setup health: racks whose master data looks wrong get a red outline; a code in the card zooms to its rack.
  // Saved positions only: an unsaved drag must not change the setup card (the editor has its own checks).
  const flagged = useMemo(() => (wh && !ed.on ? setupHealth(wh, savedScene.placement).flagged : undefined), [wh, savedScene.placement, ed.on]);
  const focusRackFromCard = useCallback((id: string) => {
    openRack(id);
    stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [openRack]);
  // Clicking a slot in the scene selects it and focuses its rack: the other racks fade out.
  const selectSlot = useCallback((slotId: string) => {
    setSelectedSlotId(slotId);
    const hit = slotIndex.get(slotId);
    if (hit && filters.rackId !== hit.rack.id) selectRack(hit.rack.id);
  }, [slotIndex, filters.rackId, selectRack]);
  // Zone name on the floor: focus every rack in the zone (same as picking it in the Zone filter).
  const selectZone = useCallback((zone: string) => {
    setFilters((f) => ({ ...f, zone, rackId: ALL }));
    setPreset(null);
  }, []);

  // Search hit / Related / Focus: make sure the slot is in view, select it, glide in.
  const goToSlot = useCallback((slotId: string) => {
    const hit = slotIndex.get(slotId);
    if (!hit) return;
    if (!isOn(slotId)) setFilters(NO_FILTERS);
    setSelectedSlotId(slotId);
    setPreset(null);
    // After any filter change has re-framed the camera.
    setTimeout(() => api.current?.flyTo(slotId), 80);
  }, [slotIndex, isOn]);

  // Rack code from the search box: show that rack (out of any other filter) and glide to it.
  const searchRack = useCallback((id: string) => {
    if (!allRacks.some((r) => r.id === id)) return;
    setFilters({ ...NO_FILTERS, rackId: id });
    setSelectedSlotId(null);
    setPreset(null);
    setTimeout(() => api.current?.focusRack(id), 80);
  }, [allRacks]);

  const chooseTask = useCallback((id: string | null) => {
    setPickTaskId(id);
    setSelectedSlotId(null);
    setPreset(null);
  }, []);

  const pickPreset = (p: CameraPreset) => { setPreset(p); api.current?.preset(p); };
  // ⟲ in the scene: back to the start view and out of any rack / zone focus (other filters stay).
  const resetView = () => {
    setPickTaskId(null);
    setFilters((f) => ({ ...f, zone: ALL, rackId: ALL }));
    setPreset('iso');
    // After the focus change has re-framed the camera, so the start view wins.
    setTimeout(() => api.current?.reset(), 80);
  };
  const resetAll = () => { setPickTaskId(null); setFilters(NO_FILTERS); setPreset('iso'); api.current?.reset(); };
  const E = W.editor;
  const planPending = plan?.layout?.status === 'PENDING';
  const startEdit = () => {
    // The editor's dialogs open outside the stage, where full screen would hide them.
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    setPickTaskId(null);
    setFilters(NO_FILTERS);
    setSelectedSlotId(null);
    ed.start();
    setPreset('top');
    setTimeout(() => api.current?.preset('top'), 80);
  };
  const exitEdit = () => { if (ed.dirty) setDialog('discard'); else ed.stop(); };
  const saveEdit = async () => {
    const res = await ed.save();
    setDialog(null);
    if (res.ok) { toast.success(E.saved); return; }
    if (res.stage === 'positions') {
      toast.error((res.error as { status?: number }).status === 409 ? E.conflict : t(E.failed, { msg: localizeError(res.error) }), { duration: 10_000 });
    } else {
      toast.error(t(E.partly, { list: res.failed.map((f) => `${f.code} (${localizeError(f.error)})`).join(', ') }), { duration: 15_000 });
    }
  };
  const autoLayout = async () => {
    if (!wh || !plan?.layout) return;
    setResetting(true);
    try {
      const res = await layoutApi.resetRackPositions(wh.id, plan.layout.version);
      ed.keepBackup();
      setPlan({ layout: res.layout, objects: res.objects });
      ed.stop();
      setDialog(null);
      toast.success(E.resetDone);
    } catch (e) {
      toast.error((e as { status?: number }).status === 409 ? E.conflict : t(E.failed, { msg: localizeError(e) }), { duration: 10_000 });
    } finally {
      setResetting(false);
    }
  };

  const toggleFullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    const p = document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.();
    Promise.resolve(p).catch(() => {});
  };

  const metrics = useMemo(() => withRate(wh ? whMetrics(wh) : { total: 0, occupied: 0, available: 0, blocked: 0, items: 0, utilPct: 0 }), [wh]);
  const selPos = selected ? scene.slots[selected.i].pos : null;

  if (loading || (wh && objects === null)) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-14 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}
        </div>
        <Skeleton className="h-12 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <Skeleton className="h-[600px] rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!wh) return null;

  const header = (
    <>
      <TowerHeader wh={wh} system={tower.system} updatedAt={tower.updatedAt} refreshing={tower.refreshing} failed={tower.failed || reserved.stale}
        onRefresh={refreshAll} mode={envMode} onMode={setEnvMode} />
    </>
  );
  // Under the stage: the 3D view is what this tab is for.
  const figures = (
    <>
      <TowerKpis metrics={metrics} stock={tower.stock} tasks={tower.tasks} />
      <SetupHealthCard wh={wh} placement={savedScene.placement} onRack={focusRackFromCard} />
    </>
  );
  const addDialog = <AddRackDialog open={dialog === 'add'} wh={wh} zones={zones.filter((z) => z !== NO_ZONE)} onClose={() => setDialog(null)} onAdded={onReload} />;

  const filterBar = (
    <FilterBar warehouses={warehouses} wh={wh} onWarehouse={onSelectWarehouse}
      slots={slotIndex} zones={zones} zoneRacks={zoneRacks}
      filters={filters} onFilters={setFilters} onPickSlot={goToSlot} onReset={resetAll}
      racks={allRacks} onPickRack={searchRack} />
  );
  // Overlays at the top of the stage start below the floating bar; the camera keeps that band free too.
  const overlayTop = ed.on || barInScene ? barH + 20 : 12;
  const topInset = overlayTop + 44; // the camera preset buttons always float at the top

  if (!scene.racks.length) {
    return (
      <div className="space-y-3">
        {header}
        <div className="rounded-2xl border border-border bg-card p-10 text-center">
          <Box className="mx-auto h-10 w-10 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium text-foreground-secondary">{t(V.noRacks, { name: wh.name })}</p>
          <p className="mt-1 text-xs text-muted-foreground">{V.noRacksHint}</p>
          {canEdit && <Button className="mt-4 bg-primary text-white hover:bg-primary-hover" onClick={() => setDialog('add')}><Plus className="h-4 w-4" /> {E.add}</Button>}
        </div>
        {figures}
        {addDialog}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {header}

      {/* RQ13: this is the plan being drawn, not the stored one. Say so plainly. */}
      {previewPlan && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-info-border bg-info-subtle px-3 py-2 text-xs text-info-foreground">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Eye className="h-4 w-4" /> {m.layout3d.floor.lifecycle.previewBanner}
          </span>
          {onExitPreview && (
            <Button variant="outline" size="sm" className="h-7 bg-card text-xs" onClick={onExitPreview}>
              {m.layout3d.floor.lifecycle.previewExit}
            </Button>
          )}
        </div>
      )}

      {!barInScene && !ed.on && filterBar}

      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div ref={stageCallbackRef}
          className="relative h-[460px] overflow-hidden rounded-2xl border border-border bg-muted shadow-sm sm:h-[600px] xl:h-[max(560px,calc(100vh-270px))] [&:fullscreen]:h-screen [&:fullscreen]:rounded-none">
          {gl === false ? <NoWebGL /> : gl === null ? null : (
            <SceneBoundary>
              <WarehouseScene3D
                scene={scene}
                active={active}
                slotOn={slotOn}
                colors={colors}
                colorMode={colorMode}
                envMode={envMode}
                roof={roof}
                hideBoxes={colorMode === 'status' && hideBoxes}
                flagged={flagged}
                topInset={topInset}
                selectedSlotId={selectedSlotId}
                focusRackId={!pickSet && filters.rackId !== ALL ? filters.rackId : null}
                pickSlots={pickSlots}
                route={routeDraw}
                onSelectSlot={selectSlot}
                onSelectRack={ed.on ? ed.pick : openRack}
                onSelectZone={ed.on ? undefined : selectZone}
                arrange={ed.arrange}
                apiRef={api}
                onCamera={camStore.set}
                onUserCamera={() => setPreset(null)}
                tooltip={selected ? <SlotTag slot={selected.slot} /> : null}
              />
              {ed.on && <EditorBar ed={ed} barRef={barRef} onSave={() => setDialog('save')} onExit={exitEdit} />}
              {barInScene && !ed.on && (
                <div ref={barRef} className="absolute inset-x-3 top-3 z-50 rounded-2xl bg-card/70 p-1.5 shadow-md ring-1 ring-border backdrop-blur-sm">
                  <PopupContainer.Provider value={fullscreen ? stageEl : null}>{filterBar}</PopupContainer.Provider>
                </div>
              )}
              <CameraPresets active={preset} onPick={pickPreset} top={overlayTop}>
                {canEdit && !ed.on && (
                  <button type="button" onClick={startEdit} disabled={planPending} title={planPending ? E.pendingTitle : E.startTitle}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-card/95 px-2.5 text-sm font-medium text-foreground-secondary shadow-md ring-1 ring-border hover:bg-card disabled:text-muted-foreground sm:px-3">
                    <PencilRuler className="h-4 w-4" /> {E.start}
                  </button>
                )}
                {/* Shaped floors have no roof frame yet (D6), so no roof switch either */}
                {envMode === 'full' && !ed.on && !scene.floor.outline && (
                  <label className="flex items-center gap-2 rounded-lg bg-card/95 px-3 py-1.5 text-xs text-foreground-secondary shadow-md ring-1 ring-border">
                    <input type="checkbox" checked={roof} onChange={(e) => setRoof(e.target.checked)} className="h-3.5 w-3.5 accent-primary" />
                    {W.viewMode.roof}
                  </label>
                )}
              </CameraPresets>
              <ViewControls api={api} onReset={resetView} hasSlot={!!selected}
                onFocusRack={ed.on ? (ed.single ? () => goToEditRack(ed.single!.rack.id) : null)
                  : selected || focusedRack ? () => { setPreset(null); if (selected) api.current?.focusSelectedRack(); else if (focusedRack) api.current?.focusRack(focusedRack.id); } : null}
                fullscreen={fullscreen} onFullscreen={ed.on ? null : toggleFullscreen} top={overlayTop} />
              <LiveMinimap store={camStore} scene={scene} active={active} selected={selPos ? [selPos[0], selPos[2]] : null}
                expanded={miniOpen} onToggle={() => setMiniOpen((v) => !v)} onPick={(x, z) => { setPreset(null); api.current?.focus(x, z); }} />
              {!ed.on && <Legend mode={colorMode} onMode={setColorMode} counts={counts} ageState={age.state} onRetryAge={age.reload}
                reservedState={reserved.state} reservedPartial={reserved.partial} onRetryReserved={() => void reserved.reload()}
                hideBoxes={hideBoxes} onHideBoxes={setHideBoxes} />}
              {pickTask && PICK_STAGE.has(pickTask.status) && (
                <div style={{ top: overlayTop + 52 }} className="absolute z-30 flex left-3 right-24 w-auto sm:inset-x-0 sm:mx-auto sm:w-fit max-w-[calc(100%-1.5rem)] items-start gap-3 rounded-lg bg-card/95 px-4 py-2 text-sm text-foreground-secondary shadow-md ring-1 ring-info" role="status">
                  <span className="mt-1.5 h-2.5 w-2.5 flex-shrink-0 rounded-full bg-info" />
                  <span className="min-w-0">
                    <span className="block truncate">{t(W.tasks.showing, { ref: pickTask.refNumber, n: pickSlots.length })}</span>
                    {route && route.lengthM > 0 && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {t(W.tasks.routeLen, { m: Math.round(route.lengthM).toLocaleString() })} · {W.tasks.routeNote}
                      </span>
                    )}
                    {route && route.unreachable.length > 0 && (
                      <span className="block truncate text-xs text-warning-foreground">{t(W.tasks.unreachable, { n: route.unreachable.length })}</span>
                    )}
                  </span>
                  <button type="button" onClick={() => chooseTask(null)} className="mt-0.5 flex-shrink-0 text-xs font-medium text-info-foreground underline">{W.tasks.clear}</button>
                </div>
              )}
              {!pickSet && filtered && inFilter === 0 && (
                <div style={{ top: overlayTop + 52 }} className="pointer-events-none absolute z-30 left-3 right-24 w-auto sm:inset-x-0 sm:mx-auto sm:w-fit rounded-lg bg-card/95 px-4 py-2 text-sm text-foreground-secondary shadow-md ring-1 ring-border">
                  {W.filters.noMatch}
                </div>
              )}
            </SceneBoundary>
          )}
        </div>

        <div className="xl:sticky xl:top-4">
          {ed.on ? (
            <EditorPanel ed={ed} canAutoLayout={madeBy3d} onGo={goToEditRack} onAdd={() => setDialog('add')}
              onDelete={(p) => setToDelete(p.rack)} onAutoLayout={() => setDialog('auto')} />
          ) : !selected && !focusedRack ? (
            <WarehouseOverview racks={allRacks} onZone={selectZone} />
          ) : !selected && focusedRack ? (
            <RackPanel
              rack={focusedRack}
              onClose={() => setFilters((f) => ({ ...f, rackId: ALL }))}
              onZoom={() => { setPreset(null); api.current?.focusRack(focusedRack.id); }}
              onShowAll={resetView}
              onPickSlot={goToSlot}
            />
          ) : (
          <LocationDetails
            wh={wh}
            rack={selected?.rack ?? null}
            slot={selected?.slot ?? null}
            detail={slotDetail.detail}
            detailState={slotDetail.state}
            age={selected ? ageMap.get(selected.slot.id) ?? null : null}
            ageState={age.state}
            tab={tab}
            onTab={setTab}
            history={history}
            related={related}
            slotCode={(id) => slotIndex.get(id)?.slot.code ?? null}
            onRetry={slotDetail.reload}
            onClose={() => setSelectedSlotId(null)}
            onFocusSlot={() => selected && goToSlot(selected.slot.id)}
            onFocusRack={() => { setPreset(null); api.current?.focusSelectedRack(); }}
            onViewStock={onViewStock}
            onGoSlot={goToSlot}
            onOpenRack={selected ? () => openRack(selected.rack.id) : undefined}
          />
          )}
        </div>
      </div>

      {addDialog}
      <DeleteRackDialog rack={toDelete} onClose={() => setToDelete(null)} onDeleted={onReload} />
      <SaveLayoutDialog open={dialog === 'save'} code={wh.code} ed={ed} published={plan?.layout?.status === 'PUBLISHED'}
        onCancel={() => setDialog(null)} onConfirm={() => void saveEdit()} />
      <AutoLayoutDialog open={dialog === 'auto'} busy={resetting} dirty={ed.dirty} onCancel={() => setDialog(null)} onConfirm={() => void autoLayout()} />
      <DiscardChangesDialog open={dialog === 'discard'} onKeepEditing={() => setDialog(null)} onDiscard={() => { setDialog(null); ed.stop(); }} />

      {figures}

      <TaskPanel open={tower.open} flow={tower.flow} stock={tower.stock} tab={taskTab} onTab={setTaskTab}
        selectedTaskId={pickTaskId} onSelectTask={chooseTask} locate={locate} onGoSlot={goToSlot} stopOf={stopOf} />

      <BottomSummary rack={selected?.rack ?? null} slot={selected?.slot ?? null} detail={slotDetail.detail}
        detailLoading={slotDetail.state === 'loading' && !slotDetail.detail} />

      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <Info className="h-3.5 w-3.5" />
        <span>{fromPlan === scene.racks.length ? V.posAllPlan : fromPlan > 0 ? t(V.posSome, { n: fromPlan, total: scene.racks.length }) : V.posNone}</span>
        {filtered && <span>· {t(W.filters.inFilter, { n: inFilter, total: scene.slots.length })}</span>}
        {envMode === 'full' && <span>· {scene.building.real ? W.viewMode.heightReal : W.viewMode.estimated}</span>}
      </p>
    </div>
  );
}

/**
 * PR8 Phase 6: the camera reports its position every 80 ms while it moves. Kept in this
 * tiny store instead of page state, so only the minimap re-renders, not the whole
 * page (on a 3,840-slot warehouse a page re-render per report made dragging stutter).
 */
interface CameraStore { get: () => CameraInfo | null; set: (c: CameraInfo) => void; subscribe: (fn: () => void) => () => void }
function cameraStore(): CameraStore {
  let value: CameraInfo | null = null;
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set: (c) => { value = c; subs.forEach((fn) => fn()); },
    subscribe: (fn) => { subs.add(fn); return () => { subs.delete(fn); }; },
  };
}
function LiveMinimap({ store, ...rest }: Omit<ComponentProps<typeof Minimap>, 'camera'> & { store: CameraStore }) {
  const camera = useSyncExternalStore(store.subscribe, store.get, () => null);
  return <Minimap {...rest} camera={camera} />;
}
