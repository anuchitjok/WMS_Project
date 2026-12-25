'use client';

// The 3D layout editor's state: draft with undo / redo, selection, checks, and saving
// through the APIs that already exist. What a save touches:
//   • positions → PUT  /warehouse-layout/:id/rack-positions   (drawings on the Floor Plan)
//   • zone/size → PATCH /warehouse-master/racks/:id           (the rack's own record)
//   • add       → POST /warehouse-master/warehouses/:id/setup-racks  (at once, own confirmation)
//   • delete    → DELETE /warehouse-master/racks/:id          (at once, after the impact check)
// Positions go first: that call holds the version lock, so if someone else changed the
// plan the save stops before anything is written.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { layoutApi } from '@/lib/api';
import { warehouseSpaceApi, type RackTypeMaster } from '@/lib/api-warehouse';
import type { WarehouseData } from './occupancy';
import {
  type RackPose, type Scene3D, type ScenePin,
  buildScene, floorPolygonOf, moveFits, poseDeg, rotatePoses,
} from './scene-geometry';
import {
  type EditDraft, type History, type PositionBackup, type RackEdit,
  applyEdits, changesOf, editIssues, editRack, freeSpot, mapHistory, movePoses, originOf, pushDraft, rackPatch,
  readBackup, redo, restorePoses, setPose, shiftDraft, startHistory, undo, writeBackup,
} from './layout-edit';
import { sizeOf } from './setup-health';
import type { ArrangeProps, GizmoMode } from './scene-edit';
import type { LayoutPlan } from './use-w3d-data';

export const SNAPS = [0.1, 0.5, 1];

interface EditState {
  whId: string;
  /** Poses when editing started (or after the last save). */
  start: ReadonlyMap<string, RackPose>;
  /** Floor and plan scale as they were then: they must not follow the racks. */
  pin: ScenePin;
  hist: History;
  sel: string[];
}

export type SaveResult =
  | { ok: true }
  /** Nothing was written. */
  | { ok: false; stage: 'positions'; error: unknown }
  /** Positions are saved; these racks' zone / size were refused and stay in the draft. */
  | { ok: false; stage: 'racks'; failed: { code: string; error: unknown }[] };

export function useW3dEditor({ wh, plan, setPlan, savedScene, onReload }: {
  wh: WarehouseData | null;
  plan: LayoutPlan | null;
  setPlan: (p: LayoutPlan) => void;
  savedScene: Scene3D;
  onReload: () => void | Promise<void>;
}) {
  const [st, setSt] = useState<EditState | null>(null);
  const [zoneMode, setZoneModeRaw] = useState(false);
  const [mode, setMode] = useState<GizmoMode>('move');
  const [snap, setSnap] = useState(0.5);
  const [saving, setSaving] = useState(false);
  const [types, setTypes] = useState<RackTypeMaster[] | null>(null);
  const [backup, setBackup] = useState<PositionBackup | null>(null);
  const whId = wh?.id ?? '';
  // Another warehouse: this draft is not about it.
  const ed = st && st.whId === whId ? st : null;
  const draft = ed?.hist.now ?? null;

  const editedWh = useMemo(() => (draft ? applyEdits(wh, draft.edits) : wh), [wh, draft]);
  const scene = useMemo(() => (ed && draft
    ? buildScene(editedWh, plan?.objects ?? [], plan?.layout ?? null, new Map(draft.poses), ed.pin) : savedScene),
  [ed?.pin, draft, editedWh, plan, savedScene]); // eslint-disable-line react-hooks/exhaustive-deps

  // A rack that appeared while editing (added here, or by someone else) gets a free spot.
  // It is laid under every undo step: undo takes back edits, not racks.
  useEffect(() => {
    if (!ed) return;
    const fresh = scene.racks.filter((p) => !ed.hist.now.poses.has(p.rack.id));
    if (!fresh.length) return;
    let racks = scene.racks.filter((p) => ed.hist.now.poses.has(p.rack.id));
    const spots = new Map<string, RackPose>();
    for (const p of fresh) {
      const pose = freeSpot(p.rack, { ...scene, racks });
      spots.set(p.rack.id, pose);
      racks = [...racks, { ...p, center: pose.center, rotY: (-pose.deg * Math.PI) / 180 }];
    }
    setSt((s) => s && {
      ...s, sel: fresh.map((p) => p.rack.id),
      hist: mapHistory(s.hist, (d) => ({ ...d, poses: new Map([...spots, ...d.poses]) })),
    });
  }, [ed, scene]);

  const start = useCallback(() => {
    if (!wh) return;
    // Facing in 90° steps: the plan API stores nothing in between.
    const poses = new Map<string, RackPose>(savedScene.racks.map((p) => [p.rack.id, {
      center: [p.center[0], p.center[1]] as [number, number],
      deg: (Math.round(poseDeg(p) / 90) * 90) % 360,
    }]));
    setSt({
      whId: wh.id, start: poses, sel: [], hist: startHistory({ poses, edits: new Map() }),
      pin: { floor: savedScene.floor, scale: savedScene.frame.scale },
    });
    setMode('move');
    setZoneModeRaw(false);
    setBackup(readBackup(wh.id));
    warehouseSpaceApi.rackTypes().then(setTypes).catch(() => setTypes([]));
  }, [wh, savedScene]);
  const stop = useCallback(() => setSt(null), []);

  // ── Changes and checks ──
  const alive = useMemo(() => new Set(scene.racks.map((p) => p.rack.id)), [scene]);
  const changes = useMemo(() => (ed && draft ? changesOf(ed.start, draft, alive) : null), [ed, draft, alive]);
  const issues = useMemo(() => {
    if (!changes) return null;
    const touched = new Set([...changes.moved, ...changes.turned, ...changes.resized]);
    return editIssues(scene, (id) => !touched.has(id));
  }, [scene, changes]);

  // ── Edits (each one is one undo step) ──
  const push = useCallback((f: (d: EditDraft) => EditDraft) => {
    setSt((s) => s && { ...s, hist: pushDraft(s.hist, f(s.hist.now)) });
  }, []);
  const groupOf = useCallback((rackId: string) => {
    if (!zoneMode) return [rackId];
    const zone = scene.racks.find((p) => p.rack.id === rackId)?.zone;
    return scene.racks.filter((p) => p.zone === zone).map((p) => p.rack.id);
  }, [zoneMode, scene]);
  const select = useCallback((ids: string[]) => setSt((s) => s && { ...s, sel: ids }), []);
  const pick = useCallback((rackId: string) => { const ids = groupOf(rackId); select(ids); return ids; }, [groupOf, select]);
  const setZoneMode = useCallback((on: boolean) => { setZoneModeRaw(on); select([]); }, [select]);
  const move = useCallback((ids: string[], dx: number, dz: number) => push((d) => movePoses(d, ids, dx, dz)), [push]);
  const turn = useCallback((ids: string[], quarters: number) => push((d) => {
    let poses = new Map(d.poses);
    for (let i = 0; i < quarters; i++) poses = rotatePoses(poses, ids);
    return { ...d, poses };
  }), [push]);
  const place = useCallback((id: string, pose: RackPose) => push((d) => setPose(d, id, pose)), [push]);
  const change = useCallback((id: string, edit: RackEdit, center?: [number, number]) => {
    const rack = wh?.racks.find((r) => r.id === id);
    if (!rack) return;
    push((d) => {
      const next = editRack(d, rack, edit);
      const pose = next.poses.get(id);
      return center && pose ? setPose(next, id, { ...pose, center }) : next;
    });
  }, [push, wh]);
  const undoStep = useCallback(() => setSt((s) => s && { ...s, hist: undo(s.hist) }), []);
  const redoStep = useCallback(() => setSt((s) => s && { ...s, hist: redo(s.hist) }), []);
  /** All unsaved changes away, as one undo step. */
  const resetDraft = useCallback(() => setSt((s) => s && {
    ...s, hist: pushDraft(s.hist, { poses: new Map([...s.hist.now.poses, ...s.start]), edits: new Map() }),
  }), []);
  const restore = useCallback(() => {
    if (backup && ed) push((d) => restorePoses(d, backup, originOf(ed.pin.floor)));
  }, [backup, ed, push]);

  /** Keep the saved positions as the backup (before the auto layout replaces them). */
  const keepBackup = useCallback(() => {
    if (ed) writeBackup(ed.whId, ed.start, originOf(ed.pin.floor));
  }, [ed]);

  const sel = useMemo(() => (ed?.sel ?? []).filter((id) => alive.has(id)), [ed?.sel, alive]);
  const single = sel.length === 1 ? scene.racks.find((p) => p.rack.id === sel[0]) ?? null : null;
  const canResize = !!single && !single.rack.rackTypeId;

  const arrange = useMemo<ArrangeProps | null>(() => (issues ? {
    selected: new Set(sel),
    bad: new Set([...issues.outside, ...issues.overlap, ...issues.keepClear]),
    snap, mode, canResize, locked: saving,
    check: (ids, dx, dz) => moveFits(scene, ids, dx, dz),
    onPick: pick, onMove: move, onTurn: turn,
    onResize: (id, length, depth, center) => {
      const p = scene.racks.find((r) => r.rack.id === id);
      if (p) change(id, { size: { lengthCm: Math.round(length * 100), widthCm: Math.round(depth * 100), heightCm: sizeOf(p.rack).heightCm ?? null } }, center);
    },
  } : null), [issues, sel, snap, mode, canResize, saving, scene, pick, move, turn, change]);

  // ── Save ──
  const savingRef = useRef(false);
  const save = useCallback(async (): Promise<SaveResult> => {
    if (!wh || !ed || !changes || savingRef.current) return { ok: true };
    savingRef.current = true;
    setSaving(true);
    try {
      const now = ed.hist.now;
      let nextPlan: LayoutPlan | null = null;
      let shift: [number, number] = [0, 0];
      if (changes.moved.length || changes.turned.length || changes.resized.length) {
        // A first save starts a fresh plan frame: the floor's top-left corner (or the
        // racks', when the size is not set) becomes plan (0, 0). Otherwise the frame stays.
        const known = !!floorPolygonOf(scene.floor);
        const corner = originOf(scene.floor);
        let origin = known ? corner : null;
        if (!scene.frame.planRacks) {
          const base = known ? corner : [scene.bounds.minX, scene.bounds.minZ];
          shift = [-base[0], -base[1]];
          if (origin) origin = [0, 0];
        }
        const res = await layoutApi.saveRackPositions(wh.id, {
          ...(plan?.layout ? { version: plan.layout.version } : {}),
          metersPerUnit: scene.frame.scale,
          ...(origin ? { floorOriginX: origin[0], floorOriginZ: origin[1] } : {}),
          racks: scene.racks.map((p) => ({
            rackId: p.rack.id, cx: p.center[0] + shift[0], cz: p.center[1] + shift[1],
            length: p.length, depth: p.depth, rotation: now.poses.get(p.rack.id)?.deg ?? poseDeg(p),
          })),
        });
        nextPlan = { layout: res.layout, objects: res.objects };
        // Only now is there something to go back to. Without a known floor the backup is
        // measured from the plan's zero point, which this save has just moved.
        writeBackup(wh.id, ed.start, known ? corner : [-shift[0], -shift[1]]);
      }
      const failed: { id: string; code: string; error: unknown }[] = [];
      for (const [id, e] of now.edits) {
        const rack = wh.racks.find((r) => r.id === id);
        if (!rack) continue;
        try { await warehouseSpaceApi.updateRack(id, rackPatch(e)); } catch (error) { failed.push({ id, code: rack.code, error }); }
      }
      await onReload();
      if (nextPlan) setPlan(nextPlan);
      if (!failed.length) { setSt(null); return { ok: true }; }
      // Keep editing with what is left; everything else is the new starting point.
      const left: EditDraft = shiftDraft({ poses: now.poses, edits: new Map(failed.map((f) => [f.id, now.edits.get(f.id)!])) }, ...shift);
      const fl = ed.pin.floor;
      setSt({
        ...ed, start: left.poses, hist: startHistory(left),
        pin: { ...ed.pin, floor: { ...fl, cx: fl.cx + shift[0], cz: fl.cz + shift[1], outline: fl.outline && fl.outline.map(([x, z]): [number, number] => [x + shift[0], z + shift[1]]) } },
      });
      return { ok: false, stage: 'racks', failed: failed.map(({ code, error }) => ({ code, error })) };
    } catch (error) {
      return { ok: false, stage: 'positions', error };
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [wh, ed, changes, scene, plan, setPlan, onReload]);

  return {
    on: !!ed, scene, start, stop, arrange, sel, single, canResize, select, pick,
    zoneMode, setZoneMode, mode, setMode, snap, setSnap, saving, types, backup,
    changes, issues, dirty: !!changes?.total,
    canUndo: !!ed?.hist.past.length, canRedo: !!ed?.hist.future.length, undo: undoStep, redo: redoStep,
    move, turn, place, change, resetDraft, restore, keepBackup, save,
    /** Rack Type the rack has in Warehouse Master now (before any unsaved change). */
    storedType: (id: string) => wh?.racks.find((r) => r.id === id)?.rackTypeId ?? null,
    origin: ed ? originOf(ed.pin.floor) : ([0, 0] as [number, number]),
  };
}
export type W3dEditor = ReturnType<typeof useW3dEditor>;
