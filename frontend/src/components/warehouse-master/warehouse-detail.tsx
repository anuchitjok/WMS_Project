'use client';

// Right panel for a warehouse: size, space used/free, rack list, capacity planner.
import { useEffect, useState } from 'react';
import { Calculator, Layers, Pencil, Plus, Power, PowerOff, Ruler, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { warehouseSpaceApi, type CapacityPlan, type RackTypeMaster, type WarehouseSpaceSummary } from '@/lib/api-warehouse';
import { getT, useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { useLengthUnit } from '@/components/ui/length-input';
import { formatLength, lengthUnitLabel } from '@/lib/length';
import { Fact, Pill, rackCategoryOf, selectClass } from './shared';
import { PrintLocationLabelsButton } from '@/components/documents/print-location-labels-button';
import { SetupHealthCard } from '@/components/warehouse-layout/setup-health-card';
import { keyActivate } from '@/lib/a11y';

export function WarehouseDetail({ warehouse, space, rackTypes, isAdmin, canEditLayout, onEdit, onToggleActive, onAddRack, onSetup, onSelectRack }: {
  warehouse: any;
  space?: WarehouseSpaceSummary;
  rackTypes: RackTypeMaster[];
  isAdmin: boolean;
  canEditLayout: boolean;
  onEdit: () => void;
  onToggleActive: () => void;
  onAddRack: (templateId?: string) => void;
  /** Open the setup wizard (many racks at once). */
  onSetup?: () => void;
  onSelectRack: (rackId: string) => void;
}) {
  const { m, t, fmt } = useT();
  const unit = useLengthUnit();
  const wm = m.warehouseMaster;
  const sp = m.space;
  const m2 = (v: number | null | undefined, dp = 1) => (v == null ? '—' : t(sp.unit.m2, { value: fmt.number(v, dp) }));
  // Stored centimetres shown in the unit the user picked (RQ1) — no private conversion.
  const len = (v: number | null | undefined) =>
    (v == null ? '—' : formatLength(v, unit, { withUnit: false, format: fmt.number }));
  const w = warehouse;
  const hasSize = w.lengthCm != null && w.widthCm != null;

  return (
    <div className="space-y-4">
      {/* Header */}
      <section className="bg-card border border-border rounded-xl p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-semibold text-foreground">{w.code}</h2>
              {w.isActive ? <Pill tone="green">{wm.detail.active}</Pill> : <Pill>{wm.detail.inactive}</Pill>}
            </div>
            <p className="text-sm text-foreground-secondary">{w.name}{w.location ? ` · ${w.location}` : ''}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <PrintLocationLabelsButton target={{ warehouseIds: [w.id] }} fileName={`labels-${w.code}.pdf`} />
            {isAdmin && (
              <>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={onEdit}><Pencil className="w-4 h-4" /> {wm.actions.editWarehouse}</Button>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={onToggleActive}>
                  {w.isActive ? <><PowerOff className="w-4 h-4" /> {wm.actions.deactivate}</> : <><Power className="w-4 h-4" /> {wm.actions.activate}</>}
                </Button>
              </>
            )}
            {canEditLayout && onSetup && (
              <Button size="sm" variant="outline" className="gap-1.5" onClick={onSetup}><Wand2 className="w-4 h-4" /> {wm.actions.setupWizard}</Button>
            )}
            {canEditLayout && (
              <Button size="sm" className="gap-1.5 bg-primary hover:bg-primary-hover text-white" onClick={() => onAddRack()}><Plus className="w-4 h-4" /> {wm.actions.addRack}</Button>
            )}
          </div>
        </div>

        {/* Inactive is not deleted: everything stays here, it is just out of use (RQ5). */}
        {!w.isActive && <p className="mt-3 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground-secondary">{wm.warehouse.inactiveNote}</p>}

        {/* Missing / wrong master data (same check as the 3D page); a code opens the rack */}
        <div className="mt-4 empty:hidden"><SetupHealthCard wh={w} onRack={onSelectRack} showMasterLink={false} /></div>

        {/* Size */}
        <div className="mt-4 flex items-start gap-3 rounded-lg border border-border bg-background/60 p-3">
          <Ruler className="w-4 h-4 text-muted-foreground mt-0.5" />
          {hasSize ? (
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
              <Fact label={wm.warehouse.dimensions}>{len(w.lengthCm)} × {len(w.widthCm)} × {len(w.heightCm)} {lengthUnitLabel(unit)}</Fact>
              <Fact label={sp.summary.totalArea}>{m2(space?.totalAreaM2)}</Fact>
              <Fact label={sp.summary.usableArea}>{m2(space?.usableAreaM2)} <span className="text-xs text-muted-foreground">({t(sp.summary.usablePct, { pct: fmt.number(space?.dimensions.usableAreaPct ?? w.usableAreaPct ?? 100) })})</span></Fact>
              <Fact label={sp.summary.volume}>{space?.volumeM3 == null ? '—' : t(sp.unit.m3, { value: fmt.number(space.volumeM3, 1) })}</Fact>
            </dl>
          ) : (
            <div className="text-sm">
              <p className="font-medium text-foreground-secondary">{wm.warehouse.noSize}</p>
              <p className="text-muted-foreground">{wm.warehouse.noSizeHint}</p>
            </div>
          )}
        </div>
      </section>

      {/* Space */}
      <section className="bg-card border border-border rounded-xl p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-foreground mb-3">{sp.summary.title}</h3>
        {!space ? <p className="text-sm text-muted-foreground">{sp.summary.notAvailable}</p> : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Tile label={sp.summary.footprint} value={m2(space.rackFootprintM2)}
                sub={t(sp.summary.footprintSplit, { standard: fmt.number(space.standardFootprintM2, 1), pallet: fmt.number(space.palletFootprintM2, 1) })} />
              <Tile label={sp.summary.free} value={m2(space.freeAreaM2)} accent
                sub={space.usedAreaPct != null ? t(sp.summary.usedPct, { pct: fmt.number(space.usedAreaPct, 1) }) : undefined}
                pct={space.usedAreaPct} />
              <Tile label={sp.summary.capacityUsed}
                value={space.capacityUsedPct == null ? '—' : t(sp.unit.pct, { value: fmt.number(space.capacityUsedPct, 1) })}
                sub={space.slots.capacity > 0 ? t(sp.summary.capacityDetail, { qty: fmt.number(space.stockQty), capacity: fmt.number(space.slots.capacity) }) : sp.summary.noCapacity}
                pct={space.capacityUsedPct} />
            </div>
            <p className="mt-3 text-sm text-foreground-secondary">
              <span className="font-medium text-foreground">{sp.summary.slots}: {fmt.number(space.slots.total)}</span>
              {' · '}{t(sp.summary.slotsSplit, { empty: space.slots.empty, occupied: space.slots.occupied, reserved: space.slots.reserved, blocked: space.slots.blocked })}
            </p>
            {space.overAllocatedM2 > 0 && <p className="mt-2 text-sm text-warning-foreground">{t(sp.summary.over, { value: fmt.number(space.overAllocatedM2, 1) })}</p>}
            {space.racks.withoutSize > 0 && (
              <p className="mt-2 text-sm text-muted-foreground">{t(sp.summary.racksWithoutSize, { count: space.racks.withoutSize, codes: space.racks.withoutSizeCodes.slice(0, 8).join(', ') + (space.racks.withoutSizeCodes.length > 8 ? '…' : '') })}</p>
            )}
          </>
        )}
      </section>

      {/* Racks */}
      <section className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
        <h3 className="text-sm font-semibold text-foreground px-5 pt-4 pb-3 flex items-center gap-2"><Layers className="w-4 h-4 text-muted-foreground" /> {wm.warehouse.racks}</h3>
        {(w.racks ?? []).length === 0 ? <p className="px-5 pb-5 text-sm text-muted-foreground">{wm.warehouse.noRacks}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-background text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="text-left font-medium px-5 py-2">{wm.warehouse.rackCode}</th>
                  <th className="text-left font-medium px-3 py-2">{wm.warehouse.rackCategory}</th>
                  <th className="text-left font-medium px-3 py-2">{wm.warehouse.rackSize}</th>
                  <th className="text-right font-medium px-5 py-2">{wm.warehouse.rackSlots}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {w.racks.map((r: any) => {
                  const s = r.effectiveSize ?? r;
                  const known = s.lengthCm != null && s.widthCm != null;
                  return (
                    <tr key={r.id} className={cn('hover:bg-muted cursor-pointer', r.isActive === false && 'text-muted-foreground')} onClick={() => onSelectRack(r.id)} tabIndex={0} onKeyDown={keyActivate}>
                      <td className="px-5 py-2 font-medium text-foreground">
                        {r.code}{r.name ? <span className="ml-1 text-muted-foreground font-normal">· {r.name}</span> : null}
                        {r.isActive === false && <span className="ml-2 align-middle"><Pill>{wm.detail.inactive}</Pill></span>}
                      </td>
                      <td className="px-3 py-2 text-foreground-secondary">{wm.category[rackCategoryOf(r)]}</td>
                      <td className="px-3 py-2 text-foreground-secondary tabular-nums">{known ? `${fmt.number(s.lengthCm)} × ${fmt.number(s.widthCm)}${s.heightCm != null ? ` × ${fmt.number(s.heightCm)}` : ''}` : <span className="text-muted-foreground">{wm.warehouse.sizeUnknown}</span>}</td>
                      <td className="px-5 py-2 text-right tabular-nums text-foreground-secondary">{r._count?.slots ?? r.slots?.length ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CapacityPlanner warehouseId={w.id} rackTypes={rackTypes} canCreate={canEditLayout} onCreate={(id) => onAddRack(id)} refreshKey={space?.rackFootprintM2 ?? 0} />
    </div>
  );
}

function Tile({ label, value, sub, pct, accent }: { label: string; value: string; sub?: string; pct?: number | null; accent?: boolean }) {
  return (
    <div className={cn('rounded-lg border p-3', accent ? 'border-success-border bg-accent/50' : 'border-border')}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">{value}</p>
      {pct != null && (
        <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
          <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
        </div>
      )}
      {sub && <p className="mt-1.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

// ─── Capacity planner (plan 1.3) — numbers come from the backend ─────────────
function CapacityPlanner({ warehouseId, rackTypes, canCreate, onCreate, refreshKey }: {
  warehouseId: string; rackTypes: RackTypeMaster[]; canCreate: boolean; onCreate: (templateId: string) => void; refreshKey: number;
}) {
  const { m, t, fmt } = useT();
  const p = m.space.planner;
  const active = rackTypes.filter((r) => r.isActive);
  const [templateId, setTemplateId] = useState('');
  const [plan, setPlan] = useState<CapacityPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { setPlan(null); setTemplateId(''); }, [warehouseId]);
  useEffect(() => {
    if (!templateId) { setPlan(null); return; }
    let cancelled = false;
    setLoading(true); setError(null);
    warehouseSpaceApi.planner(warehouseId, templateId)
      .then((r) => { if (!cancelled) setPlan(r); })
      .catch((e) => { if (!cancelled) setError(e?.message ?? getT().m.errors.unexpected); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [warehouseId, templateId, refreshKey]);

  const s = plan?.slotSize;
  return (
    <section className="bg-card border border-border rounded-xl p-5 shadow-sm">
      <h3 className="text-sm font-semibold text-foreground flex items-center gap-2"><Calculator className="w-4 h-4 text-muted-foreground" /> {p.title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{p.hint}</p>
      {active.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{p.noTemplates}</p> : (
        <div className="mt-3 max-w-md">
          <label className="text-xs font-medium text-foreground-secondary block mb-1">{p.template}</label>
          <select className={selectClass} value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
            <option value="">{p.chooseTemplate}</option>
            {active.map((r) => <option key={r.id} value={r.id}>{r.code} · {r.name} ({m.warehouseMaster.category[r.category]})</option>)}
          </select>
        </div>
      )}
      {loading && <Skeleton className="h-24 mt-4" />}
      {error && <p className="mt-3 text-sm text-danger-foreground">{error}</p>}
      {plan && !loading && (
        <div className="mt-4 space-y-3">
          <div className="rounded-lg border border-success-border bg-accent/60 p-4">
            {plan.racksThatFit == null
              ? <p className="text-sm text-foreground-secondary">{p.fitUnknown}</p>
              : <p className="text-lg font-semibold text-primary">{t(p.fit, { count: fmt.number(plan.racksThatFit) })}</p>}
            <p className="mt-1 text-xs text-muted-foreground">{p.estimate}</p>
          </div>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Fact label={p.footprint}>{plan.templateFootprintM2 == null ? '—' : t(m.space.unit.m2, { value: fmt.number(plan.templateFootprintM2, 2) })}</Fact>
            <Fact label={p.slotsPerRack}>{t(p.slotsPerRackValue, { levels: plan.template.levels, columns: plan.template.columns, count: plan.slotsPerRack })}</Fact>
            <Fact label={p.slotSize}>
              {s && s.lengthCm != null ? (
                <>
                  {fmt.number(s.lengthCm)} × {fmt.number(s.widthCm)} × {fmt.number(s.heightCm)} cm
                  <span className="block text-xs text-muted-foreground">{t(m.space.unit.m2, { value: fmt.number(s.areaM2, 3) })} · {t(m.space.unit.m3, { value: fmt.number(s.volumeM3, 3) })}</span>
                </>
              ) : '—'}
            </Fact>
            <Fact label={p.slotsThatFit}>{plan.slotsThatFit == null ? '—' : fmt.number(plan.slotsThatFit)}</Fact>
          </dl>
          {plan.racksWithoutSize > 0 && <p className="text-sm text-muted-foreground">{t(p.unknownRacks, { count: plan.racksWithoutSize })}</p>}
          {canCreate && (
            <Button size="sm" className="gap-1.5 bg-primary hover:bg-primary-hover text-white" onClick={() => onCreate(templateId)}>
              <Plus className="w-4 h-4" /> {p.createLike}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
