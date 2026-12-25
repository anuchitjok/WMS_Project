import { beforeEach, describe, expect, it } from 'vitest';
import type { LayoutObject } from '@/lib/api';
import type { RackData, WarehouseData } from './occupancy';
import { buildScene, keepClearHits, moveFits, poseDeg, rackToWorld, type RackPose } from './scene-geometry';
import {
  applyEdits, changesOf, editIssues, editRack, freeSpot, movePoses, originOf, pushDraft, rackPatch, readBackup, redo,
  restorePoses, shortcutKey, startHistory, undo, writeBackup, type EditDraft,
} from './layout-edit';
import { buildPickIndex, pickRay } from './pick';

const rack = (id: string, over: Partial<RackData> = {}): RackData => ({
  id, code: id, zone: 'A', rackType: 'STANDARD', levels: 2, columns: 3, isActive: true, lengthCm: 300, widthCm: 100, heightCm: 300,
  slots: [1, 2].flatMap((level) => [1, 2, 3].map((column) => ({ id: `${id}-${level}-${column}`, code: `${id}-${level}-${column}`, level, column, status: 'EMPTY' as const, slotType: 'STANDARD', capacity: 4 }))),
  ...over,
});
const wh = (racks: RackData[]): WarehouseData => ({ id: 'w', code: 'W', name: 'W', lengthCm: 3000, widthCm: 2000, heightCm: 700, racks });
const obj = (o: Partial<LayoutObject>) => ({ id: o.name, status: 'ACTIVE', rotation: 0, metadata: null, rackId: null, slotId: null, ...o }) as LayoutObject;
const plan = { metersPerUnit: 1, floorOriginX: 0, floorOriginZ: 0 };
const drawn = (id: string, x: number, y: number) => obj({ name: id, objectType: 'RACK' as LayoutObject['objectType'], rackId: id, x, y, width: 3, height: 1 });
const aisle = obj({ name: 'aisle', objectType: 'AISLE' as LayoutObject['objectType'], x: 0, y: 10, width: 30, height: 3 });
const W = wh([rack('R1'), rack('R2')]);
const objects = [drawn('R1', 2, 2), drawn('R2', 2, 6), aisle];
const scene = buildScene(W, objects, plan);
const poses = () => new Map<string, RackPose>(scene.racks.map((p) => [p.rack.id, { center: [...p.center] as [number, number], deg: poseDeg(p) }]));
const draft = (): EditDraft => ({ poses: poses(), edits: new Map() });
const all = new Set(['R1', 'R2']);
const withPoses = (d: EditDraft, w = W) => buildScene(applyEdits(w, d.edits), objects, plan, new Map(d.poses), { floor: scene.floor, scale: scene.frame.scale });

describe('draft', () => {
  it('undoes and redoes, and a new edit drops the redo steps', () => {
    const h0 = startHistory(draft());
    const h1 = pushDraft(h0, movePoses(h0.now, ['R1'], 1, 0));
    const h2 = pushDraft(h1, movePoses(h1.now, ['R1'], 1, 0));
    expect(h2.now.poses.get('R1')!.center[0]).toBeCloseTo(h0.now.poses.get('R1')!.center[0] + 2);
    expect(undo(undo(h2)).now).toBe(h0.now);
    expect(redo(undo(h2)).now).toBe(h2.now);
    expect(pushDraft(undo(h2), h0.now).future).toEqual([]);
  });

  it('counts a rack once, and an edit back to the stored value is no change', () => {
    const start = poses();
    let d = movePoses(draft(), ['R1'], 1, 0);
    d = editRack(d, W.racks[0], { zone: 'B' });
    expect(changesOf(start, d, all)).toMatchObject({ moved: ['R1'], rezoned: ['R1'], total: 1 });
    d = editRack(d, W.racks[0], { zone: 'A' });
    d = movePoses(d, ['R1'], -1, 0);
    expect(changesOf(start, d, all).total).toBe(0);
    expect(editRack(d, W.racks[0], { size: undefined, type: undefined }).edits.size).toBe(0);
  });

  it('a Rack Type clears the own size in the PATCH, an own size does not touch the type', () => {
    const type = { id: 't', code: 'T', category: 'STANDARD_RACK', levels: 2, columns: 3, lengthCm: 270, widthCm: 110, heightCm: 400 };
    expect(rackPatch({ type })).toEqual({ rackTypeId: 't', lengthCm: null, widthCm: null, heightCm: null });
    expect(rackPatch({ size: { lengthCm: 200, widthCm: 90, heightCm: 250 }, zone: null })).toEqual({ zone: null, lengthCm: 200, widthCm: 90, heightCm: 250 });
    const d = editRack(draft(), W.racks[0], { type });
    expect(withPoses(d).racks[0]).toMatchObject({ length: 2.7, depth: 1.1, height: 4 });
    expect(W.racks[0].rackTypeId).toBeUndefined(); // the tree itself is not changed
  });
});

describe('checks', () => {
  const issues = (d: EditDraft, touched: string[]) => editIssues(withPoses(d), (id) => !touched.includes(id));
  it('blocks a rack outside, on another rack, or on the aisle', () => {
    expect(issues(draft(), []).blocking).toBe(0);
    expect(issues(movePoses(draft(), ['R1'], -3, 0), ['R1']).outside).toEqual(['R1']);
    expect(issues(movePoses(draft(), ['R1'], 0, 4), ['R1']).overlap.sort()).toEqual(['R1', 'R2']);
    expect(issues(movePoses(draft(), ['R1'], 0, 9), ['R1'])).toMatchObject({ keepClear: ['R1'], blocking: 1 });
  });
  it('a rack that already stood on the aisle warns but does not block', () => {
    expect(issues(movePoses(draft(), ['R1'], 0, 9), [])).toMatchObject({ keepClear: [], keepClearBefore: ['R1'], blocking: 0 });
  });
  it('points out racks without slots, size or zone', () => {
    const w = wh([rack('R1', { slots: [], zone: undefined, lengthCm: null, widthCm: null }), rack('R2')]);
    const s = buildScene(w, objects, plan);
    expect(editIssues(s, () => true)).toMatchObject({ noSlots: ['R1'], noSize: ['R1'], noZone: ['R1'], blocking: 0 });
  });
  it('the drag ghost follows the same rules', () => {
    expect(moveFits(scene, new Set(['R1']), 5, 0)).toBe(true);
    expect(moveFits(scene, new Set(['R1']), 0, 9)).toBe(false);
    expect(keepClearHits(scene)).toEqual([]);
  });
});

describe('new rack and backup', () => {
  beforeEach(() => localStorage.clear());
  it('finds a spot that breaks no rule', () => {
    const w = wh([...W.racks, rack('R3')]);
    const pose = freeSpot(w.racks[2], scene);
    const d = { poses: new Map([...poses(), ['R3', pose] as const]), edits: new Map() };
    expect(editIssues(withPoses(d, w), () => false).blocking).toBe(0);
  });
  it('restores positions relative to the floor corner, whatever the plan frame is now', () => {
    writeBackup('w', poses(), originOf(scene.floor));
    const b = readBackup('w')!;
    const moved = movePoses(draft(), ['R1', 'R2'], 5, 5);
    const back = restorePoses(moved, b, [originOf(scene.floor)[0] + 10, originOf(scene.floor)[1]]);
    expect(back.poses.get('R1')!.center[0]).toBeCloseTo(scene.racks[0].center[0] + 10);
    expect(back.poses.get('R1')!.center[1]).toBeCloseTo(scene.racks[0].center[1]);
    expect(readBackup('other')).toBeNull();
    localStorage.setItem('wms_w3d_positions_w', '{broken');
    expect(readBackup('w')).toBeNull();
  });
});

describe('pick', () => {
  it('hits every slot from its own aisle, on turned racks too', () => {
    for (const deg of [0, 90, 180, 270]) {
      const s = buildScene(W, objects, plan, new Map([['R1', { center: [5, 5], deg }], ['R2', { center: [20, 15], deg }]]));
      const index = buildPickIndex(s);
      s.slots.forEach((slot, i) => {
        const p = s.racks.find((r) => r.rack.id === slot.rack.id)!;
        const face = rackToWorld(p, 0, 1), dx = p.center[0] - face[0], dz = p.center[1] - face[1];
        const hit = pickRay(index, [slot.pos[0] - dx * 3, slot.pos[1], slot.pos[2] - dz * 3], [dx, 0, dz]);
        expect(hit?.slot).toBe(i);
      });
    }
  });
  it('a post selects the rack, and skipped racks let the ray through', () => {
    const index = buildPickIndex(scene);
    const p = scene.racks[0];
    const post = pickRay(index, [p.center[0] - p.length / 2 - 0.03, 1, p.center[1] - 5], [0, 0, 1]);
    expect(post).toMatchObject({ slot: null, rack: 0 });
    const s = scene.slots.find((x) => x.rack.id === 'R2')!;
    const through = pickRay(index, [s.pos[0], s.pos[1], -5], [0, 0, 1], (id) => id === 'R1');
    expect(scene.slots[through!.slot!].rack.id).toBe('R2');
    expect(pickRay(index, [0, 50, 0], [0, 1, 0])).toBeNull();
  });
});

describe('shortcut keys', () => {
  it('reads letters by place on a Thai keyboard and by letter on a Latin one', () => {
    expect(shortcutKey({ key: 'พ', code: 'KeyR' })).toBe('r');
    expect(shortcutKey({ key: 'ผ', code: 'KeyZ' })).toBe('z');
    expect(shortcutKey({ key: 'Z', code: 'KeyY' })).toBe('z'); // German layout
    expect(shortcutKey({ key: 'ArrowLeft', code: 'ArrowLeft' })).toBe('arrowleft');
  });
});
