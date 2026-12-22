'use client';

import { cn } from '@/lib/utils';
import { labelOf, useT } from '@/i18n';

interface StatusCfg {
  label: string;
  bg: string;
  text: string;
  dot: string;
}

// Receiving statuses are free strings from the API (lowercase): "pending_inspection", "completed".
// Covers both legacy free-string status and the ReceivingStatus enum values.
const CFG: Record<string, StatusCfg> = {
  // legacy
  pending_inspection:  { label: 'Awaiting Inspection', bg: 'bg-warning-subtle',  text: 'text-warning-foreground',  dot: 'bg-warning'  },
  completed:           { label: 'Completed',            bg: 'bg-accent',  text: 'text-primary',  dot: 'bg-primary'  },
  // ReceivingStatus enum (lowercase key match)
  qc_pending:          { label: 'Awaiting Inspection', bg: 'bg-warning-subtle',  text: 'text-warning-foreground',  dot: 'bg-warning'  },
  qc_hold:             { label: 'QC Hold',             bg: 'bg-danger-subtle',    text: 'text-danger-foreground',    dot: 'bg-destructive'    },
  putaway_pending:     { label: 'Putaway Pending',     bg: 'bg-info-subtle',   text: 'text-info-foreground',   dot: 'bg-info'   },
  partial:             { label: 'Partial',             bg: 'bg-warning-subtle', text: 'text-warning-foreground', dot: 'bg-warning' },
  rejected:            { label: 'Rejected',            bg: 'bg-danger-subtle',    text: 'text-danger-foreground',    dot: 'bg-destructive'    },
  cancelled:           { label: 'Cancelled',           bg: 'bg-muted',  text: 'text-muted-foreground',  dot: 'bg-border-strong'  },
};

/**
 * Reusable dot status badge for Goods Receiving records.
 * Falls back gracefully for any unmapped status string.
 */
export function ReceivingStatusBadge({ status }: { status?: string }) {
  const { m } = useT();
  const key = (status ?? '').toLowerCase();
  const cfg =
    CFG[(status ?? '').toLowerCase()] ??
    { label: status || '—', bg: 'bg-muted', text: 'text-foreground-secondary', dot: 'bg-border-strong' };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap',
        cfg.bg,
        cfg.text,
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', cfg.dot)} />
      {key in m.receiving.status ? labelOf(m.receiving.status, key) : cfg.label}
    </span>
  );
}

// ─── Condition chips (per-line good / damaged / doa) ──────────────────────────

const CONDITION_CFG: Record<string, { label: string; bg: string; text: string }> = {
  good: { label: 'good', bg: 'bg-accent', text: 'text-primary' },
  damaged: { label: 'damaged', bg: 'bg-warning-subtle', text: 'text-warning-foreground' },
  doa: { label: 'DOA', bg: 'bg-danger-subtle', text: 'text-danger-foreground' },
};

export function ConditionChip({ condition, count }: { condition: string; count?: number }) {
  const { m } = useT();
  const ck = (condition ?? '').toLowerCase();
  const c = CONDITION_CFG[(condition ?? '').toLowerCase()] ?? { label: condition || '—', bg: 'bg-muted', text: 'text-foreground-secondary' };
  return (
    <span className={cn('inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md whitespace-nowrap', c.bg, c.text)}>
      {count != null && <span className="font-semibold">{count}</span>}
      {ck in m.receiving.condition ? labelOf(m.receiving.condition, ck) : c.label}
    </span>
  );
}
