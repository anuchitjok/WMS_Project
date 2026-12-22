'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Truck, CheckCircle2, Circle, Clock, Pencil, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { fulfillmentApi, labelsApi, localizeError} from '@/lib/api';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { labelOf, useT } from '@/i18n';
import { Field } from '@/components/ui/field';

const STATUS_ICONS: Record<string, React.ReactNode> = {
  ALLOCATED: <Circle className="h-4 w-4 text-muted-foreground" />,
  PICKING: <Clock className="h-4 w-4 text-warning-foreground" />,
  PICKED: <CheckCircle2 className="h-4 w-4 text-warning-foreground" />,
  PACKING: <Clock className="h-4 w-4 text-warning-foreground" />,
  PACKED: <CheckCircle2 className="h-4 w-4 text-warning-foreground" />,
  READY_TO_SHIP: <Clock className="h-4 w-4 text-info-foreground" />,
  SHIPPED: <Truck className="h-4 w-4 text-primary" />,
  DELIVERED: <CheckCircle2 className="h-4 w-4 text-primary" />,
  CLOSED: <CheckCircle2 className="h-4 w-4 text-muted-foreground" />,
};

function ShipmentDetailInner() {
  const params = useSearchParams();
  const taskId = params.get('taskId');
  const [task, setTask] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  // LOG-001 — the shipping details, which usually arrive after the box is packed.
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    carrier: '', carrierBrand: '', trackingNumber: '', awbNumber: '', warehouseNumber: '',
  });
  const { m, t, fmt } = useT();
  const S = m.fulfillment.shipment;
  const st = (s: string) => labelOf(m.status.fulfillment, s);

  const load = useCallback(async () => {
    // Without an id there is nothing to wait for. Clearing `loading` here is
    // what lets the "not found" message below render: it starts true, so an
    // early return used to leave the skeleton up forever.
    if (!taskId) { setLoading(false); return; }
    setLoading(true);
    try { setTask(await fulfillmentApi.get(taskId)); } finally { setLoading(false); }
  }, [taskId]);
  useEffect(() => { load(); }, [load]);

  // Each field, with the words for it. Written out rather than looked up, so a
  // renamed message is a compile error here instead of a blank label.
  const LOGI: { key: 'carrier' | 'carrierBrand' | 'trackingNumber' | 'awbNumber' | 'warehouseNumber'; label: string }[] = [
    { key: 'carrier', label: S.carrier },
    { key: 'carrierBrand', label: S.carrierBrand },
    { key: 'trackingNumber', label: S.tracking },
    { key: 'awbNumber', label: S.awb },
    { key: 'warehouseNumber', label: S.warehouseNumber },
  ];

  function startEdit() {
    const sh = task?.shipment ?? {};
    setForm({
      carrier: sh.carrier ?? '', carrierBrand: sh.carrierBrand ?? '',
      trackingNumber: sh.trackingNumber ?? '', awbNumber: sh.awbNumber ?? '',
      warehouseNumber: sh.warehouseNumber ?? '',
    });
    setEditing(true);
  }

  async function saveLogistics() {
    if (!task?.shipment?.id) return;
    setBusy(true);
    try {
      // Blank means "clear it", so every field is sent, empty ones as null.
      await fulfillmentApi.updateLogistics(task.shipment.id, {
        carrier: form.carrier.trim() || null,
        carrierBrand: form.carrierBrand.trim() || null,
        trackingNumber: form.trackingNumber.trim() || null,
        awbNumber: form.awbNumber.trim() || null,
        warehouseNumber: form.warehouseNumber.trim() || null,
      });
      toast.success(S.logisticsSaved);
      setEditing(false);
      load();
    } catch (e: any) { toast.error(localizeError(e)); }
    finally { setBusy(false); }
  }

  async function printLabel() {
    if (!task?.shipment?.id) return;
    try { await labelsApi.logistics([task.shipment.id]); }
    catch (e: any) { toast.error(localizeError(e)); }
  }

  async function markDelivered() {
    if (!task?.shipment?.id) return;
    try {
      await fulfillmentApi.confirmDelivery(task.shipment.id, {
        receiverName: task.requester?.fullName ?? 'Receiver',
      });
      toast.success(S.delivered);
      load();
    } catch (e: any) { toast.error(localizeError(e)); }
  }

  if (loading) return <div className="p-6"><Skeleton className="h-96 rounded-xl" /></div>;
  if (!task) return <div className="p-6 text-muted-foreground">{S.notFound}</div>;

  return (
    <Field className="p-6 space-y-6 max-w-4xl mx-auto">
      <PageHeader title={t(S.title, { ref: task.refNumber })} subtitle={t(S.subtitle, { ref: task.requestRef ?? '—', status: st(task.status) })} icon={Truck}
        action={task.status === 'SHIPPED' ? <Button onClick={markDelivered} className="bg-primary hover:bg-primary-hover text-white">{S.markDelivered}</Button> : undefined}
      />

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card rounded-xl border border-border p-4">
          <p className="text-xs text-muted-foreground mb-1">{S.progress}</p>
          <div className="flex items-end gap-2">
            <span className="text-2xl font-bold text-foreground">{task.progressPct}%</span>
            {task.partialPick && <Badge variant="outline" className="bg-warning-subtle text-warning-foreground text-xs mb-1">{S.partial}</Badge>}
          </div>
          <div className="h-2 bg-muted rounded-full mt-2 overflow-hidden">
            <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${task.progressPct}%` }} />
          </div>
        </div>
        <div className="bg-card rounded-xl border border-border p-4">
          <p className="text-xs text-muted-foreground mb-1">{S.packing}</p>
          {task.packing ? (
            <div>
              <p className="font-semibold">{t(S.cartons, { count: task.packing.cartonCount })}</p>
              <p className="text-xs text-muted-foreground">{task.packing.totalWeight ? t(S.kg, { n: fmt.number(task.packing.totalWeight) }) : S.noWeight}</p>
            </div>
          ) : <p className="text-muted-foreground text-sm">{S.notPacked}</p>}
        </div>
        <div className="bg-card rounded-xl border border-border p-4">
          <p className="text-xs text-muted-foreground mb-1">{S.shipment}</p>
          {task.shipment ? (
            <div>
              <p className="font-semibold text-sm">{task.shipment.carrier || S.noCarrier}</p>
              <p className="font-mono text-xs text-primary">{task.shipment.trackingNumber || '—'}</p>
            </div>
          ) : <p className="text-muted-foreground text-sm">{S.noShipment}</p>}
        </div>
      </div>

      {/* LOG-001 — the shipping details, and LOG-002's label */}
      {task.shipment && (
        <Field className="bg-card rounded-xl border border-border shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h3 className="font-semibold text-foreground">{S.logistics}</h3>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={printLabel}>
                <Printer className="mr-1.5 h-3.5 w-3.5" /> {S.printLabel}
              </Button>
              {!task.shipment.deliveredAt && !editing && (
                <Button size="sm" variant="outline" onClick={startEdit}>
                  <Pencil className="mr-1.5 h-3.5 w-3.5" /> {S.editLogistics}
                </Button>
              )}
            </div>
          </div>

          {editing ? (
            <Field className="space-y-3 p-4">
              <Field className="grid gap-3 sm:grid-cols-2">
                {LOGI.map(({ key, label }) => (
                  <Field key={key} className="space-y-1">
                    <Label className="text-xs">{label}</Label>
                    <Input value={form[key]}
                      onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
                  </Field>
                ))}
              </Field>
              <p className="text-xs text-muted-foreground">{S.logisticsHint}</p>
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing(false)}>
                  {m.common.actions.cancel}
                </Button>
                <Button size="sm" className="bg-primary text-white hover:bg-primary-hover" disabled={busy} onClick={saveLogistics}>
                  {busy ? m.common.actions.saving : m.common.actions.save}
                </Button>
              </div>
            </Field>
          ) : (
            <dl className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-3">
              {LOGI.map(({ key, label }) => (
                <div key={key}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className={task.shipment[key] ? 'font-mono text-sm text-foreground' : 'text-sm text-muted-foreground'}>
                    {task.shipment[key] || '—'}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </Field>
      )}

      {/* Items */}
      <div className="bg-card rounded-xl border border-border shadow-sm">
        <div className="px-4 py-3 border-b border-border"><h3 className="font-semibold text-foreground">{t(S.items, { count: task.items?.length ?? 0 })}</h3></div>
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="table-head"><tr className="border-b border-border">
            <th className="text-left px-4 py-cell">{S.col.product}</th>
            <th className="text-left px-4 py-cell">{S.col.location}</th>
            <th className="text-left px-4 py-cell">{S.col.req}</th>
            <th className="text-left px-4 py-cell">{S.col.picked}</th>
            <th className="text-left px-4 py-cell">{S.col.status}</th>
          </tr></thead>
          <tbody className="divide-y divide-border">
            {task.items?.map((it: any) => (
              <tr key={it.id} className="hover:bg-muted">
                <td className="px-4 py-cell">
                  <p className="font-medium text-foreground">{it.product?.name}</p>
                  <p className="text-xs text-muted-foreground">{it.product?.code}</p>
                </td>
                <td className="px-4 py-cell font-mono text-xs text-muted-foreground">{it.binLocation || '—'}</td>
                <td className="px-4 py-cell font-semibold">{it.qtyRequested}</td>
                <td className="px-4 py-cell font-semibold">{it.qtyPicked}</td>
                <td className="px-4 py-cell">
                  {it.isShortPick ? <Badge variant="outline" className="bg-danger-subtle text-danger-foreground text-xs">{S.shortPick}</Badge>
                    : it.pickedAt ? <Badge variant="outline" className="bg-accent text-primary text-xs">{S.picked}</Badge>
                    : <Badge variant="outline" className="bg-muted text-foreground-secondary text-xs">{S.pending}</Badge>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      {/* Timeline */}
      <div className="bg-card rounded-xl border border-border shadow-sm p-4">
        <h3 className="font-semibold text-foreground mb-4">{S.timeline}</h3>
        <div className="space-y-3">
          {task.timeline?.map((tl: any, i: number) => (
            <div key={tl.id} className="flex gap-3 items-start">
              <div className="flex-shrink-0 mt-0.5">{STATUS_ICONS[tl.toStatus] ?? <Circle className="h-4 w-4 text-muted-foreground" />}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-foreground text-sm">{tl.toStatus ? st(tl.toStatus) : ''}</span>
                  {tl.fromStatus && <span className="text-xs text-muted-foreground">← {st(tl.fromStatus)}</span>}
                </div>
                <p className="text-xs text-muted-foreground">{tl.description}</p>
                <p className="text-xs text-muted-foreground">{fmt.dateTime(tl.createdAt)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Shipment timeline */}
      {task.shipment?.timeline?.length > 0 && (
        <div className="bg-card rounded-xl border border-border shadow-sm p-4">
          <h3 className="font-semibold text-foreground mb-4">{t(S.shipmentTimeline, { ref: task.shipment.refNumber })}</h3>
          <div className="space-y-3">
            {task.shipment.timeline.map((tl: any) => (
              <div key={tl.id} className="flex gap-3 items-start">
                <Truck className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-foreground text-sm">{st(tl.status)}</p>
                  <p className="text-xs text-muted-foreground">{tl.description}</p>
                  <p className="text-xs text-muted-foreground">{fmt.dateTime(tl.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Field>
  );
}

export default function ShipmentDetailPage() {
  return <Suspense fallback={<div className="p-6"><Skeleton className="h-96 rounded-xl" /></div>}><ShipmentDetailInner /></Suspense>;
}
