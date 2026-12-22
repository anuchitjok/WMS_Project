'use client';

// Warehouse Operations — Floor Plan tab.
// Sprint 4 shipped the read-only view; Sprint 5 adds the editor behind a mode
// toggle that only SYSTEM_ADMIN / WAREHOUSE_MANAGER can reach (the API enforces
// the same roles — this only avoids offering a control that would 403).
//
// Editing is local and flushed in ONE batch request per save. The app is behind
// a global 100 req/min throttle, so a request per drag is not an option.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// `Map` is aliased: the bare name would shadow the global Map constructor,
// which this file uses for the occupancy lookup.
import {
  Map as MapIcon, AlertTriangle, RefreshCw, Link2Off, Info, Pencil, Eye, Plus, Link2, Unlink,
  Rows3, Printer, ListChecks, LayoutGrid, Loader2, ArrowRight, CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  layoutApi, localizeError,
  type LayoutResponse, type LayoutObject, type LayoutObjectType, type LayoutOccupancy,
  type LayoutProblem, type LayoutProblemsResponse, type PlaceRacksResult, type RackPlacementSkipReason,
  type WarehouseLayout,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { getT, useT } from '@/i18n';
import { useAuthStore } from '@/store/auth.store';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { useRealtime } from '@/hooks/use-realtime';
import { DiscardChangesDialog } from '@/components/ui/discard-changes-dialog';
import type { UserRole } from '@/types';
import { cn } from '@/lib/utils';
import { LayoutCanvas } from './layout-canvas';
import { OBJECT_STYLES } from './layout-object';
import { LayoutToolbar, SaveDrawingDialog } from './layout-toolbar';
import { PropertyPanel } from './property-panel';
import { useLayoutEditor } from './use-layout-editor';
import { LinkSlotDialog } from './link-slot-dialog';
import { PlanStatusBar } from './plan-status';
import { LocationInventoryPanel } from './location-inventory-panel';
import { printFloorPlan } from './print-floor-plan';

const EDIT_ROLES: UserRole[] = ['SYSTEM_ADMIN', 'WAREHOUSE_MANAGER'];
const TYPE_LABEL = (t: string) => t.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

// Sensible starting footprints, in grid units, per object type.
const DEFAULT_SIZE: Partial<Record<LayoutObjectType, [number, number]>> = {
  ZONE: [20, 14], RACK: [12, 4], SHELF: [6, 2], BIN: [2, 2], AISLE: [16, 2.5],
  STORAGE_AREA: [16, 10], RECEIVING_AREA: [12, 5], SHIPPING_AREA: [12, 5],
  STAGING_AREA: [10, 6], QC_AREA: [8, 5], WORK_AREA: [8, 5], CUSTOM_AREA: [8, 5],
  // RQ8 — a door is an OPENING, so it starts at the size of a real one: a 1.2 m
  // leaf in a 30 cm wall, not an area-sized box the user has to shrink.
  DOOR: [1.2, 0.3],
};

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-semibold text-foreground text-right tabular-nums">{v}</dd>
    </div>
  );
}

function ObjectInspector({ obj, unitLabel }: { obj: LayoutObject | null; unitLabel: string }) {
  if (!obj) {
    return (
      <div className="bg-card border border-border rounded-xl p-5 shadow-sm text-center">
        <MapIcon className="h-8 w-8 mx-auto text-muted-foreground" />
        <p className="mt-2 text-sm font-medium text-foreground-secondary">Object Details</p>
        <p className="text-xs text-muted-foreground">Select an object on the floor plan to inspect it</p>
      </div>
    );
  }
  const style = OBJECT_STYLES[obj.objectType];
  const linked = obj.slotId ?? obj.rackId;
  return (
    <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <span className="h-3.5 w-3.5 rounded-sm border" style={{ background: obj.color ?? style.fill, borderColor: style.stroke }} />
        <h2 className="text-sm font-semibold text-foreground uppercase tracking-wide">Object Details</h2>
      </div>
      <dl className="space-y-2">
        <Row k="Name" v={obj.name} />
        <Row k="Code" v={obj.code || '—'} />
        <Row k="Type" v={TYPE_LABEL(obj.objectType)} />
        <Row k="Status" v={obj.status === 'ACTIVE' ? 'Active' : TYPE_LABEL(obj.status)} />
        <Row k="Position" v={`${obj.x}, ${obj.y} ${unitLabel}`} />
        <Row k="Size" v={`${obj.width} × ${obj.height} ${unitLabel}`} />
        {obj.rotation > 0 && <Row k="Rotation" v={`${obj.rotation}°`} />}
        {obj.capacity != null && <Row k="Capacity" v={obj.capacity} />}
      </dl>
      <div className="mt-4 pt-3 border-t border-border">
        {linked ? (
          <p className="text-xs text-muted-foreground">Linked to a WMS location — live stock is shown below.</p>
        ) : (
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <Link2Off className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
            Not linked to a WMS location. Physical-only objects — areas, aisles, shelves — never link.
          </p>
        )}
      </div>
    </div>
  );
}

function Legend() {
  const groups: [string, string[]][] = [
    ['Storage', ['STORAGE_AREA', 'RACK', 'SHELF', 'BIN']],
    ['Inbound', ['RECEIVING_AREA']],
    ['Outbound', ['SHIPPING_AREA']],
    ['Handling', ['STAGING_AREA', 'WORK_AREA']],
    ['Quality', ['QC_AREA']],
    // RQ8 — DOOR joins AISLE under Structure: both are kept clear, neither is a region.
    ['Structure', ['ZONE', 'AISLE', 'DOOR', 'CUSTOM_AREA']],
  ];
  return (
    <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-foreground uppercase tracking-wide mb-3">Legend</h2>
      <div className="space-y-2">
        {groups.map(([label, types]) => (
          <div key={label} className="flex items-center gap-2">
            <span className="flex gap-1">
              {types.map((t) => {
                const s = OBJECT_STYLES[t as keyof typeof OBJECT_STYLES];
                return (
                  <span key={t} title={TYPE_LABEL(t)} className="h-3 w-3 rounded-sm border"
                    style={{ background: s.fill === 'transparent' ? '#fff' : s.fill, borderColor: s.stroke,
                             borderStyle: s.dashed ? 'dashed' : 'solid' }} />
                );
              })}
            </span>
            <span className="text-xs text-muted-foreground">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** "Name (CODE)" — the way a supervisor would say which object is meant. */
function objectLabel(name?: string | null, code?: string | null): string {
  const n = (name ?? '').trim();
  const c = (code ?? '').trim();
  if (n && c && n !== c) return `${n} (${c})`;
  return n || c || '—';
}

/**
 * RQ10 — the list of geometry problems on the plan.
 *
 * Every row is a WARNING (decision C5: the plan is a drawing, and a wrong
 * drawing never stops a save), so nothing in here blocks anything. The text is
 * built from the problem's `kind`, not from the server's English `message` —
 * that is kept only as the fallback for a kind this build does not know.
 *
 * Clicking a row selects the object and brings it into view on the canvas; for
 * the pair problems the SECOND object is its own button, so both sides are
 * reachable and named.
 */
function PlanProblemsDialog({ open, onOpenChange, data, loading, error, onRetry, onFocus }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: LayoutProblemsResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  /** Select the object and scroll it into view; also closes this dialog. */
  onFocus: (objectId: string) => void;
}) {
  const { m, t, fmt } = useT();
  const P = m.layout3d.floor.problems;
  const KIND = P.kind as Record<string, string | undefined>;
  const KIND_LABEL = P.kindLabel as Record<string, string | undefined>;

  const describe = (p: LayoutProblem) => {
    const template = KIND[p.kind];
    // An unknown kind (a newer server than this build) still has to say
    // something useful, so the server's own sentence is the fallback.
    if (!template) return p.message;
    return t(template, {
      name: objectLabel(p.objectName, p.objectCode),
      other: objectLabel(p.otherName, p.otherCode),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <ListChecks className="w-4 h-4 text-warning-foreground" /> {P.title}
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> {P.loading}
          </p>
        ) : error ? (
          <div className="py-4">
            <p className="text-sm text-foreground-secondary">{error}</p>
            <Button variant="outline" size="sm" className="mt-3 gap-1.5 bg-card" onClick={onRetry}>
              <RefreshCw className="w-4 h-4" /> {P.retry}
            </Button>
          </div>
        ) : !data || data.layoutId === null ? (
          <p className="py-6 text-sm text-muted-foreground">{P.noLayout}</p>
        ) : (
          <div className="space-y-3">
            {/* 5 — when the extent is unknown the boundary check was skipped, and
                the user must not read an empty list as "everything is inside". */}
            {data.floor.source === 'NONE' && (
              <p className="flex items-start gap-2 rounded-lg border border-warning-border bg-warning-subtle p-3 text-xs text-warning-foreground">
                <AlertTriangle className="mt-px h-4 w-4 flex-shrink-0" />
                <span>{P.noFloor}</span>
              </p>
            )}
            {data.floor.source === 'CANVAS' && (
              <p className="flex items-start gap-2 rounded-lg border border-border bg-background p-3 text-xs text-foreground-secondary">
                <Info className="mt-px h-4 w-4 flex-shrink-0" />
                <span>{P.floorCanvas}</span>
              </p>
            )}

            {data.counts.total === 0 ? (
              <p className="flex items-start gap-2 py-4 text-sm text-foreground-secondary">
                <CheckCircle2 className="mt-px h-4 w-4 flex-shrink-0 text-primary" />
                <span>{P.clean}</span>
              </p>
            ) : (
              <ul className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
                {data.problems.map((p, i) => (
                  <li key={`${p.kind}-${p.objectId}-${p.otherId ?? i}`}
                    className="rounded-lg border border-border bg-card p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <span className="inline-block rounded-full bg-warning-subtle px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-warning-foreground">
                          {KIND_LABEL[p.kind] ?? p.kind}
                        </span>
                        <p className="mt-1.5 text-sm leading-relaxed text-foreground-secondary">{describe(p)}</p>
                        {/* 3 — both sides of a pair problem, each one reachable. */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <button type="button" onClick={() => onFocus(p.objectId)}
                            title={P.goTo}
                            className="rounded-md border border-border px-2 py-0.5 font-medium text-foreground-secondary hover:border-success-border hover:bg-accent hover:text-primary">
                            {TYPE_LABEL(p.objectType)}: {objectLabel(p.objectName, p.objectCode)}
                          </button>
                          {p.otherId && (
                            <>
                              <ArrowRight className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                              <button type="button" onClick={() => onFocus(p.otherId!)}
                                title={t(P.showOther, { name: objectLabel(p.otherName, p.otherCode) })}
                                className="rounded-md border border-border px-2 py-0.5 font-medium text-foreground-secondary hover:border-success-border hover:bg-accent hover:text-primary">
                                {TYPE_LABEL(p.otherType ?? '')}: {objectLabel(p.otherName, p.otherCode)}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <p className="flex items-start gap-2 border-t border-border pt-3 text-[11px] leading-relaxed text-muted-foreground">
              <Info className="mt-px h-3.5 w-3.5 flex-shrink-0" />
              <span>{P.subtitle}</span>
            </p>
            {data.counts.total > 0 && (
              <p className="text-[11px] tabular-nums text-muted-foreground">
                {t(P.badgeAria, { count: fmt.number(data.counts.total, 0) })}
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{P.close}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const SKIP_ORDER: RackPlacementSkipReason[] = ['ALREADY_DRAWN', 'NO_SIZE', 'NO_ROOM'];

/**
 * RQ27 — place every unplaced rack on the plan in one action.
 *
 * The dry run always goes first: opening this dialog computes the positions and
 * writes NOTHING, so the user sees how many would be drawn and how many skipped
 * (and why) before committing. Only the confirm button writes.
 *
 * It also says plainly that there is no one-click undo: auto-placed racks are
 * tagged `source: "auto-place"`, and "Back to auto layout" removes only the
 * drawings the 3D view made.
 */
function PlaceRacksDialog({ open, onOpenChange, warehouseId, version, onPlaced }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouseId: string;
  /** Layout version last read; sent so a stale write comes back as 409. */
  version: number;
  onPlaced: (res: PlaceRacksResult) => void;
}) {
  const { m, t, fmt } = useT();
  const R = m.layout3d.floor.placeRacks;
  const REASON = R.reason as Record<string, string | undefined>;

  const [preview, setPreview] = useState<PlaceRacksResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dryRun = useCallback(async () => {
    setBusy(true); setError(null); setPreview(null);
    try {
      setPreview(await layoutApi.placeRacks(warehouseId, { version, dryRun: true }));
    } catch (e: any) {
      setError(e?.status === 409 ? R.stale : localizeError(e));
    } finally {
      setBusy(false);
    }
  }, [warehouseId, version, R.stale]);

  // Re-run on every open: racks and the plan may have changed since last time.
  useEffect(() => { if (open) void dryRun(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = useCallback(async () => {
    setPlacing(true); setError(null);
    try {
      const res = await layoutApi.placeRacks(warehouseId, { version, dryRun: false });
      toast.success(t(R.done, {
        placed: fmt.number(res.placed.length, 0),
        skipped: fmt.number(res.skipped.length, 0),
      }));
      onPlaced(res);
      onOpenChange(false);
    } catch (e: any) {
      // 5 — a version clash means someone else saved first. Say so rather than
      // silently overwriting or losing the user's work.
      setError(e?.status === 409 ? R.stale : localizeError(e));
    } finally {
      setPlacing(false);
    }
  }, [warehouseId, version, onPlaced, onOpenChange, R.stale, R.done, t, fmt]);

  const willPlace = preview?.placed.length ?? 0;
  const skipped = preview?.skipped ?? [];
  const byReason = SKIP_ORDER
    .map((reason) => ({ reason, count: skipped.filter((s) => s.reason === reason).length }))
    .filter((r) => r.count > 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <LayoutGrid className="w-4 h-4 text-primary" /> {R.title}
          </DialogTitle>
        </DialogHeader>

        {busy ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> {R.checking}
          </p>
        ) : error ? (
          <div className="py-4">
            <p className="text-sm text-foreground-secondary">{error}</p>
            <Button variant="outline" size="sm" className="mt-3 gap-1.5 bg-card" onClick={dryRun}>
              <RefreshCw className="w-4 h-4" /> {R.retry}
            </Button>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-foreground-secondary">
            <p className="font-medium text-foreground">
              {willPlace > 0 ? t(R.willPlace, { count: fmt.number(willPlace, 0) }) : R.willPlaceNone}
            </p>

            {byReason.length > 0 && (
              <div className="rounded-lg border border-border bg-background p-3">
                <p className="text-xs font-semibold text-foreground-secondary">
                  {t(R.skippedTitle, { count: fmt.number(skipped.length, 0) })}
                </p>
                <ul className="mt-1.5 space-y-1">
                  {byReason.map((r) => (
                    <li key={r.reason} className="text-xs text-foreground-secondary">
                      {t(R.reasonCount, {
                        label: REASON[r.reason] ?? r.reason,
                        count: fmt.number(r.count, 0),
                      })}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="flex items-start gap-2 rounded-lg border border-success-border bg-accent p-3 text-primary">
              <Info className="mt-px h-4 w-4 flex-shrink-0" />
              <span>{R.drawingOnly}</span>
            </p>

            {willPlace > 0 && (
              <p className="flex items-start gap-2 rounded-lg border border-warning-border bg-warning-subtle p-3 text-xs leading-relaxed text-warning-foreground">
                <AlertTriangle className="mt-px h-4 w-4 flex-shrink-0" />
                <span>{R.noUndo}</span>
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={placing}>{R.cancel}</Button>
          <Button className="bg-primary hover:bg-primary-hover text-white"
            onClick={() => { void commit(); }}
            disabled={busy || placing || !!error || willPlace === 0}>
            {placing ? R.placing : t(R.confirm, { count: fmt.number(willPlace, 0) })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function FloorPlan({ warehouseId, onPreview3D }: {
  warehouseId: string;
  /** RQ13: show the plan — including unsaved edits — in the 3D tab. Nothing is saved. */
  onPreview3D?: (plan: { layout: WarehouseLayout; objects: LayoutObject[] }) => void;
}) {
  const user = useAuthStore((s) => s.user);
  const canEdit = !!user && EDIT_ROLES.includes(user.role);
  // RQ13: the same two roles may decide a plan; the API refuses self-approval.
  const canApprove = canEdit;

  const [data, setData] = useState<LayoutResponse | null>(null);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [creating, setCreating] = useState(false);
  const [occupancy, setOccupancy] = useState<LayoutOccupancy[]>([]);
  const [linkOpen, setLinkOpen] = useState(false);
  // RQ11: every save route — the button and Ctrl+S — goes through the dialog
  // that says the save is a drawing only.
  const [confirmSave, setConfirmSave] = useState(false);
  // RQ10 geometry warnings, and RQ27 bulk rack placement.
  const [problems, setProblems] = useState<LayoutProblemsResponse | null>(null);
  const [problemsOpen, setProblemsOpen] = useState(false);
  const [problemsLoading, setProblemsLoading] = useState(false);
  const [problemsError, setProblemsError] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id: string; nonce: number } | null>(null);
  const [placeOpen, setPlaceOpen] = useState(false);
  // RQ13 plan lifecycle (send for approval / decide).
  const [lifeBusy, setLifeBusy] = useState(false);
  const planRef = useRef<HTMLDivElement>(null);


  const { m, t, fmt } = useT();
  const F = m.layout3d.floor;

  const ed = useLayoutEditor();

  // Refreshes ONLY the live rollup — never the layout. This is what realtime
  // and the fallback poll call, and it must not touch `ed`: reloading objects
  // mid-edit would discard unsaved work.
  const refreshOccupancy = useCallback(async () => {
    if (!warehouseId) return;
    try {
      setOccupancy(await layoutApi.occupancy(warehouseId));
    } catch {
      // A failed refresh leaves the previous numbers on screen rather than
      // blanking the plan; the next signal or poll will try again.
    }
  }, [warehouseId]);

  const load = useCallback(async () => {
    if (!warehouseId) return;
    setLoading(true); setError(null);
    try {
      const res = await layoutApi.get(warehouseId);
      setData(res);
      setVersion(res.layout?.version ?? 0);
      ed.reset(res.objects);
      // Live rollup is a separate read so a slow inventory query never blocks
      // the drawing from appearing.
      layoutApi.occupancy(warehouseId).then(setOccupancy).catch(() => setOccupancy([]));
    } catch (e: any) {
      setData(null);
      setError(e?.message ?? 'Failed to load the floor plan');
    } finally {
      setLoading(false);
    }
  }, [warehouseId]); // eslint-disable-line

  /**
   * RQ10. A separate read on purpose: these are warnings, so a failure here must
   * never stop the plan from loading, being edited or being saved (decision C5).
   */
  const loadProblems = useCallback(async () => {
    if (!warehouseId) return;
    setProblemsLoading(true); setProblemsError(null);
    try {
      setProblems(await layoutApi.problems(warehouseId));
    } catch (e: unknown) {
      setProblems(null);
      setProblemsError(localizeError(e));
    } finally {
      setProblemsLoading(false);
    }
  }, [warehouseId]);

  useEffect(() => { setEditing(false); load(); void loadProblems(); }, [load, loadProblems]);

  // RQ13 — send the plan for approval, and decide one. Both reload, because the
  // server owns the status and the approval chain.
  const submitPlan = useCallback(async () => {
    setLifeBusy(true);
    try {
      await layoutApi.submitPlan(warehouseId);
      toast.success(getT().m.layout3d.floor.lifecycle.submitted);
      await load();
    } catch (e: any) { toast.error(localizeError(e)); } finally { setLifeBusy(false); }
  }, [warehouseId, load]);

  const decidePlan = useCallback(async (approved: boolean, notes?: string) => {
    setLifeBusy(true);
    try {
      await layoutApi.decidePlan(warehouseId, approved, notes);
      const L = getT().m.layout3d.floor.lifecycle;
      toast.success(approved ? L.approved : L.sentBack);
      await load();
    } catch (e: any) { toast.error(localizeError(e)); } finally { setLifeBusy(false); }
  }, [warehouseId, load]);


  /** RQ10: jump from a problem to the object it is about. */
  const focusObject = useCallback((objectId: string) => {
    ed.select([objectId]);
    setFocus({ id: objectId, nonce: Date.now() });
    setProblemsOpen(false);
  }, [ed]);

  // Keep the bins current. `inventory:update` covers receiving, putaway, status
  // changes and picking; `request:update` covers allocation, which flips stock to
  // RESERVED and therefore moves the Committed figure. Both are treated purely as
  // a "re-read" signal — see use-realtime for why the payloads aren't trusted.
  //
  // The poll is not belt-and-braces here: inventory.updateLocation and
  // transfer.complete emit no event at all, so relocating stock between bins is
  // ONLY caught by this timer.
  useRealtime(['inventory:update', 'request:update'], refreshOccupancy, {
    enabled: !!data?.layout,
  });

  // ── Save / discard ─────────────────────────────────────────────────────────

  const save = useCallback(async () => {
    if (!data?.layout || !ed.isDirty) return;
    setSaving(true);
    try {
      const res = await layoutApi.batchSave(data.layout.id, ed.buildPayload(version));
      setVersion(res.version);
      ed.saved(res.objects);
      setData((d) => (d && d.layout ? { ...d, layout: { ...d.layout, version: res.version }, objects: res.objects } : d));
      toast.success('Floor plan saved');
      // The drawing changed, so the warnings may have too. Never awaited: the
      // save has already succeeded whatever this read does.
      void loadProblems();
    } catch (e: any) {
      // A version clash means someone else saved while we were editing. Never
      // overwrite silently — tell the user and let them reload.
      toast.error(localizeError(e) || 'Save failed');
    } finally {
      setSaving(false);
    }
  }, [data, ed, version, loadProblems]);

  const discardAll = useCallback(() => {
    ed.reset(data?.objects ?? []);
    toast.info('Changes discarded');
  }, [data, ed]);

  const guard = useDiscardGuard(ed.isDirty, () => { discardAll(); setEditing(false); });

  const exitEditing = useCallback(() => {
    if (ed.isDirty) guard.requestClose();
    else setEditing(false);
  }, [ed.isDirty, guard]);

  // ── Editing actions ────────────────────────────────────────────────────────

  const addObject = useCallback((type: LayoutObjectType) => {
    const [w, h] = DEFAULT_SIZE[type] ?? [6, 4];
    // Drop new objects at a free-ish spot near the origin rather than on top of
    // whatever is already selected.
    const n = ed.objects.length;
    ed.add({
      objectType: type,
      name: TYPE_LABEL(type),
      x: Math.min(2 + (n % 5) * 3, Math.max(0, (data?.layout?.widthUnits ?? 60) - w)),
      y: Math.min(2 + Math.floor(n / 5) * 3, Math.max(0, (data?.layout?.heightUnits ?? 36) - h)),
      width: w, height: h,
    });
  }, [ed, data]);

  const deleteSelected = useCallback(() => {
    if (!ed.state.selection.length) return;
    ed.remove(ed.state.selection);
  }, [ed]);

  const duplicateSelected = useCallback(() => {
    if (!ed.state.selection.length) return;
    ed.duplicate(ed.state.selection);
  }, [ed]);

  // Keyboard shortcuts, active only while editing and not typing in a field.
  useEffect(() => {
    if (!editing) return;
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? ed.redo() : ed.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); ed.redo(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelected(); return; }
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); if (ed.isDirty) setConfirmSave(true); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); return; }
      if (e.key === 'Escape') ed.select([]);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, ed, duplicateSelected, deleteSelected, save]);

  // Native beforeunload as a last line of defence for a browser-level close.
  useEffect(() => {
    if (!ed.isDirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [ed.isDirty]);

  const createLayout = useCallback(async () => {
    setCreating(true);
    try {
      await layoutApi.create(warehouseId, {});
      toast.success('Floor plan created');
      await load();
      setEditing(true);
    } catch (e: any) {
      toast.error(localizeError(e) || 'Could not create the floor plan');
    } finally {
      setCreating(false);
    }
  }, [warehouseId, load]);

  /**
   * RQ27 — show the result straight away: the response carries the whole object
   * list, so the plan is refreshed from it rather than re-fetched. Safe because
   * the action is offered only with no unsaved edits (see the button below).
   */
  const applyPlaced = useCallback((res: PlaceRacksResult) => {
    if (res.layout) setVersion(res.layout.version);
    setData((d) => (d ? { ...d, layout: res.layout ?? d.layout, objects: res.objects } : d));
    ed.reset(res.objects);
    void loadProblems();
    layoutApi.occupancy(warehouseId).then(setOccupancy).catch(() => {});
  }, [ed, loadProblems, warehouseId]);

  const printPlan = useCallback(() => {
    if (!data?.layout) return;
    const ok = printFloorPlan({
      svg: planRef.current?.querySelector('svg') ?? null,
      layout: data.layout,
      warehouseName: data.warehouse.name,
      objects: ed.objects,
      occupancy,
    });
    if (!ok) toast.error('Pop-up blocked — allow pop-ups to print the floor plan');
  }, [data, ed.objects, occupancy]);

  const soleSelected = useMemo(
    () => (ed.selectedObjects.length === 1 ? ed.selectedObjects[0] : null),
    [ed.selectedObjects],
  );

  const occByObject = useMemo(() => new Map(occupancy.map((o) => [o.objectId, o])), [occupancy]);
  const takenSlotIds = useMemo(
    () => new Set(ed.objects.map((o) => o.slotId).filter(Boolean) as string[]),
    [ed.objects],
  );
  const orphanCount = useMemo(() => occupancy.filter((o) => o.orphaned).length, [occupancy]);
  const problemCount = problems?.counts.total ?? 0;

  // RQ11: of the objects this save is about to write, how many hold stock right
  // now — counted through parentObjectId, because a rack's stock sits in the
  // bins drawn inside it. Read-only: it only shapes what the dialog says.
  const dirtyWithStock = useMemo(() => {
    const live = new Set(occupancy.filter((o) => !o.orphaned && o.items > 0).map((o) => o.objectId));
    if (!live.size) return 0;
    const byId = new Map(ed.objects.map((o) => [o.id, o]));
    const holdsStock = (id: string) => {
      if (live.has(id)) return true;
      // Any descendant with stock counts: walk down from this object.
      return ed.objects.some((o) => {
        if (!live.has(o.id)) return false;
        let cur = o.parentObjectId;
        const seen = new Set<string>();
        while (cur && !seen.has(cur)) { if (cur === id) return true; seen.add(cur); cur = byId.get(cur)?.parentObjectId ?? null; }
        return false;
      });
    };
    return ed.state.dirty.filter(holdsStock).length;
  }, [occupancy, ed.objects, ed.state.dirty]);

  // ── Linking ────────────────────────────────────────────────────────────────

  const applyLinked = useCallback((updated: LayoutObject) => {
    // The link endpoint writes immediately, so reflect it locally WITHOUT
    // marking the object dirty — it is already persisted.
    ed.reset(ed.objects.map((o) => (o.id === updated.id ? { ...o, slotId: updated.slotId, rackId: updated.rackId } : o)));
    ed.select([updated.id]);
    layoutApi.occupancy(warehouseId).then(setOccupancy).catch(() => {});
  }, [ed, warehouseId]);

  const unlink = useCallback(async () => {
    if (!soleSelected) return;
    try {
      const updated = await layoutApi.unlink(soleSelected.id);
      toast.success('Unlinked. The WMS location itself is unchanged.');
      applyLinked(updated);
    } catch (e: any) { toast.error(localizeError(e) || 'Unlink failed'); }
  }, [soleSelected, applyLinked]);

  const generateBins = useCallback(async () => {
    if (!soleSelected) return;
    try {
      const res = await layoutApi.generateBins(soleSelected.id);
      toast.success(`Drew ${res.created} bin${res.created === 1 ? '' : 's'}${res.skipped ? `, skipped ${res.skipped} already drawn` : ''}`);
      await load();
    } catch (e: any) { toast.error(localizeError(e) || 'Could not generate bins'); }
  }, [soleSelected, load]);

  // ── Render ─────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
        <Skeleton className="xl:col-span-2 h-[600px] rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-card border border-border rounded-xl p-10 text-center shadow-sm">
        <AlertTriangle className="h-10 w-10 mx-auto text-warning-foreground" />
        <p className="mt-2 text-sm font-medium text-foreground-secondary">Floor plan unavailable</p>
        <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">{error}</p>
        <Button variant="outline" size="sm" className="mt-4 gap-1.5 bg-card" onClick={load}>
          <RefreshCw className="w-4 h-4" /> Try again
        </Button>
      </div>
    );
  }

  if (!data?.layout) {
    return (
      <div className="bg-card border border-border rounded-xl p-10 text-center shadow-sm">
        <MapIcon className="h-10 w-10 mx-auto text-muted-foreground" />
        <p className="mt-2 text-sm font-medium text-foreground-secondary">No floor plan for this warehouse yet</p>
        <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
          The physical layout is separate from the Warehouse → Rack → Slot structure.
        </p>
        {canEdit && (
          <Button size="sm" className="mt-4 gap-1.5 bg-primary hover:bg-primary-hover text-white"
            onClick={createLayout} disabled={creating}>
            <Plus className="w-4 h-4" /> {creating ? 'Creating…' : 'Create floor plan'}
          </Button>
        )}
      </div>
    );
  }

  const { layout } = data;
  // RQ13: a plan waiting for a decision is frozen — the API refuses writes too.
  const planPending = layout.status === 'PENDING';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
      <div className="xl:col-span-2 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-foreground uppercase tracking-wide">
            {data.warehouse.name} · Floor Plan
          </h2>
          <div className="flex items-center gap-2">
            {!editing && (
              <span className="rounded-full px-2 py-0.5 text-[10px] font-bold bg-muted text-muted-foreground">Read-only</span>
            )}
            {/* RQ10 — the count is on the control itself, so a plan with
                problems announces it without the user going looking. Amber, not
                red: these are warnings and the plan still saves. */}
            <Button variant="outline" size="sm"
              className={cn('h-8 gap-1.5 text-xs',
                problemCount > 0
                  ? 'border-warning-border bg-warning-subtle text-warning-foreground hover:bg-warning-subtle hover:text-warning-foreground'
                  : 'bg-card')}
              onClick={() => setProblemsOpen(true)}
              title={problemCount > 0 ? t(F.problems.badgeAria, { count: fmt.number(problemCount, 0) }) : F.problems.open}>
              {problemCount > 0 ? <AlertTriangle className="w-3.5 h-3.5" /> : <ListChecks className="w-3.5 h-3.5" />}
              {F.problems.open}
              {problemCount > 0 && (
                <span className="ml-0.5 rounded-full bg-warning px-1.5 text-[10px] font-bold tabular-nums text-white">
                  {fmt.number(problemCount, 0)}
                </span>
              )}
            </Button>
            {/* RQ27 — write roles only; the API enforces the same two roles.
                Disabled while there are unsaved edits, because the response
                replaces the whole object list. */}
            {canEdit && (
              <Button variant="outline" size="sm"
                className="hidden lg:inline-flex h-8 gap-1.5 bg-card text-xs"
                onClick={() => setPlaceOpen(true)} disabled={ed.isDirty}
                title={ed.isDirty ? F.placeRacks.dirty : F.placeRacks.open}>
                <LayoutGrid className="w-3.5 h-3.5" /> {F.placeRacks.open}
              </Button>
            )}
            <Button variant="outline" size="sm" className="h-8 gap-1.5 bg-card text-xs" onClick={printPlan}
              title="Print or save the whole floor plan as PDF">
              <Printer className="w-3.5 h-3.5" /> Print
            </Button>
            {/* Editing is hidden below lg: dragging a floor plan on a phone is
                not a usable gesture, so mobile is deliberately read-only. */}
            {canEdit && (
              editing ? (
                <Button variant="outline" size="sm" className="hidden lg:inline-flex h-8 gap-1.5 bg-card text-xs" onClick={exitEditing}>
                  <Eye className="w-3.5 h-3.5" /> Done editing
                </Button>
              ) : (
                <Button size="sm" className="hidden lg:inline-flex h-8 gap-1.5 bg-primary hover:bg-primary-hover text-white text-xs"
                  onClick={() => setEditing(true)}
                  disabled={planPending}
                  title={planPending ? F.lifecycle.frozen : undefined}>
                  <Pencil className="w-3.5 h-3.5" /> Edit layout
                </Button>
              )
            )}
            <Button variant="outline" size="sm" className="h-8 gap-1.5 bg-card text-xs"
              onClick={load} disabled={ed.isDirty}
              title={ed.isDirty ? 'Save or discard your changes first' : 'Reload'}>
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </Button>
          </div>
        </div>

        <PlanStatusBar
          layout={layout}
          approval={data.approval}
          canEdit={canEdit}
          canApprove={canApprove}
          isDirty={ed.isDirty}
          currentUserId={user?.id}
          busy={lifeBusy}
          onSubmit={submitPlan}
          onDecide={decidePlan}
          onPreview3D={onPreview3D ? () => onPreview3D({ layout, objects: ed.objects }) : undefined}
        />

        {orphanCount > 0 && (
          <p className="flex items-start gap-2 rounded-xl border border-warning-border bg-warning-subtle p-3 text-xs text-warning-foreground">
            <AlertTriangle className="h-4 w-4 mt-px flex-shrink-0" />
            <span>
              {orphanCount === 1
                ? 'A drawn bin points at a WMS slot that has been deleted in Warehouse Master. It is struck through on the plan — re-link it or remove it.'
                : `${orphanCount} drawn bins point at WMS slots that have been deleted in Warehouse Master. They are struck through on the plan — re-link or remove them.`}
            </span>
          </p>
        )}

        {editing && (
          <LayoutToolbar
            onAdd={addObject}
            onUndo={ed.undo} onRedo={ed.redo}
            onDuplicate={duplicateSelected} onDelete={deleteSelected}
            onSave={() => setConfirmSave(true)} onDiscard={discardAll}
            canUndo={ed.canUndo} canRedo={ed.canRedo}
            hasSelection={ed.state.selection.length > 0}
            isDirty={ed.isDirty} saving={saving}
            snapEnabled={snapEnabled} onToggleSnap={() => setSnapEnabled((v) => !v)}
          />
        )}

        {ed.objects.length === 0 && !editing ? (
          <div className="bg-card border border-border rounded-xl p-10 text-center shadow-sm">
            <MapIcon className="h-10 w-10 mx-auto text-muted-foreground" />
            <p className="mt-2 text-sm font-medium text-foreground-secondary">This floor plan is empty</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {layout.widthUnits} × {layout.heightUnits} {layout.unitLabel} canvas · no objects drawn yet
            </p>
          </div>
        ) : (
          <div ref={planRef}>
            <LayoutCanvas
              layout={layout}
              objects={ed.objects}
              selectedIds={ed.state.selection}
              onSelect={ed.select}
              editable={editing}
              snapEnabled={snapEnabled}
              onCheckpoint={ed.checkpoint}
              onPatch={ed.patch}
              occupancyByObject={occByObject}
              focus={focus}
            />
          </div>
        )}
      </div>

      <div className="space-y-4 xl:sticky xl:top-4">
        {editing ? (
          <>
            <PropertyPanel objects={ed.selectedObjects} unitLabel={layout.unitLabel} onPatch={ed.patch} />
            {soleSelected && (
              <LinkControls
                object={soleSelected}
                onLink={() => setLinkOpen(true)}
                onUnlink={unlink}
                onGenerateBins={generateBins}
              />
            )}
          </>
        ) : (
          <>
            <ObjectInspector obj={soleSelected} unitLabel={layout.unitLabel} />
            {soleSelected?.slotId && (
              <LocationInventoryPanel object={soleSelected} occupancy={occByObject.get(soleSelected.id)} />
            )}
          </>
        )}
        <Legend />
        <p className={cn('flex items-start gap-2 px-1 text-[11px] leading-relaxed text-muted-foreground')}>
          <Info className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
          The floor plan shows where things physically sit. Stock quantities always come from the WMS location on the Control Center tab.
        </p>
      </div>

      <SaveDrawingDialog
        open={confirmSave}
        onOpenChange={setConfirmSave}
        onConfirm={() => { void save(); }}
        dirtyWithStock={dirtyWithStock}
      />

      <PlanProblemsDialog
        open={problemsOpen}
        onOpenChange={setProblemsOpen}
        data={problems}
        loading={problemsLoading}
        error={problemsError}
        onRetry={() => { void loadProblems(); }}
        onFocus={focusObject}
      />

      <PlaceRacksDialog
        open={placeOpen}
        onOpenChange={setPlaceOpen}
        warehouseId={warehouseId}
        version={version}
        onPlaced={applyPlaced}
      />

      <DiscardChangesDialog
        open={guard.confirming}
        onKeepEditing={guard.keepEditing}
        onDiscard={guard.confirmDiscard}
      />

      <LinkSlotDialog
        open={linkOpen}
        object={soleSelected}
        warehouseId={warehouseId}
        takenSlotIds={takenSlotIds}
        onClose={() => setLinkOpen(false)}
        onLinked={applyLinked}
      />
    </div>
  );
}

// Link controls for the selected object. Linking writes immediately through its
// own endpoint rather than riding the batch save, because it is validated
// server-side against the live WMS and must not be undoable into a stale state.
function LinkControls({ object, onLink, onUnlink, onGenerateBins }: {
  object: LayoutObject;
  onLink: () => void;
  onUnlink: () => void;
  onGenerateBins: () => void;
}) {
  const linkable = object.objectType === 'BIN' || object.objectType === 'RACK';
  const linked = !!(object.slotId ?? object.rackId);

  return (
    <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-foreground uppercase tracking-wide mb-3">WMS Link</h2>

      {!linkable ? (
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <Link2Off className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
          {TYPE_LABEL(object.objectType)} is physical-only. Only bins and racks link to a WMS location.
        </p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground mb-3">
            {linked
              ? `Linked to a WMS ${object.slotId ? 'slot' : 'rack'}. Unlinking removes the reference only — the location itself is untouched.`
              : `Not linked. A ${object.objectType === 'BIN' ? 'bin links to a slot' : 'rack links to a rack'} in the same warehouse.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="h-8 gap-1.5 bg-card text-xs" onClick={onLink}>
              <Link2 className="w-3.5 h-3.5" /> {linked ? 'Change link' : 'Link location'}
            </Button>
            {linked && (
              <Button size="sm" variant="outline" className="h-8 gap-1.5 bg-card text-xs" onClick={onUnlink}>
                <Unlink className="w-3.5 h-3.5" /> Unlink
              </Button>
            )}
            {object.objectType === 'RACK' && object.rackId && (
              <Button size="sm" className="h-8 gap-1.5 bg-primary hover:bg-primary-hover text-white text-xs" onClick={onGenerateBins}>
                <Rows3 className="w-3.5 h-3.5" /> Draw bins from slots
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
