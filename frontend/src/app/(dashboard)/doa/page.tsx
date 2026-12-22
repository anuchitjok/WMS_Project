'use client';

import { useEffect, useState, useCallback } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { doaApi, localizeError} from '@/lib/api';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { DataTable, type ColumnDef } from '@/components/ui/data-table';
import { FieldErrorSummary } from '@/components/ui/field';
import { StatusBadge } from '@/components/ui/status-badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { StockPicker, type PickedStock } from '@/components/inventory/stock-picker';
import { ReasonCodeField, reasonFilled, type ReasonValue } from '@/components/reason-code-field';
import { getT, labelOf, useT } from '@/i18n';

// Same list the server accepts (doa.service DECLARABLE): stock on hand, not committed to outbound work.
const DECLARABLE = ['AVAILABLE', 'QUARANTINE', 'DAMAGED', 'PENDING_INSPECTION', 'RETURNED_UNUSED'];

export default function DoaPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState<PickedStock | null>(null);
  const [reason, setReason] = useState<ReasonValue>({});
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { m, t } = useT();
  const D = m.rtv.doa;

  // One place that says what a DOA row is: header text, cell, alignment and
  // whether the column can be sorted.
  const columns: ColumnDef<any, unknown>[] = [
    {
      id: 'stockItem',
      header: D.col.stockItem,
      accessorFn: (r) => r.id,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.id.slice(-8)}</span>,
    },
    {
      id: 'productSerial',
      header: D.col.productSerial,
      accessorFn: (r) => r.product?.name ?? '',
      cell: ({ row }) => (
        <>
          <span className="font-medium text-foreground">{row.original.product?.name}</span>
          <br />
          <span className="text-xs text-muted-foreground">{row.original.serialNumber ?? row.original.product?.code}</span>
        </>
      ),
    },
    {
      id: 'reason',
      header: D.col.reason,
      accessorFn: (r) => r.notes ?? '',
      enableSorting: false,
      cell: ({ row }) => (
        <span className="block max-w-xs truncate text-foreground-secondary">{row.original.notes ?? '—'}</span>
      ),
    },
    {
      id: 'status',
      header: D.col.status,
      accessorFn: (r) => r.status,
      cell: ({ row }) => <StatusBadge status={row.original.status} label={labelOf(m.status.stock, row.original.status)} />,
    },
    {
      id: 'location',
      header: D.col.location,
      accessorFn: (r) => r.warehouse?.name ?? '',
      cell: ({ row }) => <span className="text-xs text-foreground-secondary">{row.original.warehouse?.name ?? '—'}</span>,
    },
    {
      id: 'action',
      header: D.col.action,
      enableSorting: false,
      cell: ({ row }) =>
        row.original.status !== 'RTV_PENDING' ? (
          <Button size="sm" variant="destructive" onClick={() => createRtv(row.original.id)}>
            {D.createRtv}
          </Button>
        ) : null,
    },
  ];

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try { setRows(await doaApi.list()); }
    catch (e: any) { setLoadError(localizeError(e) || getT().m.rtv.doa.toast.loadFailed); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function createRtv(id: string) {
    try { const c = await doaApi.createRtv(id); toast.success(t(D.toast.rtvCreated, { ref: c?.refNumber ?? '' })); load(); }
    catch (e: any) { toast.error(localizeError(e)); }
  }

  // Reference implementation of the form-validation contract: the submit
  // button is never disabled, so the user can always ask what is wrong and be
  // told, rather than facing a dead button with no explanation.
  const [submitted, setSubmitted] = useState(false);
  const problems = [
    ...(unit ? [] : [{ label: D.stockUnit, message: m.common.validation.chooseOne }]),
    ...(reasonFilled(reason) ? [] : [{ label: D.reason, message: m.common.validation.required }]),
  ];

  async function declare() {
    setSubmitted(true);
    if (problems.length) return;
    if (!unit || !reasonFilled(reason)) { toast.error(D.toast.pickUnit); return; }
    setSaving(true);
    try {
      await doaApi.declare(unit.id, reason.reason?.trim(), reason.reasonCode);
      toast.success(t(D.toast.declared, { unit: unit.serialNumber ?? D.toast.unit }));
      setOpen(false); setUnit(null); setReason({}); setSubmitted(false);
      load();
    } catch (e: any) { toast.error(localizeError(e)); }
    finally { setSaving(false); }
  }

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <PageHeader title={D.title} subtitle={D.subtitle} icon={AlertTriangle}
        action={<Button className="bg-destructive hover:bg-destructive/90 text-white" onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" />{D.declare}</Button>} />

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setUnit(null); setReason({}); setSubmitted(false); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{D.dialogTitle}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {submitted && problems.length > 0 ? (
              <FieldErrorSummary title={m.common.validation.summaryTitle} errors={problems} />
            ) : null}
            <StockPicker value={unit} onChange={setUnit} allowedStatuses={DECLARABLE} label={D.stockUnit} />
            <ReasonCodeField category="DOA" label={D.reason} value={reason} onChange={setReason} placeholder={D.reasonPlaceholder} />
            <p className="text-xs text-muted-foreground">{D.hint}</p>
          </div>
          <DialogFooter>
            <Button onClick={declare} variant="destructive" disabled={saving}>
              {saving ? D.saving : D.declare}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="rounded-xl border border-border bg-card shadow-xs">
        <DataTable
          caption={D.title}
          columns={columns}
          data={rows}
          loading={loading}
          error={loadError}
          onRetry={load}
          empty={<p className="text-muted-foreground">{D.empty}</p>}
          rowId={(r) => r.id}
        />
      </div>

    </div>
  );
}
