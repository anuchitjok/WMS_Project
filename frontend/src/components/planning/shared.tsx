'use client';

import { cn } from '@/lib/utils';

export const PLAN_STATUS: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: 'Draft', cls: 'bg-muted text-foreground-secondary border-border' },
  IN_REVIEW: { label: 'In planning review', cls: 'bg-warning-subtle text-warning-foreground border-warning-border' },
  PLAN_APPROVED: { label: 'Plan approved (planning only)', cls: 'bg-accent text-primary border-success-border' },
  PLAN_REJECTED: { label: 'Plan rejected', cls: 'bg-danger-subtle text-danger-foreground border-danger-border' },
  ARCHIVED: { label: 'Archived', cls: 'bg-background text-muted-foreground border-border' },
};

export const RUN_STATUS: Record<string, { label: string; dot: string }> = {
  READY_FOR_PLANNING_REVIEW: { label: 'Ready for Planning Review', dot: 'bg-primary' },
  NOT_READY: { label: 'Not ready', dot: 'bg-warning' },
  INSUFFICIENT_DATA: { label: 'Insufficient Data', dot: 'bg-border-strong' },
};

export const FLAG: Record<string, string> = {
  MANPOWER_SHORTAGE: 'Manpower Shortage',
  MATERIAL_SHORTAGE: 'Material Shortage',
  WAREHOUSE_CAPACITY_RISK: 'Warehouse Capacity Risk',
  SCHEDULE_AT_RISK: 'Schedule at Risk',
  COST_ESTIMATE_INCOMPLETE: 'Cost Estimate Incomplete',
  INSUFFICIENT_DATA: 'Insufficient Data',
};

export const PROJECT_TYPES: Record<string, string> = {
  REPAIR: 'Repair', REFURBISHMENT: 'Refurbishment / rework', INBOUND: 'Inbound (receive → putaway)', OUTBOUND: 'Outbound (pick → ship)', CUSTOM: 'Custom',
};

export function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', className)}>{children}</span>;
}

export function PlanStatusPill({ status }: { status: string }) {
  const s = PLAN_STATUS[status] ?? { label: status, cls: 'bg-muted text-foreground-secondary border-border' };
  return <Pill className={s.cls}>{s.label}</Pill>;
}

/** A sales simulation has no approval status — only active or archived. */
export function SalesPill({ status }: { status?: string }) {
  return <Pill className="bg-muted text-foreground-secondary border-border-strong">Sales simulation{status === 'ARCHIVED' ? ' · archived' : ''}</Pill>;
}

export function RunStatusPill({ status }: { status: string }) {
  const s = RUN_STATUS[status] ?? { label: status, dot: 'bg-border-strong' };
  return (
    <Pill className="bg-card text-foreground-secondary border-border">
      <span className={cn('h-2 w-2 rounded-full', s.dot)} />
      {s.label}
    </Pill>
  );
}

export function FlagPills({ flags }: { flags: string[] }) {
  if (!flags?.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {flags.map((f) => (
        <Pill key={f} className={f === 'INSUFFICIENT_DATA' || f === 'COST_ESTIMATE_INCOMPLETE' ? 'bg-background text-foreground-secondary border-border' : 'bg-warning-subtle text-warning-foreground border-warning-border'}>
          {FLAG[f] ?? f}
        </Pill>
      ))}
    </div>
  );
}

export function Section({ title, hint, children, action, className }: { title: string; hint?: string; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <section className={cn('bg-card rounded-xl border border-border shadow-sm', className)}>
      <header className="flex items-start justify-between gap-3 px-4 pt-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
        </div>
        {action}
      </header>
      {/* Tables inside a Section can be wider than a phone; scroll rather than clip. */}
      <div className="overflow-x-auto p-4">{children}</div>
    </section>
  );
}

const inputCls = 'h-9 w-full rounded-md border border-border bg-card px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-ring disabled:bg-background disabled:text-muted-foreground';

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="block text-xs font-medium text-foreground-secondary mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground mt-1">{hint}</span>}
    </label>
  );
}

/** Numeric input that keeps `null` for "not entered" — never silently 0. */
export function NumInput({ value, onChange, disabled, placeholder, step, className, ariaLabel }: {
  value: number | null | undefined; onChange: (v: number | null) => void; disabled?: boolean; placeholder?: string; step?: string; className?: string; ariaLabel?: string;
}) {
  return (
    <input
      type="number"
      aria-label={ariaLabel}
      className={cn(inputCls, value === null || value === undefined ? 'border-dashed' : '', className)}
      value={value === null || value === undefined ? '' : value}
      placeholder={placeholder ?? 'not entered'}
      step={step ?? 'any'}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
    />
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputCls, props.className)} />;
}

export function SelectInput(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn(inputCls, props.className)} />;
}

export function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-foreground-secondary">
      <input type="checkbox" className="h-4 w-4 accent-primary" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export const fmt = (n: number | null | undefined, digits = 2) =>
  n === null || n === undefined || !Number.isFinite(n) ? '—' : n.toLocaleString(undefined, { maximumFractionDigits: digits });

export const money = (n: number | null | undefined, cur: string) => (n === null || n === undefined ? '—' : `${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`);

export function Stat({ label, value, sub, tone = 'neutral' }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' }) {
  const bar = { neutral: 'bg-border', good: 'bg-primary', warn: 'bg-warning', bad: 'bg-destructive' }[tone];
  return (
    <div className="relative bg-card rounded-xl border border-border shadow-sm p-4 overflow-hidden">
      <span className={cn('absolute left-0 top-0 bottom-0 w-1', bar)} />
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold text-foreground mt-1 leading-tight">{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
    </div>
  );
}

export function Explain({ formula, detail }: { formula: string; detail: string }) {
  return (
    <div className="text-xs leading-relaxed">
      <p className="font-mono text-muted-foreground">{formula}</p>
      <p className="font-mono text-foreground-secondary">{detail}</p>
    </div>
  );
}
