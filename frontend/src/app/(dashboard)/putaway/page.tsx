'use client';

import { useEffect, useState, useCallback } from 'react';
import { MapPin, CheckCircle2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { putawayApi, warehouseApi, type PutawaySuggestion, type PutawaySuggestions } from '@/lib/api';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { DiscardChangesDialog } from '@/components/ui/discard-changes-dialog';
import { LengthInput, LengthUnitPicker } from '@/components/ui/length-input';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { hasUnsavedChanges } from '@/lib/utils';
import { useT } from '@/i18n';

type FitResult = Awaited<ReturnType<typeof putawayApi.fitCheck>> | null;

const BLANK_BOX_FORM = { length: '', width: '', height: '' };

/** Box-size text (centimetres, as the fit check expects) -> a number for <LengthInput>. */
const cmOf = (v: string) => (v === '' || !Number.isFinite(Number(v)) ? undefined : Number(v));
const BLANK_LOC = { warehouseId: '', rackId: '', slotId: '' };
type Loc = typeof BLANK_LOC;
const SELECT_CLS = 'h-9 w-full rounded-md border border-border bg-card px-2 text-sm disabled:bg-background disabled:text-muted-foreground';

export default function PutawayPage() {
  const { m, t } = useT();
  const P = m.putaway;
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState<any>(null); // item awaiting confirm in the dialog
  const [box, setBox] = useState(BLANK_BOX_FORM);
  const [fit, setFit] = useState<FitResult>(null);
  const [checking, setChecking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Destination: a slot is required (Warehouse → Rack → Slot). Pre-filled from
  // the location recorded at receiving, and changeable here.
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [loc, setLoc] = useState<Loc>(BLANK_LOC);
  // RQ15/RQ21: where this quantity could go, worked out by the server.
  const [sug, setSug] = useState<PutawaySuggestions | null>(null);
  const [sugLoading, setSugLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await putawayApi.pending()); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { warehouseApi.list().then(setWarehouses).catch(() => setWarehouses([])); }, []);

  const racks: any[] = warehouses.find((w) => w.id === loc.warehouseId)?.racks ?? [];
  const slots: any[] = racks.find((r) => r.id === loc.rackId)?.slots ?? [];

  function openConfirm(item: any) {
    setTarget(item);
    setBox(BLANK_BOX_FORM);
    setFit(null);
    setLoc({ warehouseId: item.warehouseId ?? '', rackId: item.rackId ?? '', slotId: item.slotId ?? '' });
    // Suggestions are advisory: a failure here must never stop someone putting
    // stock away, so the list simply stays empty.
    setSug(null);
    setSugLoading(true);
    putawayApi.suggestions(item.id, item.warehouseId ?? undefined)
      .then((r) => setSug(r))
      .catch(() => setSug(null))
      .finally(() => setSugLoading(false));
  }

  /** Take a suggestion: it carries the whole Warehouse -> Rack -> Slot path. */
  function useSuggestion(s: PutawaySuggestion) {
    setLoc({ warehouseId: s.warehouseId, rackId: s.rackId, slotId: s.slotId });
    setFit(null);
  }

  function changeLoc(next: Partial<Loc>) {
    setLoc((l) => ({ ...l, ...next }));
    setFit(null); // fit was checked against the previous slot
  }

  async function runFitCheck() {
    if (!loc.slotId || !box.length || !box.width || !box.height) return;
    setChecking(true);
    try {
      const res = await putawayApi.fitCheck(loc.slotId, { length: +box.length, width: +box.width, height: +box.height });
      setFit(res);
    } catch (e: any) { toast.error(e.message); } finally { setChecking(false); }
  }

  async function doConfirm() {
    if (!target || !loc.slotId) return;
    setConfirming(true);
    try {
      await putawayApi.confirm(target.id, { warehouseId: loc.warehouseId, rackId: loc.rackId, slotId: loc.slotId });
      toast.success(P.done);
      setTarget(null);
      load();
    } catch (e: any) { toast.error(e.message); } finally { setConfirming(false); }
  }

  const hasBoxInput = box.length !== '' && box.width !== '' && box.height !== '';
  const boxGuard = useDiscardGuard(hasUnsavedChanges(box, BLANK_BOX_FORM), () => { setTarget(null); setBox(BLANK_BOX_FORM); setFit(null); setLoc(BLANK_LOC); });

  return (
    <div className="p-6 space-y-5">
      <PageHeader title={P.title} subtitle={P.subtitle} icon={MapPin} />
      <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-border bg-background">
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{P.table.stockItem}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{P.table.product}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{P.table.qty}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{P.table.suggested}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{P.table.status}</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{P.table.action}</th>
          </tr></thead>
          <tbody className="divide-y divide-border">
            {loading ? [...Array(4)].map((_, i) => <tr key={i}>{[...Array(6)].map((_, j) => <td key={j} className="px-4 py-3"><Skeleton className="h-4" /></td>)}</tr>)
              : rows.length === 0 ? <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">{P.empty}</td></tr>
              : rows.map((i) => (
                <tr key={i.id} className="hover:bg-muted">
                  <td className="px-4 py-3 font-mono text-xs">{i.serialNumber ?? i.batchNumber ?? i.id.slice(-8)}</td>
                  <td className="px-4 py-3"><span className="font-medium text-foreground">{i.product?.name}</span><br /><span className="text-xs text-muted-foreground">{i.product?.code}</span></td>
                  <td className="px-4 py-3 font-medium">{i.quantity}</td>
                  <td className="px-4 py-3 text-xs text-foreground-secondary">{[i.warehouse?.code, i.rack?.code, i.slot?.code].filter(Boolean).join(' › ') || '—'}</td>
                  <td className="px-4 py-3"><Badge variant="outline" className="bg-warning-subtle text-warning-foreground whitespace-nowrap">{P.pending}</Badge></td>
                  <td className="px-4 py-3"><Button size="sm" className="h-7 bg-primary hover:bg-primary-hover text-white" onClick={() => openConfirm(i)}>{P.confirmBtn}</Button></td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!target} onOpenChange={(o) => { if (!o) boxGuard.requestClose(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(P.dialogTitle, { code: target?.product?.code ?? '' })}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {/* RQ15 + RQ21 — the room this needs, and where it fits. Advisory: the
                three selects below still accept any live slot. */}
            <div className="rounded-xl border border-border bg-background/70 p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Label className="text-xs font-semibold text-foreground-secondary">{P.suggest.title}</Label>
                {sug && sug.hasProductSize && sug.need.totalVolumeM3 != null && (
                  <span className="text-xs text-muted-foreground">
                    {t(P.suggest.needs, {
                      qty: sug.need.quantity,
                      l: sug.item.box.lengthCm ?? '—', w: sug.item.box.widthCm ?? '—', h: sug.item.box.heightCm ?? '—',
                      volume: sug.need.totalVolumeM3.toFixed(3),
                    })}
                  </span>
                )}
              </div>

              {sugLoading && <p className="mt-2 text-xs text-muted-foreground">{P.suggest.loading}</p>}

              {!sugLoading && sug && !sug.hasProductSize && (
                <p className="mt-1 text-xs text-warning-foreground">{P.suggest.noProductSize}</p>
              )}

              {!sugLoading && sug && sug.suggestions.length === 0 && (
                <p className="mt-2 text-xs text-warning-foreground">{P.suggest.none}</p>
              )}

              {!sugLoading && sug && sug.suggestions.length > 0 && (
                <ul className="mt-2 space-y-1.5">
                  {sug.suggestions.slice(0, 5).map((x) => {
                    const chosen = loc.slotId === x.slotId;
                    return (
                      <li key={x.slotId}
                        className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-2.5 py-1.5 text-xs ${chosen ? 'border-success-border bg-accent' : 'border-border bg-card'}`}>
                        <span className="font-mono font-medium text-foreground">{x.slotCode}</span>
                        <span className="text-muted-foreground">{[x.rackCode, x.zone].filter(Boolean).join(' · ')}</span>
                        <span className="text-muted-foreground">{t(P.suggest.free, { free: x.free, capacity: x.capacity })}</span>
                        {x.holdsSameProduct && <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-medium text-primary">{P.suggest.sameProduct}</span>}
                        {x.fits === true && <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-foreground-secondary">{P.suggest.fits}{x.unitsBySize ? ` · ${t(P.suggest.holdsUnits, { n: x.unitsBySize })}` : ''}</span>}
                        {x.fits === null && <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{P.suggest.sizeUnknown}</span>}
                        <Button type="button" size="sm" variant={chosen ? 'default' : 'outline'}
                          className={`ml-auto h-6 px-2 text-[11px] ${chosen ? 'bg-primary text-white hover:bg-primary-hover' : 'bg-card'}`}
                          onClick={() => useSuggestion(x)}>
                          {P.suggest.use}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {!sugLoading && sug && (sug.skipped.full + sug.skipped.blocked + sug.skipped.tooSmall) > 0 && (
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  {t(P.suggest.skipped, { full: sug.skipped.full, blocked: sug.skipped.blocked, tooSmall: sug.skipped.tooSmall })}
                </p>
              )}
            </div>

            <div>
              <Label className="text-xs mb-1 block">{P.destination}</Label>
              <div className="grid grid-cols-3 gap-2">
                <select aria-label={P.warehouse} className={SELECT_CLS} value={loc.warehouseId}
                  onChange={(e) => changeLoc({ warehouseId: e.target.value, rackId: '', slotId: '' })}>
                  <option value="">{P.warehousePh}</option>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
                </select>
                <select aria-label={P.rack} className={SELECT_CLS} value={loc.rackId} disabled={!loc.warehouseId}
                  onChange={(e) => changeLoc({ rackId: e.target.value, slotId: '' })}>
                  <option value="">{P.rackPh}</option>
                  {racks.map((r) => <option key={r.id} value={r.id}>{r.code}</option>)}
                </select>
                <select aria-label={P.slot} className={SELECT_CLS} value={loc.slotId} disabled={!loc.rackId}
                  onChange={(e) => changeLoc({ slotId: e.target.value })}>
                  <option value="">{P.slotPh}</option>
                  {slots.map((sl) => (
                    <option key={sl.id} value={sl.id}>
                      {sl.code}{sl.capacity ? ` (${sl._count?.stockItems ?? 0}/${sl.capacity})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              {!loc.slotId && (
                <p className="text-xs text-warning-foreground mt-1">{P.chooseSlot}</p>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-xs mb-1 block">{P.boxSize}</Label>
                <LengthUnitPicker />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {/* Centimetres, as the fit check expects; shown in the user's unit (RQ1). */}
                <LengthInput aria-label={P.length} value={cmOf(box.length)} onChange={(cm) => { setBox((f) => ({ ...f, length: cm === undefined ? '' : String(cm) })); setFit(null); }} />
                <LengthInput aria-label={P.width} value={cmOf(box.width)} onChange={(cm) => { setBox((f) => ({ ...f, width: cm === undefined ? '' : String(cm) })); setFit(null); }} />
                <LengthInput aria-label={P.height} value={cmOf(box.height)} onChange={(cm) => { setBox((f) => ({ ...f, height: cm === undefined ? '' : String(cm) })); setFit(null); }} />
              </div>
            </div>

            {hasBoxInput && !fit && (
              <Button type="button" variant="outline" size="sm" className="w-full" onClick={runFitCheck} disabled={checking}>
                {checking ? P.checking : P.checkFit}
              </Button>
            )}

            {fit && !fit.hasSlotDimensions && (
              <p className="text-xs text-muted-foreground bg-background border border-border rounded-lg p-2.5">
                {t(P.noSize, { occupied: fit.occupied, capacity: fit.capacity })}
              </p>
            )}
            {fit && fit.hasSlotDimensions && fit.fits && (
              <p className="text-sm text-primary bg-accent border border-success-border rounded-lg p-2.5 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                {t(P.fits, { l: fit.slot.lengthCm, w: fit.slot.widthCm, h: fit.slot.heightCm, occupied: fit.occupied, capacity: fit.capacity })}
              </p>
            )}
            {fit && fit.hasSlotDimensions && !fit.fits && (
              <p className="text-sm text-warning-foreground bg-warning-subtle border border-warning-border rounded-lg p-2.5 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                {t(P.noFit, { l: fit.slot.lengthCm, w: fit.slot.widthCm, h: fit.slot.heightCm })}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={boxGuard.requestClose}>{m.common.actions.cancel}</Button>
            <Button
              onClick={doConfirm}
              disabled={confirming || !loc.slotId}
              className={fit && fit.hasSlotDimensions && !fit.fits ? 'bg-warning hover:bg-warning text-white' : 'bg-primary hover:bg-primary-hover text-white'}
            >
              {confirming ? P.confirming : fit && fit.hasSlotDimensions && !fit.fits ? P.confirmAnyway : P.confirmPutaway}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <DiscardChangesDialog open={boxGuard.confirming} onKeepEditing={boxGuard.keepEditing} onDiscard={boxGuard.confirmDiscard} />
    </div>
  );
}
