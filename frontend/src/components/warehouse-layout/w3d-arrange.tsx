'use client';

// F6: toolbar over the 3D view while racks are being arranged, and the
// "back to auto layout" confirmation. Drawings on the Floor Plan only: nothing
// here changes a rack, slot or stock row.

import { Loader2, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n';

export function ArrangeBar({ top, snap, selected, racks, pickedRack, onFindRack, zoneMode, onZoneMode, onRotate, outside, overlap, hasFloor, saving, canReset, onSave, onCancel, onReset }: {
  /** Distance from the top of the stage (px). */
  top: number;
  snap: number;
  selected: number;
  /** Every rack on the floor, for the "go to rack" list. */
  racks: { id: string; code: string; zone: string | null }[];
  /** The rack picked from the list (empty while a whole zone or nothing is picked). */
  pickedRack: string;
  /** Picked from the list: select that rack and glide the camera to it. */
  onFindRack: (rackId: string) => void;
  zoneMode: boolean;
  onZoneMode: (zone: boolean) => void;
  onRotate: () => void;
  outside: number;
  overlap: number;
  /** The warehouse size is known (racks are checked against the floor). */
  hasFloor: boolean;
  saving: boolean;
  /** There are rack drawings made by 3D to remove. */
  canReset: boolean;
  onSave: () => void;
  onCancel: () => void;
  onReset: () => void;
}) {
  const { m, t } = useT();
  const A = m.layout3d.w3d.arrange;
  const problems = outside + overlap;
  const seg = (on: boolean) => cn('px-2.5 py-1 text-xs font-medium transition-colors',
    on ? 'bg-primary text-white' : 'bg-card text-foreground-secondary hover:bg-muted');
  // Racks grouped by zone, so a code is easy to find in a long list.
  const zones = [...new Set(racks.map((r) => r.zone ?? ''))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const byCode = (a: { code: string }, b: { code: string }) => a.code.localeCompare(b.code, undefined, { numeric: true });
  return (
    <div style={{ top }} role="region" aria-label={A.title}
      className="absolute inset-x-3 z-40 mx-auto w-auto max-w-2xl rounded-xl bg-card/95 p-3 text-sm text-foreground-secondary shadow-md ring-1 ring-border sm:w-fit">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p className="font-semibold text-foreground">{A.title}</p>
        <p className="text-xs text-muted-foreground">{t(A.hint, { step: snap })}</p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">{A.moveLabel}</span>
        <div className="inline-flex overflow-hidden rounded-lg ring-1 ring-border">
          <button type="button" className={seg(!zoneMode)} aria-pressed={!zoneMode} onClick={() => onZoneMode(false)}>{A.moveRack}</button>
          <button type="button" className={seg(zoneMode)} aria-pressed={zoneMode} onClick={() => onZoneMode(true)}>{A.moveZone}</button>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onRotate} disabled={!selected || saving}>
          <RotateCw className="h-3.5 w-3.5" /> {A.rotate}
        </Button>
        <span className="text-xs text-muted-foreground">{selected ? t(A.selected, { n: selected }) : A.noneSelected}</span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="text-xs text-muted-foreground" htmlFor="w3d-find-rack">{A.findLabel}</label>
        <select id="w3d-find-rack" value={pickedRack} disabled={saving || !racks.length}
          onChange={(e) => { if (e.target.value) onFindRack(e.target.value); }}
          className="h-8 max-w-[14rem] rounded-lg border border-border bg-card px-2 text-xs text-foreground-secondary disabled:text-muted-foreground">
          <option value="">{A.findPlaceholder}</option>
          {zones.map((z) => (
            <optgroup key={z || 'none'} label={z || A.findNoZone}>
              {racks.filter((r) => (r.zone ?? '') === z).sort(byCode).map((r) => (
                <option key={r.id} value={r.id}>{r.code}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <p className={cn('mt-2 text-xs', problems ? 'font-medium text-danger-foreground' : 'text-primary')} role="status">
        {problems
          ? [outside ? t(A.outside, { n: outside }) : '', overlap ? t(A.overlap, { n: overlap }) : ''].filter(Boolean).join(' · ')
          : A.ok}
        {!hasFloor && <span className="ml-2 font-normal text-muted-foreground">· {A.noFloor}</span>}
      </p>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
        <button type="button" onClick={onReset} disabled={!canReset || saving}
          className="text-xs font-medium text-foreground-secondary underline disabled:text-muted-foreground disabled:no-underline">
          {A.reset}
        </button>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={saving}>{A.cancel}</Button>
          <Button type="button" size="sm" onClick={onSave} disabled={saving || problems > 0}
            className="bg-primary text-white hover:bg-primary-hover">
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {saving ? A.saving : A.save}
          </Button>
        </div>
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">{A.note}</p>
    </div>
  );
}

export function ResetLayoutDialog({ open, busy, onCancel, onConfirm }: { open: boolean; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const { m } = useT();
  const A = m.layout3d.w3d.arrange;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onCancel(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{A.resetTitle}</DialogTitle></DialogHeader>
        <p className="text-sm text-foreground-secondary">{A.resetBody}</p>
        <p className="text-xs text-muted-foreground">{A.note}</p>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={busy}>{A.cancel}</Button>
          <Button onClick={onConfirm} disabled={busy} className="bg-primary text-white hover:bg-primary-hover">
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {A.reset}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
