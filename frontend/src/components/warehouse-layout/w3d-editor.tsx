'use client';

// Layout editor UI: the slim toolbar on the 3D stage, what the floating panel shows, and the
// confirmations (save, add, delete, auto layout). State and saving: use-w3d-editor.ts.

import { useEffect, useMemo, useState, type ReactNode, type Ref } from 'react';
import {
  AlertTriangle, CheckCircle2, History, LayoutGrid, Loader2, Move3d, Plus, Redo2, RotateCcw, RotateCw, Scaling, Trash2, Undo2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { localizeError, warehouseMasterApi } from '@/lib/api';
import { warehouseSpaceApi, type RackTypeMaster, type SetupRacksResult } from '@/lib/api-warehouse';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n';
import type { WarehouseData } from './occupancy';
import { type PlacedRack, NO_ZONE, isFloorRack } from './scene-geometry';
import type { GizmoMode } from './scene-edit';
import { SNAPS, type W3dEditor } from './use-w3d-editor';
import { sizeOf } from './setup-health';
import { PanelHeader } from './w3d-float';

const byCode = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
const field = 'h-9 w-full rounded-lg border border-border bg-card px-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:bg-muted disabled:text-muted-foreground';

const MODES: { id: GizmoMode; icon: React.ElementType }[] = [
  { id: 'move', icon: Move3d }, { id: 'rotate', icon: RotateCw }, { id: 'resize', icon: Scaling },
];

// ─── Toolbar on the stage ──────────────────────────────────────────────────────

export function EditorBar({ ed, barRef, onSave, onExit }: {
  ed: W3dEditor; onSave: () => void; onExit: () => void;
  /** Measured by the stage, so the overlays below start under this bar. */
  barRef: Ref<HTMLDivElement>;
}) {
  const { m, t } = useT();
  const E = m.layout3d.w3d.editor;
  const n = ed.changes?.total ?? 0, bad = ed.issues?.blocking ?? 0;
  const seg = (on: boolean) => cn('inline-flex h-9 items-center gap-1.5 px-2.5 text-sm font-medium transition-colors disabled:text-muted-foreground',
    on ? 'bg-primary text-white' : 'bg-card text-foreground-secondary hover:bg-muted');
  const icon = 'grid h-9 w-9 place-items-center rounded-lg text-foreground-secondary hover:bg-muted disabled:text-muted-foreground disabled:opacity-50 disabled:hover:bg-transparent';
  const hint = !ed.sel.length ? E.pickHint : ed.mode === 'rotate' ? E.rotateHint : ed.mode === 'resize' ? E.resizeHint : E.moveHint;
  return (
    <div ref={barRef} role="toolbar" aria-label={E.title} className="absolute inset-x-3 top-3 z-50 rounded-2xl bg-card/95 p-2 shadow-md ring-1 ring-border">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-lg ring-1 ring-border">
          {MODES.map((x) => (
            <button key={x.id} type="button" className={seg(ed.mode === x.id)} aria-pressed={ed.mode === x.id} disabled={ed.saving}
              onClick={() => ed.setMode(x.id)} title={E[x.id]} aria-label={E[x.id]}>
              <x.icon className="h-4 w-4" /> <span className="hidden 2xl:inline">{E[x.id]}</span>
            </button>
          ))}
        </div>
        <div className="inline-flex overflow-hidden rounded-lg ring-1 ring-border">
          <button type="button" className={seg(!ed.zoneMode)} aria-pressed={!ed.zoneMode} disabled={ed.saving} onClick={() => ed.setZoneMode(false)}>{E.scopeRack}</button>
          <button type="button" className={seg(ed.zoneMode)} aria-pressed={ed.zoneMode} disabled={ed.saving} onClick={() => ed.setZoneMode(true)}>{E.scopeZone}</button>
        </div>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {E.snap}
          <select value={ed.snap} onChange={(e) => ed.setSnap(Number(e.target.value))} disabled={ed.saving}
            className="h-9 rounded-lg border border-border bg-card px-2 text-sm text-foreground-secondary">
            {SNAPS.map((s) => <option key={s} value={s}>{t(m.layout3d.view.metres, { value: s })}</option>)}
          </select>
        </label>
        <div className="flex items-center">
          <button type="button" className={icon} onClick={ed.undo} disabled={!ed.canUndo || ed.saving} title={E.undo} aria-label={E.undo}><Undo2 className="h-4 w-4" /></button>
          <button type="button" className={icon} onClick={ed.redo} disabled={!ed.canRedo || ed.saving} title={E.redo} aria-label={E.redo}><Redo2 className="h-4 w-4" /></button>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button type="button" variant="outline" className="h-9 bg-card" onClick={onExit} disabled={ed.saving}>{E.exit}</Button>
          <Button type="button" className="h-9 bg-primary text-white hover:bg-primary-hover" onClick={onSave} disabled={ed.saving || !n || bad > 0}
            title={bad ? E.mustFix : undefined}>
            {ed.saving && <Loader2 className="h-4 w-4 animate-spin" />} {ed.saving ? E.saving : E.save}
          </Button>
        </div>
      </div>
      <p className="mt-1.5 flex justify-between gap-3 px-1 text-xs text-muted-foreground">
        <span className="hidden sm:inline">{hint}</span>
        <span className={cn('ml-auto flex-shrink-0 tabular-nums', bad ? 'font-medium text-danger-foreground' : n ? 'font-medium text-foreground-secondary' : '')} role="status">
          {n ? t(E.changesN, { n }) : E.noChanges}{bad ? ` · ${E.mustFix}` : ''}
        </span>
      </p>
    </div>
  );
}

// ─── Panel over the stage ────────────────────────────────────────────────────

/** A number typed in metres; it counts as one edit when the field is left or Enter is pressed. */
function MetreInput({ label, title, value, onCommit, disabled, min }: {
  label: string; title?: string; value: number | null; onCommit?: (v: number) => void; disabled?: boolean; min?: number;
}) {
  const shown = value == null ? '' : String(Math.round(value * 100) / 100);
  const [text, setText] = useState(shown);
  useEffect(() => { setText(shown); }, [shown]);
  const commit = () => {
    const v = Number(text.replace(',', '.'));
    if (text.trim() === '' || !Number.isFinite(v) || (min != null && v < min)) { setText(shown); return; }
    if (text !== shown) onCommit?.(v);
  };
  return (
    <label className="block min-w-0 text-xs text-muted-foreground" title={title}>
      {label}
      <input inputMode="decimal" className={cn(field, 'mt-1 tabular-nums')} value={text} disabled={disabled} aria-label={title ? `${label} · ${title}` : label}
        onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setText(shown); e.stopPropagation(); } }} />
    </label>
  );
}

function RackFields({ ed, p, zones }: { ed: W3dEditor; p: PlacedRack; zones: string[] }) {
  const { m, t } = useT();
  const E = m.layout3d.w3d.editor;
  const r = p.rack, id = r.id;
  const [ox, oz] = ed.origin;
  const size = sizeOf(r);
  const deg = ((Math.round((-p.rotY * 180) / Math.PI) % 360) + 360) % 360;
  const pose = (x: number, z: number, d = deg) => ed.place(id, { center: [x, z], deg: d });
  const [zone, setZone] = useState(r.zone ?? '');
  useEffect(() => { setZone(r.zone ?? ''); }, [r.zone, id]);
  const setSize = (part: Partial<{ lengthCm: number; widthCm: number; heightCm: number }>) => ed.change(id, {
    size: { lengthCm: size.lengthCm ?? Math.round(p.length * 100), widthCm: size.widthCm ?? Math.round(p.depth * 100), heightCm: size.heightCm ?? null, ...part },
  });
  // Levels, columns and kind stay as they are: another grid would leave slots without a place in the rack.
  const fits = (x: RackTypeMaster) => x.levels === r.levels && x.columns === r.columns && (x.category === 'PALLET_ON_FLOOR') === isFloorRack(r);
  const types = (ed.types ?? []).filter((x) => x.isActive || x.id === r.rackTypeId);
  const cm = (v: number) => Math.round(v * 100);
  return (
    <div className="space-y-3">
      <p className="font-mono text-lg font-semibold text-foreground">{r.code}</p>
      <fieldset disabled={ed.saving} className="space-y-1.5">
        <legend className="text-xs font-medium text-foreground-secondary">{E.position}</legend>
        <div className="grid grid-cols-3 gap-2">
          <MetreInput label={E.x} title={E.xTitle} value={p.center[0] - ox} onCommit={(v) => pose(ox + v, p.center[1])} />
          <MetreInput label={E.y} title={E.yTitle} value={0} disabled />
          <MetreInput label={E.z} title={E.zTitle} value={p.center[1] - oz} onCommit={(v) => pose(p.center[0], oz + v)} />
        </div>
        <label className="block text-xs text-muted-foreground">{E.facing}
          <select className={cn(field, 'mt-1')} value={deg} onChange={(e) => pose(p.center[0], p.center[1], Number(e.target.value))}>
            {[0, 90, 180, 270].map((d) => <option key={d} value={d}>{d}°</option>)}
          </select>
        </label>
        <TurnButtons ed={ed} ids={[id]} />
      </fieldset>
      <fieldset disabled={ed.saving} className="space-y-1.5">
        <legend className="text-xs font-medium text-foreground-secondary">{E.size}</legend>
        <div className="grid grid-cols-3 gap-2">
          <MetreInput label={E.length} value={size.lengthCm ? size.lengthCm / 100 : null} disabled={!ed.canResize} min={0.1} onCommit={(v) => setSize({ lengthCm: cm(v) })} />
          <MetreInput label={E.depth} value={size.widthCm ? size.widthCm / 100 : null} disabled={!ed.canResize} min={0.1} onCommit={(v) => setSize({ widthCm: cm(v) })} />
          <MetreInput label={E.height} value={size.heightCm ? size.heightCm / 100 : null} disabled={!ed.canResize} min={0.1} onCommit={(v) => setSize({ heightCm: cm(v) })} />
        </div>
        <label className="block text-xs text-muted-foreground">{E.type}
          <select className={cn(field, 'mt-1')} value={r.rackTypeId ?? ''} disabled={!ed.types}
            onChange={(e) => {
              const x = types.find((y) => y.id === e.target.value);
              ed.change(id, { size: undefined, type: x && { id: x.id, code: x.code, category: x.category, levels: x.levels, columns: x.columns, lengthCm: x.lengthCm, widthCm: x.widthCm, heightCm: x.heightCm } });
            }}>
            {!ed.storedType(id) && <option value="">{E.typeNone}</option>}
            {types.map((x) => (
              <option key={x.id} value={x.id} disabled={!fits(x) && x.id !== r.rackTypeId}>
                {x.code} · {t(E.typeGrid, { levels: x.levels, columns: x.columns })}{!fits(x) && x.id !== r.rackTypeId ? ` · ${E.typeBlocked}` : ''}
              </option>
            ))}
          </select>
        </label>
        {r.rackTypeId && <p className="text-xs text-muted-foreground">{E.typeOwns}</p>}
      </fieldset>
      <label className="block text-xs text-muted-foreground">{E.zone}
        <input className={cn(field, 'mt-1')} list="w3d-zones" value={zone} maxLength={20} disabled={ed.saving} placeholder={E.zonePlaceholder}
          onChange={(e) => setZone(e.target.value)} onBlur={() => ed.change(id, { zone: zone.trim() || null })}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        <datalist id="w3d-zones">{zones.map((z) => <option key={z} value={z} />)}</datalist>
      </label>
    </div>
  );
}

/** Quarter turns: a rack that runs across becomes one that runs down, and back. */
function TurnButtons({ ed, ids }: { ed: W3dEditor; ids: string[] }) {
  const E = useT().m.layout3d.w3d.editor;
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button type="button" variant="outline" size="sm" className="bg-card" disabled={ed.saving} onClick={() => ed.turn(ids, 3)}><RotateCcw className="h-4 w-4" /> {E.turnLeft}</Button>
      <Button type="button" variant="outline" size="sm" className="bg-card" disabled={ed.saving} onClick={() => ed.turn(ids, 1)}><RotateCw className="h-4 w-4" /> {E.turnRight}</Button>
    </div>
  );
}

function IssueList({ ed, title, tone, groups, onGo }: {
  ed: W3dEditor; title: string; tone: 'danger' | 'warning'; groups: [string, string[]][]; onGo: (rackId: string) => void;
}) {
  const shown = groups.filter(([, ids]) => ids.length);
  const code = useMemo(() => new Map(ed.scene.racks.map((p) => [p.rack.id, p.rack.code])), [ed.scene]);
  const { m, t } = useT();
  if (!shown.length) return null;
  return (
    <div>
      <p className={cn('flex items-center gap-1.5 text-xs font-medium', tone === 'danger' ? 'text-danger-foreground' : 'text-warning-foreground')}>
        <AlertTriangle className="h-3.5 w-3.5" /> {title}
      </p>
      <ul className="mt-1 space-y-1.5">
        {shown.map(([label, ids]) => (
          <li key={label} className="text-xs text-foreground-secondary">
            {label}
            <span className="mt-1 flex flex-wrap gap-1">
              {ids.slice(0, 8).map((id) => (
                <button key={id} type="button" onClick={() => onGo(id)}
                  className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground-secondary hover:bg-accent hover:text-primary">{code.get(id)}</button>
              ))}
              {ids.length > 8 && <span className="px-1 py-0.5 text-muted-foreground">{t(m.layout3d.w3d.setup.more, { n: ids.length - 8 })}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EditorPanel({ ed, compact, onCompact, canAutoLayout, onGo, onAdd, onDelete, onAutoLayout }: {
  ed: W3dEditor;
  /** Short form: finding and turning racks only. */
  compact: boolean; onCompact: () => void;
  /** There are rack drawings made by 3D to remove. */
  canAutoLayout: boolean;
  /** Select this rack and glide the camera to it. */
  onGo: (rackId: string) => void;
  onAdd: () => void; onDelete: (p: PlacedRack) => void; onAutoLayout: () => void;
}) {
  const { m, t, fmt } = useT();
  const E = m.layout3d.w3d.editor;
  const racks = ed.scene.racks;
  const zones = useMemo(() => [...new Set(racks.map((p) => p.zone))].sort(byCode), [racks]);
  const i = ed.issues;
  const warn: [string, string[]][] = i ? [[E.keepClearBefore, i.keepClearBefore], [E.noSlots, i.noSlots], [E.noSize, i.noSize], [E.noZoneSet, i.noZone]] : [];
  const text = 'inline-flex items-center gap-1.5 text-left text-xs font-medium text-foreground-secondary hover:text-primary disabled:text-muted-foreground disabled:hover:text-muted-foreground';
  return (
    <>
      <PanelHeader title={E.title} compact={compact} onCompact={onCompact}
        badge={<Button type="button" variant="outline" size="sm" className="bg-card" onClick={onAdd} disabled={ed.saving}><Plus className="h-4 w-4" /> {E.add}</Button>} />
      <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto border-t border-border">
      <div className="space-y-3 p-4">
        <label className="block text-xs text-muted-foreground">{E.findLabel}
          <select className={cn(field, 'mt-1')} value={ed.single?.rack.id ?? ''} disabled={ed.saving} onChange={(e) => { if (e.target.value) onGo(e.target.value); }}>
            <option value="">{E.findPlaceholder}</option>
            {zones.map((z) => (
              <optgroup key={z} label={z === NO_ZONE ? E.noZone : z}>
                {racks.filter((p) => p.zone === z).map((p) => p.rack).sort((a, b) => byCode(a.code, b.code)).map((r) => <option key={r.id} value={r.id}>{r.code}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        {compact && ed.sel.length > 0 && <TurnButtons ed={ed} ids={ed.sel} />}
      </div>

      {!compact && <>
      <div className="p-4">
        {ed.single ? (
          <>
            <RackFields key={ed.single.rack.id} ed={ed} p={ed.single} zones={zones.filter((z) => z !== NO_ZONE)} />
            <button type="button" className={cn(text, 'mt-3 text-danger-foreground hover:text-danger-foreground')} disabled={ed.saving} onClick={() => ed.single && onDelete(ed.single)}>
              <Trash2 className="h-3.5 w-3.5" /> {E.remove}
            </button>
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{ed.sel.length ? t(E.selectedN, { n: ed.sel.length }) : E.pickHint}</p>
            {ed.sel.length > 0 && <TurnButtons ed={ed} ids={ed.sel} />}
          </div>
        )}
      </div>

      {i && (
        <div className="space-y-3 p-4" role="status">
          <h3 className="text-xs font-medium text-foreground-secondary">{E.checks}</h3>
          <IssueList ed={ed} title={E.mustFix} tone="danger" onGo={onGo} groups={[[E.outside, i.outside], [E.overlap, i.overlap], [E.keepClear, i.keepClear]]} />
          <IssueList ed={ed} title={E.canSave} tone="warning" onGo={onGo} groups={warn} />
          {!i.blocking && !warn.some(([, ids]) => ids.length) && (
            <p className="flex items-center gap-1.5 text-xs text-primary"><CheckCircle2 className="h-3.5 w-3.5" /> {E.ok}</p>
          )}
          {!ed.scene.floor.real && <p className="text-xs text-muted-foreground">{E.noFloor}</p>}
        </div>
      )}

      <div className="flex flex-col items-start gap-2.5 p-4">
        <button type="button" className={text} disabled={!ed.dirty || ed.saving} onClick={ed.resetDraft}><RotateCcw className="h-3.5 w-3.5" /> {E.resetDraft}</button>
        {ed.backup && (
          <button type="button" className={text} disabled={ed.saving} onClick={ed.restore} title={E.restoreHint}>
            <History className="h-3.5 w-3.5 flex-shrink-0" /> {t(E.restore, { date: fmt.dateTime(ed.backup.at) })}
          </button>
        )}
        <button type="button" className={text} disabled={!canAutoLayout || ed.saving} onClick={onAutoLayout}><LayoutGrid className="h-3.5 w-3.5" /> {E.autoLayout}</button>
        <p className="text-xs text-muted-foreground">{E.note}</p>
      </div>
      </>}
      </div>
    </>
  );
}

// ─── Confirmations ─────────────────────────────────────────────────────────────

export function SaveLayoutDialog({ open, code, ed, published, onCancel, onConfirm }: {
  open: boolean; code: string; ed: W3dEditor;
  /** The plan is approved now: a save turns it back into a draft. */
  published: boolean;
  onCancel: () => void; onConfirm: () => void;
}) {
  const { m, t } = useT();
  const E = m.layout3d.w3d.editor;
  const c = ed.changes, i = ed.issues;
  const lines = c ? [[E.confirmMoved, c.moved.length], [E.confirmTurned, c.turned.length], [E.confirmResized, c.resized.length], [E.confirmRezoned, c.rezoned.length]] as const : [];
  const warns = i ? ([[E.keepClearBefore, i.keepClearBefore], [E.noSlots, i.noSlots], [E.noSize, i.noSize], [E.noZoneSet, i.noZone]] as const).filter(([, ids]) => ids.length) : [];
  return (
    <ConfirmDialog open={open} busy={ed.saving} onCancel={onCancel} onConfirm={onConfirm} tone={published || warns.length ? 'warning' : 'info'}
      title={t(E.confirmTitle, { code })} confirmLabel={ed.saving ? E.saving : E.save} cancelLabel={E.cancel}>
      <div className="mt-3 space-y-3 text-sm text-foreground-secondary">
        <ul className="list-disc space-y-0.5 pl-5">{lines.filter(([, n]) => n).map(([l, n]) => <li key={l}>{t(l, { n })}</li>)}</ul>
        {published && <p className="rounded-lg bg-warning-subtle px-3 py-2 text-warning-foreground">{E.confirmPublished}</p>}
        {warns.length > 0 && (
          <div className="rounded-lg bg-warning-subtle px-3 py-2 text-xs text-warning-foreground">
            <p className="font-medium">{E.canSave}</p>
            <ul className="mt-1 list-disc pl-4">{warns.map(([l, ids]) => <li key={l}>{l} ({ids.length})</li>)}</ul>
          </div>
        )}
        <p className="text-xs text-muted-foreground">{E.note} {E.confirmBackup}</p>
      </div>
    </ConfirmDialog>
  );
}

export function AutoLayoutDialog({ open, busy, dirty, onCancel, onConfirm }: { open: boolean; busy: boolean; dirty: boolean; onCancel: () => void; onConfirm: () => void }) {
  const E = useT().m.layout3d.w3d.editor;
  return (
    <ConfirmDialog open={open} busy={busy} onCancel={onCancel} onConfirm={onConfirm} title={E.resetTitle}
      description={<>{E.resetBody} {E.confirmBackup}{dirty && <strong className="mt-2 block font-medium text-warning-foreground">{E.resetUnsaved}</strong>}</>}
      confirmLabel={E.autoLayout} cancelLabel={E.cancel} />
  );
}

const ZONE_RE = /^[A-Za-z0-9][A-Za-z0-9-]*$/; // same rule as the API (setup-racks)
const MAX_ADD = 20;

/** Add racks of one Rack Type to a zone: preview the codes first, then create. */
export function AddRackDialog({ open, wh, zones, onClose, onAdded }: {
  open: boolean; wh: WarehouseData; zones: string[]; onClose: () => void; onAdded: () => void | Promise<void>;
}) {
  const { m, t } = useT();
  const E = m.layout3d.w3d.editor;
  const [types, setTypes] = useState<RackTypeMaster[] | null>(null);
  const [typeId, setTypeId] = useState('');
  const [zone, setZone] = useState('');
  const [count, setCount] = useState('1');
  const [plan, setPlan] = useState<SetupRacksResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setPlan(null); setError(null); setCount('1');
    warehouseSpaceApi.rackTypes().then((x) => {
      const on = x.filter((y) => y.isActive);
      setTypes(on); setTypeId((id) => (on.some((y) => y.id === id) ? id : on[0]?.id ?? ''));
    }).catch((e) => { setTypes([]); setError(localizeError(e)); });
  }, [open]);

  const n = Number(count), name = zone.trim();
  const ready = !!typeId && ZONE_RE.test(name) && name.length <= 20 && Number.isInteger(n) && n >= 1 && n <= MAX_ADD;
  const edit = (f: () => void) => { f(); setPlan(null); setError(null); };
  const run = async () => {
    setBusy(true); setError(null);
    const body = { rackTypeId: typeId, zones: [{ name, racks: n }] };
    try {
      if (!plan) { setPlan(await warehouseSpaceApi.setupRacks(wh.id, { ...body, preview: true })); return; }
      const res = await warehouseSpaceApi.setupRacks(wh.id, body);
      await onAdded();
      toast.success(t(E.addDone, { n: res.totalRacks }));
      onClose();
    } catch (e) { setPlan(null); setError(t(E.addFailed, { msg: localizeError(e) })); } finally { setBusy(false); }
  };
  const row = (label: string, control: ReactNode, hint?: string) => (
    <label className="block text-sm text-foreground-secondary">{label}{control}{hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}</label>
  );
  return (
    <ConfirmDialog open={open} busy={busy} confirmDisabled={!ready} onCancel={() => { if (!busy) onClose(); }} onConfirm={run} tone="info" title={E.addTitle} description={E.addBody}
      confirmLabel={plan ? t(E.addConfirm, { n: plan.totalRacks }) : E.addPreview} cancelLabel={E.cancel}>
      <div className="mt-3 space-y-3">
        {types && !types.length && !error ? <p className="text-sm text-warning-foreground">{E.addNoTypes}</p> : (
          <>
            {row(E.type, (
              <select className={cn(field, 'mt-1')} value={typeId} disabled={busy || !types} onChange={(e) => edit(() => setTypeId(e.target.value))}>
                {(types ?? []).map((x) => <option key={x.id} value={x.id}>{x.code} · {x.name} · {t(E.typeGrid, { levels: x.levels, columns: x.columns })}</option>)}
              </select>
            ))}
            <div className="grid grid-cols-2 gap-3">
              {row(E.zone, <><Input className="mt-1" list="w3d-add-zones" value={zone} maxLength={20} disabled={busy} placeholder={E.zonePlaceholder} onChange={(e) => edit(() => setZone(e.target.value))} />
                <datalist id="w3d-add-zones">{zones.map((z) => <option key={z} value={z} />)}</datalist></>, E.addZoneHint)}
              {row(E.addCount, <Input className="mt-1" type="number" min={1} max={MAX_ADD} value={count} disabled={busy} onChange={(e) => edit(() => setCount(e.target.value))} />)}
            </div>
          </>
        )}
        {plan && <p className="rounded-lg bg-info-subtle px-3 py-2 text-sm text-info-foreground">{t(E.addPlan, { racks: plan.totalRacks, slots: plan.totalSlots, codes: plan.racks.map((r) => r.code).join(', ') })}</p>}
        {error && <p role="alert" className="text-sm text-danger-foreground">{error}</p>}
      </div>
    </ConfirmDialog>
  );
}

interface RackImpact { slots: number; layoutObjects: number; canDelete: boolean; blockers: { kind: string; count: number; message: string }[] }

/** Delete one rack: the API says first what still depends on it (stock, history, open moves). */
export function DeleteRackDialog({ rack, onClose, onDeleted }: { rack: PlacedRack['rack'] | null; onClose: () => void; onDeleted: () => void | Promise<void> }) {
  const { m, t } = useT();
  const E = m.layout3d.w3d.editor;
  const [impact, setImpact] = useState<RackImpact | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = rack?.id;
  useEffect(() => {
    setImpact(null); setError(null);
    if (!id) return;
    let off = false;
    warehouseMasterApi.impact('rack', id).then((x) => { if (!off) setImpact(x); }).catch((e) => { if (!off) setError(localizeError(e)); });
    return () => { off = true; };
  }, [id]);
  const why = (b: RackImpact['blockers'][number]) => {
    const text = (E as Record<string, string>)[`block${b.kind}`];
    return text ? t(text, { n: b.count }) : b.message;
  };
  const run = async () => {
    if (!rack || !impact?.canDelete) return;
    setBusy(true); setError(null);
    try {
      await warehouseSpaceApi.deleteRack(rack.id);
      await onDeleted();
      toast.success(t(E.deleteDone, { code: rack.code }));
      onClose();
    } catch (e) { setError(t(E.deleteFailed, { msg: localizeError(e) })); } finally { setBusy(false); }
  };
  return (
    <ConfirmDialog open={!!rack} busy={busy} confirmDisabled={!impact?.canDelete} onCancel={() => { if (!busy) onClose(); }} onConfirm={run} tone="danger"
      title={t(E.deleteTitle, { code: rack?.code ?? '' })} confirmLabel={E.remove} cancelLabel={E.cancel}>
      <div className="mt-3 text-sm text-foreground-secondary">
        {!impact && !error && <p className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> {E.deleteChecking}</p>}
        {impact?.canDelete && <p>{t(E.deleteBody, { slots: impact.slots })}{impact.layoutObjects > 0 && ` ${E.deleteDrawing}`}</p>}
        {impact && !impact.canDelete && (
          <><p className="font-medium text-danger-foreground">{E.deleteBlocked}</p><ul className="mt-1 list-disc pl-5">{impact.blockers.map((b) => <li key={b.kind}>{why(b)}</li>)}</ul></>
        )}
        {error && <p role="alert" className="text-danger-foreground">{error}</p>}
      </div>
    </ConfirmDialog>
  );
}
