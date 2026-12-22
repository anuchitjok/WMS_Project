'use client';

import { useState, useMemo } from 'react';
import {
  CheckCircle2, XCircle, AlertTriangle, MinusCircle,
  RotateCcw, Package, ShieldCheck, ClipboardList, Info,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { labelOf, useT, type Messages } from '@/i18n';
import { Field } from '@/components/ui/field';

type InspMsgs = Messages['receiving']['inspection'];
const IMPACT: Record<string, keyof InspMsgs> = {
  good: 'impactGood', doa: 'impactDoa', damaged: 'impactDamaged',
  short_qty: 'impactShort', wrong_item: 'impactWrong', missing_accessories: 'impactMissing',
};

// ─── Outcome config ──────────────────────────────────────────────────────────

type Outcome = 'good' | 'doa' | 'damaged' | 'short_qty' | 'wrong_item' | 'missing_accessories';

const OUTCOMES: {
  id: Outcome;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  border: string;
  activeColor: string;
  activeBorder: string;
  stockResult: string;
  severity: 'success' | 'error' | 'warning' | 'info';
}[] = [
  {
    id: 'good',
    icon: CheckCircle2,
    color: 'text-foreground-secondary',
    border: 'border-border bg-card hover:border-primary hover:bg-accent',
    activeColor: 'text-primary',
    activeBorder: 'border-primary bg-accent ring-2 ring-ring',
    stockResult: 'PENDING_INSPECTION',
    severity: 'success',
  },
  {
    id: 'doa',
    icon: XCircle,
    color: 'text-foreground-secondary',
    border: 'border-border bg-card hover:border-danger-border hover:bg-danger-subtle',
    activeColor: 'text-danger-foreground',
    activeBorder: 'border-destructive bg-danger-subtle ring-2 ring-danger',
    stockResult: 'RTV_PENDING',
    severity: 'error',
  },
  {
    id: 'damaged',
    icon: AlertTriangle,
    color: 'text-foreground-secondary',
    border: 'border-border bg-card hover:border-warning-border hover:bg-warning-subtle',
    activeColor: 'text-warning-foreground',
    activeBorder: 'border-warning-border bg-warning-subtle ring-2 ring-warning',
    stockResult: 'QUARANTINE',
    severity: 'warning',
  },
  {
    id: 'short_qty',
    icon: MinusCircle,
    color: 'text-foreground-secondary',
    border: 'border-border bg-card hover:border-info-border hover:bg-info-subtle',
    activeColor: 'text-info-foreground',
    activeBorder: 'border-info-border bg-info-subtle ring-2 ring-info',
    stockResult: 'PENDING_INSPECTION',
    severity: 'info',
  },
  {
    id: 'wrong_item',
    icon: RotateCcw,
    color: 'text-foreground-secondary',
    border: 'border-border bg-card hover:border-info-border hover:bg-info-subtle',
    activeColor: 'text-info-foreground',
    activeBorder: 'border-info-border bg-info-subtle ring-2 ring-info',
    stockResult: 'QUARANTINE',
    severity: 'error',
  },
  {
    id: 'missing_accessories',
    icon: Package,
    color: 'text-foreground-secondary',
    border: 'border-border bg-card hover:border-warning-border hover:bg-warning-subtle',
    activeColor: 'text-warning-foreground',
    activeBorder: 'border-warning-border bg-warning-subtle ring-2 ring-warning',
    stockResult: 'QUARANTINE',
    severity: 'warning',
  },
];

// ─── Per-item inspection form state ─────────────────────────────────────────

interface ItemState {
  inspectedQty: number;
  outcome: Outcome | null;
  notes: string;
  serial: string;
  batch: string;
}

// ─── Impact preview ──────────────────────────────────────────────────────────

function ImpactPreview({ outcome, qty }: { outcome: Outcome; qty: number }) {
  const cfg = OUTCOMES.find((o) => o.id === outcome)!;
  const { m, t } = useT();
  const I = m.receiving.inspection;
  const Icon = cfg.icon;
  const colors = {
    success: 'bg-accent border-success-border text-primary',
    error:   'bg-danger-subtle   border-danger-border   text-danger-foreground',
    warning: 'bg-warning-subtle border-warning-border text-warning-foreground',
    info:    'bg-info-subtle  border-info-border  text-info-foreground',
  }[cfg.severity];

  return (
    <div className={cn('rounded-lg border p-3 flex gap-3 items-start', colors)}>
      <Icon className="h-4 w-4 mt-0.5 flex-shrink-0" />
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide mb-0.5">{I.impact}</p>
        <p className="text-sm font-medium">{t(I[IMPACT[outcome]], { qty })}</p>
        <p className="text-xs mt-1 opacity-75">{I.stockStatusTo} <span className="font-mono font-semibold">{cfg.stockResult}</span>{outcome === 'short_qty' ? ` ${I.partial}` : ''}</p>
      </div>
    </div>
  );
}

// ─── Main component ──────────────────────────────────────────────────────────

interface InspectionWorkspaceProps {
  gr: any;
  onSubmit: (dto: {
    items: {
      itemId: string;
      inspectedQty: number;
      inspectionOutcome: string;
      inspectorNotes?: string;
      serialNumber?: string;
      batchNumber?: string;
    }[];
  }) => Promise<void>;
  onClose: () => void;
  busy: boolean;
}

export function InspectionWorkspace({ gr, onSubmit, onClose, busy }: InspectionWorkspaceProps) {
  const { m, t, fmt } = useT();
  const I = m.receiving.inspection;
  const F = m.receiving.form;
  const items: any[] = gr.items ?? [];

  // Per-item state keyed by GR item id
  const [states, setStates] = useState<Record<string, ItemState>>(() =>
    Object.fromEntries(
      items.map((it) => [
        it.id,
        {
          inspectedQty: Number(it.quantity ?? 1),
          outcome: null,
          notes: '',
          serial: it.serialNumber ?? '',
          batch: it.batchNumber ?? '',
        } satisfies ItemState,
      ]),
    ),
  );

  function update(itemId: string, patch: Partial<ItemState>) {
    setStates((s) => ({ ...s, [itemId]: { ...s[itemId], ...patch } }));
  }

  const allOutcomesSet = useMemo(
    () => items.every((it) => states[it.id]?.outcome !== null),
    [items, states],
  );

  async function handleSubmit() {
    if (!allOutcomesSet) return;
    await onSubmit({
      items: items.map((it) => {
        const s = states[it.id];
        return {
          itemId: it.id,
          inspectedQty: s.inspectedQty,
          inspectionOutcome: s.outcome!,
          inspectorNotes: s.notes || undefined,
          serialNumber: s.serial || undefined,
          batchNumber: s.batch || undefined,
        };
      }),
    });
  }

  return (
    <div className="border-t border-border bg-background/40">
      {/* Workspace header */}
      <div className="flex items-center gap-2 px-5 py-3 border-b border-border bg-card">
        <ClipboardList className="h-4 w-4 text-info-foreground" />
        <span className="text-sm font-semibold text-foreground">{I.workspace}</span>
        <span className="ml-1 text-xs text-muted-foreground">{t(I.toInspect, { count: items.length })}</span>
      </div>

      <div className="px-5 py-4 space-y-6">
        {items.map((item: any, idx: number) => {
          const s = states[item.id];
          if (!s) return null;
          const product = item.product;
          const isSerial = product?.serialControlled;
          const isBatch  = product?.batchControlled;

          return (
            <div key={item.id} className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">

              {/* ── Product Master panel ── */}
              <div className="bg-accent border-b border-success-border px-4 py-3">
                <div className="flex items-center gap-1.5 mb-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  <span className="text-[10px] font-bold text-primary uppercase tracking-wide">{I.productMaster}</span>
                  {items.length > 1 && (
                    <span className="ml-auto text-[10px] text-primary font-medium">{t(I.itemOf, { n: idx + 1, total: items.length })}</span>
                  )}
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-1.5">
                  <PF label={F.productCode} value={product?.code} mono />
                  <PF label={F.productName} value={product?.name} />
                  <PF label={F.model}   value={product?.model} />
                  <PF label={F.category} value={product?.category} />
                  <PF label={F.uom}     value={product?.unit} />
                  <PF label={I.internalPartNo} value={product?.partNumber} mono />
                  <div className="col-span-2 flex gap-2 pt-0.5">
                    <ControlBadge active={isSerial} label={isSerial ? I.serialReq : I.serialNotReq} />
                    <ControlBadge active={isBatch}  label={isBatch ? I.batchReq : I.batchNotReq} />
                  </div>
                </div>
              </div>

              {/* ── Quantity + fields row ── */}
              <div className="px-4 py-4 space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {/* Received qty — locked */}
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">{I.receivedQty} <span className="text-muted-foreground">{I.locked}</span></Label>
                    <div className="h-9 flex items-center px-3 rounded-lg bg-muted border border-border text-sm font-medium text-foreground-secondary font-mono">
                      {fmt.number(Number(item.quantity))}
                    </div>
                  </div>

                  {/* Inspect qty — editable */}
                  <Field className="space-y-1">
                    <Label className="text-xs">{I.inspectQty} <span className="text-danger-foreground">*</span></Label>
                    <Input
                      type="number"
                      min={0}
                      max={Number(item.quantity) * 2}
                      value={s.inspectedQty}
                      onChange={(e) => update(item.id, { inspectedQty: Number(e.target.value) })}
                      className="h-9 font-mono"
                    />
                  </Field>

                  {/* Serial */}
                  <Field className="space-y-1">
                    <Label className="text-xs">
                      {I.serialNo} {isSerial
                        ? <span className="text-danger-foreground">*</span>
                        : <span className="text-muted-foreground">{F.optional}</span>}
                    </Label>
                    <Input
                      value={s.serial}
                      onChange={(e) => update(item.id, { serial: e.target.value })}
                      placeholder={isSerial ? I.requiredShort : '—'}
                      className={cn('h-9 font-mono text-xs', isSerial && !s.serial && 'border-warning-border')}
                    />
                  </Field>

                  {/* Batch */}
                  <Field className="space-y-1">
                    <Label className="text-xs">
                      {I.lotBatch} {isBatch
                        ? <span className="text-danger-foreground">*</span>
                        : <span className="text-muted-foreground">{F.optional}</span>}
                    </Label>
                    <Input
                      value={s.batch}
                      onChange={(e) => update(item.id, { batch: e.target.value })}
                      placeholder={isBatch ? I.requiredShort : '—'}
                      className={cn('h-9 font-mono text-xs', isBatch && !s.batch && 'border-warning-border')}
                    />
                  </Field>
                </div>

                {/* Inspector notes */}
                <Field className="space-y-1">
                  <Label className="text-xs text-muted-foreground">
                    <Info className="inline h-3 w-3 mr-1" />{I.notes} <span className="text-muted-foreground">{F.optional}</span>
                  </Label>
                  <Input
                    value={s.notes}
                    onChange={(e) => update(item.id, { notes: e.target.value })}
                    placeholder={I.notesPlaceholder}
                    className="h-9 text-sm"
                  />
                </Field>

                {/* ── Outcome selector ── */}
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-foreground-secondary flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-info inline-block" />
                    {I.outcome} <span className="text-danger-foreground ml-0.5">*</span>
                  </Label>
                  <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                    {OUTCOMES.map((o) => {
                      const Icon = o.icon;
                      const active = s.outcome === o.id;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => update(item.id, { outcome: o.id })}
                          className={cn(
                            'flex flex-col items-center gap-1 py-2.5 px-2 rounded-lg border text-xs font-medium transition-all cursor-pointer',
                            active ? cn(o.activeColor, o.activeBorder) : cn(o.color, o.border),
                          )}
                        >
                          <Icon className={cn('h-4 w-4', active ? o.activeColor : 'text-muted-foreground')} />
                          {labelOf(m.receiving.outcome, o.id)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ── Impact preview ── */}
                {s.outcome && (
                  <ImpactPreview outcome={s.outcome} qty={s.inspectedQty} />
                )}
              </div>
            </div>
          );
        })}

        {/* Footer */}
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-muted-foreground hover:text-foreground-secondary transition-colors"
          >
            {m.common.actions.cancel}
          </button>
          <Button
            onClick={handleSubmit}
            disabled={!allOutcomesSet || busy}
            className="bg-info hover:bg-info/90 text-white gap-2 disabled:opacity-50"
          >
            <ClipboardList className="h-4 w-4" />
            {busy ? I.submitting : I.submit}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Small presentational helpers ────────────────────────────────────────────

function PF({ label, value, mono = false }: { label: string; value?: string | null; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[9px] uppercase tracking-wide text-primary font-bold">{label}</p>
      <p className={cn('text-xs text-foreground truncate', mono && 'font-mono', !value && 'text-muted-foreground italic')}>
        {value || '—'}
      </p>
    </div>
  );
}

function ControlBadge({ active, label }: { active?: boolean; label: string }) {
  return (
    <span className={cn(
      'inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded-full font-semibold border',
      active
        ? 'bg-accent text-primary border-success-border'
        : 'bg-muted text-muted-foreground border-border',
    )}>
      <ShieldCheck className="h-2.5 w-2.5" />
      {label}
    </span>
  );
}
