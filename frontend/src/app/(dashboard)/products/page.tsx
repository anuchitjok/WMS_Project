'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Tag, Search, Plus, Download, Upload, X, ChevronDown, ChevronRight,
  Package, Layers, BarChart3, AlertTriangle, RefreshCw,
  FileText, Printer, Pencil, Clock, Shield, TrendingDown,
  Building2, Box, CheckCircle2, Filter, Eye, History,
  Info, PauseCircle, PlayCircle, Ban, CircleDot, Zap, GripVertical,
} from 'lucide-react';
import { toast } from 'sonner';
import { productsApi, warehouseApi, labelsApi, localizeError, downloadFromUrl } from '@/lib/api';
import { canWriteProducts } from '@/lib/api-products';
import { useAuthStore } from '@/store/auth.store';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { getT, humanize, labelOf, useT, type Messages } from '@/i18n';
import { ProductFormDialog, PRODUCT_STATUSES, PRODUCT_TYPES } from '@/components/products/product-form-dialog';
import { ProductImportDialog } from '@/components/products/product-import-dialog';
import { ColumnsMenu } from '@/components/products/columns-menu';
import { COLUMN_GROUPS, useColumnPrefs, type ColumnGroup, type ColumnMeta } from '@/components/products/use-column-prefs';
import { keyActivate } from '@/lib/a11y';
import { statusClasses } from '@/lib/status';

// ─── Constants ────────────────────────────────────────────────────────────────

const STOCK_STATUSES = ['AVAILABLE', 'RESERVED', 'PICKING', 'QUARANTINE', 'DAMAGED', 'DOA', 'RTV_PENDING', 'SHIPPED'];

const TYPE_BADGE: Record<string, string> = {
  SPARE_PART:     'bg-background text-foreground-secondary border-border',
  FINISHED_GOODS: 'bg-accent text-primary border-success-border',
};
// Was the only screen that painted RESERVED amber and PICKING blue; both are
// ordinary pipeline states and are neutral everywhere else.
const STATUS_BADGE: Record<string, string> = Object.fromEntries(
  ['AVAILABLE', 'RESERVED', 'QUARANTINE', 'DOA', 'RTV_PENDING', 'DAMAGED', 'PICKING'].map((s) => [s, statusClasses(s)]),
);
const PRODUCT_STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  ACTIVE:       { bg: 'bg-accent', text: 'text-primary', dot: 'bg-primary' },
  INACTIVE:     { bg: 'bg-muted', text: 'text-foreground-secondary', dot: 'bg-border-strong' },
  DISCONTINUED: { bg: 'bg-danger-subtle',   text: 'text-danger-foreground',   dot: 'bg-destructive'   },
};

/** Stored receiving source type → display label ("RTV Replacement" shows as "RTV Return"). */
function sourceTypeLabel(m: Messages, v?: string | null): string {
  if (!v) return '—';
  return (m.products.sourceType as Record<string, string>)[v] ?? v.replace(/_/g, ' ');
}

function downloadAuthed(url: string, name: string) {
  downloadFromUrl(url, name).catch((e) => toast.error(localizeError(e)));
}

function ProductStatusBadge({ status }: { status?: string }) {
  const { m } = useT();
  const s = PRODUCT_STATUS_STYLE[status ?? ''] ?? { bg: 'bg-muted', text: 'text-foreground-secondary', dot: 'bg-border-strong' };
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap', s.bg, s.text)}>
      <span className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', s.dot)} />
      {status ? labelOf(m.products.status, status) : '—'}
    </span>
  );
}

// ─── KPI Bar ──────────────────────────────────────────────────────────────────

function KpiBar({ kpi, loading }: { kpi: any; loading: boolean }) {
  const { m, fmt } = useT();
  const K = m.products.kpi;

  // Twelve tiles of equal weight is a wall of numbers: nothing stands out, so
  // the eye has to read all twelve to find the one that moved. Same twelve
  // figures, two groups — what the catalogue IS, and what wants a decision.
  const scale = [
    { label: K.totalSku,      value: kpi?.totalSku,             icon: Tag,       hint: K.totalSkuHint },
    { label: K.active,        value: kpi?.activeCount,          icon: CircleDot, accent: true },
    { label: K.totalQty,      value: kpi?.totalQty,             icon: Box },
    { label: K.warehouses,    value: kpi?.totalWarehouses,      icon: Building2 },
    { label: K.serialTracked, value: kpi?.serializedItems,      icon: Shield,    hint: K.serialTrackedHint },
    { label: K.batchTracked,  value: kpi?.batchControlledCount, icon: Zap,       hint: K.batchTrackedHint },
  ];
  // Tone only when the count is non-zero: a row of zeroes in red teaches
  // people to ignore red.
  const attention = [
    { label: K.lowStock,     value: kpi?.lowStock,          icon: TrendingDown,  tone: 'warning' as const },
    { label: K.onHold,       value: kpi?.quarantineCount,   icon: AlertTriangle, tone: 'danger'  as const },
    { label: K.rtvPending,   value: kpi?.rtvPendingCount,   icon: RefreshCw,     tone: 'warning' as const },
    { label: K.doa,          value: kpi?.doaCount,          icon: X,             tone: 'danger'  as const },
    { label: K.discontinued, value: kpi?.discontinuedCount, icon: Ban,           tone: 'neutral' as const },
    { label: K.inactive,     value: kpi?.inactiveCount,     icon: PauseCircle,   tone: 'neutral' as const },
  ];
  const TONE_TEXT = { warning: 'text-warning-foreground', danger: 'text-danger-foreground', neutral: 'text-foreground-secondary' };
  const raised = attention.filter((a) => (a.value ?? 0) > 0).length;

  return (
    <div className="space-y-2">
      <section aria-label={K.scale}>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {scale.map(({ label, value, icon: Icon, hint, accent }) => (
            <div key={label} title={hint} className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-border bg-card shadow-sm min-w-0">
              <Icon className={cn('w-4 h-4 flex-shrink-0', accent ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
              <div className="min-w-0">
                {loading
                  ? <Skeleton className="h-5 w-10" />
                  : <p className={cn('text-lg font-bold tabular-nums leading-none', accent ? 'text-primary' : 'text-foreground')}>{fmt.number(value ?? 0)}</p>}
                <p className="text-xs text-muted-foreground mt-0.5 leading-tight truncate">{label}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-label={K.attention} className="rounded-xl border border-border bg-muted/40 px-3 py-2">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground-secondary shrink-0">{K.attention}</p>
          {!loading && raised === 0 && <p className="text-xs text-muted-foreground">{K.allClear}</p>}
          <div className="flex items-center gap-x-4 gap-y-1 flex-wrap">
            {attention.map(({ label, value, icon: Icon, tone }) => {
              const n = value ?? 0;
              return (
                <span key={label} className="inline-flex items-center gap-1.5 min-w-0">
                  <Icon className={cn('w-3.5 h-3.5 shrink-0', n > 0 ? TONE_TEXT[tone] : 'text-muted-foreground')} aria-hidden />
                  {loading
                    ? <Skeleton className="h-4 w-6" />
                    : <span className={cn('text-sm font-semibold tabular-nums', n > 0 ? TONE_TEXT[tone] : 'text-muted-foreground')}>{fmt.number(n)}</span>}
                  <span className="text-xs text-muted-foreground truncate">{label}</span>
                </span>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

// ─── Status Dots ──────────────────────────────────────────────────────────────

function StatusDots({ statusCounts }: { statusCounts: Record<string, number> }) {
  const { m } = useT();
  const order = ['AVAILABLE', 'RESERVED', 'QUARANTINE', 'DOA', 'RTV_PENDING', 'DAMAGED'];
  return (
    <div className="flex flex-wrap gap-1">
      {order.filter((s) => statusCounts[s]).map((s) => (
        <span key={s} title={`${labelOf(m.status.stock, s)}: ${statusCounts[s]}`}
          className={cn('inline-flex items-center gap-0.5 text-xs rounded px-1 py-0.5 font-medium', STATUS_BADGE[s] ?? 'bg-muted text-foreground-secondary')}>
          {statusCounts[s]}
        </span>
      ))}
      {Object.keys(statusCounts).length === 0 && <span className="text-muted-foreground text-xs">—</span>}
    </div>
  );
}

// ─── Inventory Drilldown Modal ────────────────────────────────────────────────

function DrilldownModal({ product, onClose }: { product: any; onClose: () => void }) {
  const { m, t, fmt } = useT();
  const D = m.products.drilldown;
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" /> {t(D.title, { code: product.partNumber || product.code })}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-foreground-secondary">{product.description || product.name}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {Object.entries(product.statusCounts ?? {}).map(([status, count]: [string, any]) => (
              <div key={status} className={cn('rounded-lg border px-3 py-2', STATUS_BADGE[status] ?? 'bg-background')}>
                <p className="text-xs font-medium">{labelOf(m.status.stock, status)}</p>
                <p className="text-xl font-bold tabular-nums">{count}</p>
              </div>
            ))}
          </div>
          <div className="bg-background rounded-xl p-3">
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div><p className="text-muted-foreground text-xs">{D.totalQty}</p><p className="font-bold">{fmt.number(product.totalQty)}</p></div>
              <div><p className="text-muted-foreground text-xs">{D.primaryWh}</p><p className="font-bold">{product.primaryWarehouse || '—'}</p></div>
              <div><p className="text-muted-foreground text-xs">{D.value}</p><p className="font-bold">{fmt.currency(product.inventoryValue ?? 0)}</p></div>
            </div>
          </div>
          {product.ownershipTypes?.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground mb-1">{D.ownership}</p>
              <div className="flex gap-1 flex-wrap">
                {product.ownershipTypes.map((o: string) => (
                  <span key={o} className="text-xs bg-accent text-primary rounded-full px-2 py-0.5 font-medium">{o}</span>
                ))}
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{m.common.actions.close}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Product Detail Drawer ────────────────────────────────────────────────────

function ProductDetailDrawer({ productId, canWrite, onClose, onEdit }: { productId: string; canWrite: boolean; onClose: () => void; onEdit: (data: any) => void }) {
  const { m, t, fmt } = useT();
  const P = m.products;
  const Dr = P.drawer;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState('info');

  useEffect(() => {
    setLoading(true);
    productsApi.detailFull(productId)
      .then(setData)
      .catch(() => toast.error(getT().m.products.toast.loadDetailFailed))
      .finally(() => setLoading(false));
  }, [productId]);

  const sections = [
    { id: 'info',      label: Dr.sections.info,      icon: Info },
    { id: 'inventory', label: Dr.sections.inventory, icon: Box },
    { id: 'serials',   label: Dr.sections.serials,   icon: Shield },
    { id: 'movement',  label: Dr.sections.movement,  icon: History },
    { id: 'rtv',       label: Dr.sections.rtv,       icon: RefreshCw },
    { id: 'audit',     label: Dr.sections.audit,     icon: Clock },
  ];
  const yesNo = (v: boolean) => (v ? Dr.yes : Dr.no);
  const box = data && (data.lengthCm || data.widthCm || data.heightCm)
    ? [data.lengthCm, data.widthCm, data.heightCm].map((v: number | null) => (v == null ? '—' : fmt.number(v))).join(' × ')
    : '—';

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[480px] bg-card shadow-2xl border-l border-border flex flex-col">
      <div className="px-5 py-4 border-b border-border flex items-start justify-between bg-background">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <p className="font-bold text-foreground truncate">{loading ? '…' : data?.description || data?.name}</p>
            {data?.productStatus && <ProductStatusBadge status={data.productStatus} />}
          </div>
          <p className="text-muted-foreground text-xs font-mono">{loading ? '' : data?.partNumber || data?.code}</p>
        </div>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground-secondary mt-0.5" aria-label={m.common.actions.close}><X className="w-5 h-5" /></button>
      </div>

      <div className="flex overflow-x-auto border-b border-border flex-shrink-0 bg-background">
        {sections.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setActiveSection(id)}
            className={cn('flex items-center gap-1 px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors',
              activeSection === id ? 'border-primary text-primary bg-card' : 'border-transparent text-muted-foreground hover:text-foreground-secondary')}>
            <Icon className="w-3.5 h-3.5" />{label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="space-y-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-8" />)}</div>
        ) : !data ? (
          <p className="text-muted-foreground text-center py-10">{Dr.failed}</p>
        ) : (
          <>
            {activeSection === 'info' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: P.form.sku, value: data.partNumber || '—', mono: true },
                    { label: Dr.internalCode, value: data.code, mono: true },
                    { label: P.form.brand, value: data.brand?.name || '—' },
                    { label: P.form.model, value: data.model || '—' },
                    { label: P.form.status, value: labelOf(P.status, data.productStatus) || '—' },
                    { label: P.form.type, value: labelOf(P.type, data.productType) || '—' },
                    { label: P.form.partType, value: data.partType || '—' },
                    { label: P.form.cost, value: data.unitCost ? fmt.currency(data.unitCost) : '—' },
                    { label: P.form.price, value: data.defaultPrice != null ? fmt.currency(data.defaultPrice) : '—' },
                    { label: P.form.vendorPart, value: data.vendorPartNumber || '—', mono: true },
                    { label: P.form.manufacturer, value: data.manufacturer || '—' },
                    { label: P.form.category, value: data.category || '—' },
                    { label: P.form.uom, value: data.unit || '—' },
                    { label: P.form.minStock, value: String(data.minStock) },
                    { label: P.form.serial, value: yesNo(data.serialControlled) },
                    { label: P.form.batch, value: yesNo(data.batchControlled) },
                    { label: P.form.boxSize, value: box },
                    { label: P.form.createdBy, value: data.createdByName || '—' },
                    { label: P.form.createdOn, value: fmt.dateTime(data.createdAt) },
                    { label: P.form.modifiedBy, value: data.updatedByName || '—' },
                    { label: P.form.modifiedOn, value: fmt.dateTime(data.updatedAt) },
                  ].map(({ label, value, mono }) => (
                    <div key={label} className="bg-background rounded-lg p-2">
                      <p className="text-xs text-muted-foreground font-medium">{label}</p>
                      <p className={cn('text-sm text-foreground font-medium mt-0.5 break-all', mono && 'font-mono text-xs')}>{value}</p>
                    </div>
                  ))}
                </div>
                {data.description && (
                  <div className="bg-background rounded-lg p-3">
                    <p className="text-xs text-muted-foreground font-medium mb-1">{P.form.description}</p>
                    <p className="text-sm text-foreground-secondary leading-relaxed">{data.description}</p>
                  </div>
                )}
              </div>
            )}

            {activeSection === 'inventory' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-accent border border-success-border rounded-xl p-3 text-center">
                    <p className="text-2xl font-bold text-primary">{data._count?.stockItems ?? 0}</p>
                    <p className="text-xs text-primary">{Dr.totalItems}</p>
                  </div>
                  <div className="bg-accent border border-success-border rounded-xl p-3 text-center">
                    <p className="text-2xl font-bold text-primary">{data.stockItems?.filter((i: any) => i.status === 'AVAILABLE').length ?? 0}</p>
                    <p className="text-xs text-primary">{Dr.available}</p>
                  </div>
                </div>
                {(() => {
                  const byWh: Record<string, { name: string; count: number; qty: number }> = {};
                  data.stockItems?.forEach((si: any) => {
                    const k = si.warehouse?.code ?? Dr.unknownWh;
                    if (!byWh[k]) byWh[k] = { name: si.warehouse?.name ?? k, count: 0, qty: 0 };
                    byWh[k].count++;
                    byWh[k].qty += si.quantity;
                  });
                  return Object.entries(byWh).map(([code, info]) => (
                    <div key={code} className="flex items-center justify-between bg-background rounded-lg px-3 py-2 border border-border">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                        <div>
                          <p className="text-xs font-semibold text-foreground-secondary">{code}</p>
                          <p className="text-xs text-muted-foreground">{info.name}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-foreground">{fmt.number(info.qty)}</p>
                        <p className="text-xs text-muted-foreground">{t(Dr.items, { count: info.count })}</p>
                      </div>
                    </div>
                  ));
                })()}
              </div>
            )}

            {activeSection === 'serials' && (
              <div className="space-y-2">
                {data.stockItems?.filter((i: any) => i.serialNumber).length === 0
                  ? <p className="text-muted-foreground text-center py-6 text-sm">{Dr.noSerials}</p>
                  : data.stockItems?.filter((i: any) => i.serialNumber).map((si: any) => (
                    <div key={si.id} className="flex items-center justify-between bg-background rounded-lg px-3 py-2 border border-border">
                      <div>
                        <p className="font-mono text-xs font-bold text-primary">{si.serialNumber}</p>
                        <p className="text-xs text-muted-foreground">{[si.warehouse?.code, si.rack?.code, si.slot?.code].filter(Boolean).join(' › ')}</p>
                      </div>
                      <span className={cn('text-xs rounded-full px-2 py-0.5 font-medium', STATUS_BADGE[si.status] ?? 'bg-muted text-foreground-secondary')}>{labelOf(m.status.stock, si.status)}</span>
                    </div>
                  ))}
              </div>
            )}

            {activeSection === 'movement' && (
              <div className="space-y-2">
                {data.stockItems?.slice(0, 15).map((si: any) => (
                  <div key={si.id} className="flex items-start gap-2 border-l-2 border-success-border pl-3 py-1">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-foreground-secondary">{Dr.received} {si.serialNumber ? `· ${si.serialNumber}` : ''}</p>
                      <p className="text-xs text-muted-foreground">{[si.warehouse?.code, si.rack?.code].filter(Boolean).join(' › ')} · {t(Dr.qtyLine, { qty: si.quantity })}</p>
                      {si.goodsReceivingItems?.[0]?.receiving && (
                        <p className="text-xs text-muted-foreground font-mono">{si.goodsReceivingItems[0].receiving.refNumber}</p>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground flex-shrink-0">{fmt.date(si.receivedDate)}</p>
                  </div>
                ))}
              </div>
            )}

            {activeSection === 'rtv' && (
              <div className="space-y-2">
                {data.withdrawalRequestItems?.length === 0
                  ? <p className="text-muted-foreground text-center py-6 text-sm">{Dr.noRtv}</p>
                  : data.withdrawalRequestItems?.map((wri: any) => (
                    <div key={wri.id} className="bg-background border border-border rounded-lg p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-foreground-secondary">{wri.request?.refNumber}</span>
                        <span className="text-xs bg-border text-foreground-secondary rounded-full px-2 py-0.5">{labelOf(m.status.request, wri.request?.status)}</span>
                      </div>
                      {wri.request?.rmaCaseNumber && <p className="text-xs text-foreground-secondary mt-0.5">{t(Dr.rma, { ref: wri.request.rmaCaseNumber })}</p>}
                      <p className="text-xs text-muted-foreground mt-0.5">{wri.request?.department} · {fmt.date(wri.request?.createdAt)}</p>
                    </div>
                  ))}
              </div>
            )}

            {activeSection === 'audit' && (
              <div className="space-y-1.5">
                {data.auditLogs?.map((log: any) => (
                  <div key={log.id} className="flex items-start gap-2 text-xs">
                    <span className="text-xs bg-muted text-foreground-secondary rounded px-1.5 py-0.5 font-mono flex-shrink-0 mt-0.5">{humanize(log.action)}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-foreground-secondary truncate">{log.detail}</p>
                      <p className="text-muted-foreground text-xs">{log.user?.fullName ?? Dr.system} · {fmt.dateTime(log.createdAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {data && (
        <div className="border-t border-border p-3 flex gap-2 flex-shrink-0 bg-background">
          {canWrite && (
            <Button size="sm" variant="outline" className="flex-1 gap-1.5 text-xs" onClick={() => onEdit(data)}>
              <Pencil className="w-3.5 h-3.5" /> {m.common.actions.edit}
            </Button>
          )}
          <Button size="sm" variant="outline" className="gap-1.5 text-xs" aria-label={m.common.actions.print}
            onClick={async () => { try { await labelsApi.product([productId]); toast.success(getT().m.products.toast.labelPdf); } catch (e: any) { toast.error(localizeError(e)); } }}>
            <Printer className="w-3.5 h-3.5" />
          </Button>
          <Button size="sm" variant="outline" className="flex-1 gap-1.5 text-xs"
            onClick={() => downloadAuthed(productsApi.exportUrl('xlsx', { search: data.code }), `${data.code}-stock.xlsx`)}>
            <Download className="w-3.5 h-3.5" /> {Dr.exportStock}
          </Button>
        </div>
      )}
    </div>
  );
}

// ─── Column definitions ───────────────────────────────────────────────────────

interface ColumnDef extends ColumnMeta {
  label: string;
  hint?: string;
  td?: string;
  render: (row: any) => React.ReactNode;
}

const COLUMN_META: ColumnMeta[] = [
  ...['sku', 'brand', 'description', 'model', 'status', 'type', 'partType', 'cost', 'price', 'uom', 'category', 'ctrl'].map((id) => ({ id, group: 'identity' as ColumnGroup })),
  ...['warehouse', 'bin', 'qty', 'stockStatus', 'condition', 'source'].map((id) => ({ id, group: 'inventory' as ColumnGroup })),
  ...['serial', 'awb', 'invoice', 'poRef', 'rmaRef'].map((id) => ({ id, group: 'traceability' as ColumnGroup })),
  ...['createdOn', 'createdBy', 'receivedOn', 'receivedBy', 'modifiedOn', 'modifiedBy'].map((id) => ({ id, group: 'audit' as ColumnGroup })),
];

function buildColumns(m: Messages, fmt: ReturnType<typeof getT>['fmt'], t: ReturnType<typeof getT>['t'], onDrilldown: (row: any) => void): Record<string, ColumnDef> {
  const P = m.products;
  const C = P.cols;
  const H = P.colHints as Record<string, string>;
  const mono = 'font-mono text-xs whitespace-nowrap text-foreground-secondary';
  const defs: Omit<ColumnDef, 'group'>[] = [
    { id: 'sku', label: C.sku, td: 'min-w-[150px]', render: (r) => (
      <>
        <p className="font-mono font-bold text-primary text-xs leading-none">{r.partNumber || r.code}</p>
        {r.partNumber && r.partNumber !== r.code && <p className="text-xs text-muted-foreground font-mono mt-0.5">{r.code}</p>}
        {r.vendorPartNumber && <p className="text-xs text-muted-foreground font-mono">{r.vendorPartNumber}</p>}
      </>
    ) },
    { id: 'brand', label: C.brand, td: 'whitespace-nowrap', render: (r) => r.brandName || '—' },
    { id: 'description', label: C.description, td: 'min-w-[200px] max-w-[280px]', render: (r) => (
      <>
        <p className={cn('font-medium text-foreground-secondary truncate', r.productStatus === 'DISCONTINUED' && 'line-through text-muted-foreground')}>{r.description || r.name}</p>
        {r.description && r.name && r.name !== r.description && <p className="text-xs text-muted-foreground truncate">{r.name}</p>}
      </>
    ) },
    { id: 'model', label: C.model, td: 'whitespace-nowrap text-foreground-secondary', render: (r) => r.model || '—' },
    { id: 'status', label: C.status, td: 'whitespace-nowrap', render: (r) => <ProductStatusBadge status={r.productStatus} /> },
    { id: 'type', label: C.type, render: (r) => <Badge variant="outline" className={cn('text-xs whitespace-nowrap rounded-full', TYPE_BADGE[r.productType])}>{labelOf(P.type, r.productType)}</Badge> },
    { id: 'partType', label: C.partType, td: 'whitespace-nowrap text-foreground-secondary', render: (r) => r.partType || '—' },
    { id: 'cost', label: C.cost, td: 'whitespace-nowrap text-right tabular-nums', render: (r) => fmt.number(r.unitCost ?? 0) },
    { id: 'price', label: C.price, td: 'whitespace-nowrap text-right tabular-nums', render: (r) => (r.defaultPrice == null ? '—' : fmt.number(r.defaultPrice)) },
    { id: 'uom', label: C.uom, td: 'whitespace-nowrap font-medium text-foreground-secondary', render: (r) => r.unit || '—' },
    { id: 'category', label: C.category, td: 'max-w-[120px]', render: (r) => <p className="truncate text-muted-foreground">{r.category || '—'}</p> },
    { id: 'ctrl', label: C.ctrl, render: (r) => (
      <div className="flex gap-1">
        <span title={r.serialControlled ? P.row.serialReq : P.row.serialNotReq}
          className={cn('text-xs px-1 py-0.5 rounded font-bold border', r.serialControlled ? 'bg-accent text-primary border-success-border' : 'bg-background text-muted-foreground border-border')}>S</span>
        <span title={r.batchControlled ? P.row.batchReq : P.row.batchNotReq}
          className={cn('text-xs px-1 py-0.5 rounded font-bold border', r.batchControlled ? 'bg-accent text-primary border-success-border' : 'bg-background text-muted-foreground border-border')}>B</span>
      </div>
    ) },
    { id: 'warehouse', label: C.warehouse, td: 'whitespace-nowrap font-medium', render: (r) => r.primaryWarehouse || '—' },
    { id: 'bin', label: C.bin, td: mono, render: (r) => [r.primaryRack, r.primarySlot].filter(Boolean).join(' › ') || '—' },
    { id: 'qty', label: C.qty, td: 'text-center', render: (r) => (
      <>
        <button onClick={(e) => { e.stopPropagation(); onDrilldown(r); }} className="font-bold text-foreground hover:text-primary hover:underline tabular-nums">{fmt.number(r.totalQty)}</button>
        {r.isLowStock && <p className="text-xs text-warning-foreground font-medium mt-0.5">{P.row.low}</p>}
      </>
    ) },
    { id: 'stockStatus', label: C.stockStatus, render: (r) => <StatusDots statusCounts={r.statusCounts} /> },
    { id: 'condition', label: C.condition, td: 'whitespace-nowrap', render: (r) => (
      r.itemCondition
        ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground-secondary">{labelOf(P.condition, r.itemCondition)}</span>
        : r.qcCondition ? <span className="text-xs text-muted-foreground">{t(P.qcCondition, { value: humanize(r.qcCondition) })}</span> : '—'
    ) },
    { id: 'source', label: C.source, td: 'whitespace-nowrap text-foreground-secondary', render: (r) => sourceTypeLabel(m, r.sourceType) },
    { id: 'serial', label: C.serial, td: 'text-center', render: (r) => (r.serialCount > 0
      ? <span className="bg-accent text-primary text-xs rounded-full px-2 py-0.5 font-bold">{r.serialCount}</span>
      : <span className="text-muted-foreground text-xs">—</span>) },
    { id: 'awb', label: C.awb, td: mono, render: (r) => r.awbNumber || '—' },
    { id: 'invoice', label: C.invoice, td: mono, render: (r) => r.invoiceNumber || '—' },
    { id: 'poRef', label: C.poRef, td: mono, render: (r) => r.poNumber || '—' },
    { id: 'rmaRef', label: C.rmaRef, td: mono, render: (r) => r.rmaRef || r.receivingRmaRef || '—' },
    { id: 'createdOn', label: C.createdOn, td: 'whitespace-nowrap text-muted-foreground', render: (r) => fmt.date(r.createdAt) },
    { id: 'createdBy', label: C.createdBy, td: 'whitespace-nowrap text-foreground-secondary', render: (r) => r.createdByName || '—' },
    { id: 'receivedOn', label: C.receivedOn, td: 'whitespace-nowrap text-muted-foreground', render: (r) => fmt.date(r.latestReceiveDate) },
    { id: 'receivedBy', label: C.receivedBy, td: 'whitespace-nowrap text-foreground-secondary', render: (r) => r.receivedBy || '—' },
    { id: 'modifiedOn', label: C.modifiedOn, td: 'whitespace-nowrap text-muted-foreground', render: (r) => fmt.date(r.updatedAt) },
    { id: 'modifiedBy', label: C.modifiedBy, td: 'whitespace-nowrap text-foreground-secondary', render: (r) => r.updatedByName || '—' },
  ];
  const groupOf = new Map(COLUMN_META.map((c) => [c.id, c.group]));
  return Object.fromEntries(defs.map((d) => [d.id, { ...d, group: groupOf.get(d.id)!, hint: H[d.id] }]));
}

// ─── Enterprise Table Row ─────────────────────────────────────────────────────

function EnterpriseRow({ row, cols, isSelected, canWrite, onSelect, onEdit, onStatusChange }: {
  row: any; cols: ColumnDef[]; isSelected: boolean; canWrite: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onStatusChange: (newStatus: string) => void;
}) {
  const { m } = useT();
  const R = m.products.row;
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      <tr
        className={cn('border-b border-border hover:bg-muted/80 transition-colors cursor-pointer text-sm',
          isSelected ? 'bg-accent/60 ring-1 ring-inset ring-ring' : '',
          row.hasDoa ? 'border-l-2 border-l-red-500' :
          row.hasRtv ? 'border-l-2 border-l-orange-400' :
          row.hasQuarantine ? 'border-l-2 border-l-amber-400' :
          row.isLowStock ? 'border-l-2 border-l-yellow-400' : 'border-l-2 border-l-transparent',
        )}
        onClick={onSelect}
       tabIndex={0} onKeyDown={keyActivate}>
        <td className="px-2 py-cell w-8">
          <button onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v); }} className="inline-flex min-h-6 min-w-6 items-center justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-muted-foreground hover:text-foreground-secondary" aria-label={R.expand} aria-expanded={expanded}>
            {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </td>
        {cols.map((c) => <td key={c.id} className={cn('px-3 py-2.5 text-xs', c.td)}>{c.render(row)}</td>)}
        <td className="px-3 py-cell">
          <div className="flex items-center gap-1">
            <button onClick={(e) => { e.stopPropagation(); onSelect(); }}
              className="inline-flex min-h-6 min-w-6 items-center justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:bg-accent text-muted-foreground hover:text-primary" title={R.viewDetail} aria-label={R.viewDetail}>
              <Eye className="w-3.5 h-3.5" />
            </button>
            {canWrite && (
              <>
                <button onClick={(e) => { e.stopPropagation(); onEdit(); }}
                  className="min-h-6 min-w-6 inline-flex items-center justify-center rounded p-1 hover:bg-muted text-muted-foreground hover:text-foreground-secondary" title={R.edit} aria-label={R.edit}>
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {row.productStatus === 'ACTIVE' && (
                  <button onClick={(e) => { e.stopPropagation(); onStatusChange('INACTIVE'); }}
                    className="min-h-6 min-w-6 inline-flex items-center justify-center rounded p-1 hover:bg-warning-subtle text-muted-foreground hover:text-warning-foreground" title={R.deactivate} aria-label={R.deactivate}>
                    <PauseCircle className="w-3.5 h-3.5" />
                  </button>
                )}
                {row.productStatus !== 'ACTIVE' && (
                  <button onClick={(e) => { e.stopPropagation(); onStatusChange('ACTIVE'); }}
                    className="inline-flex min-h-6 min-w-6 items-center justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:bg-accent text-muted-foreground hover:text-primary"
                    title={row.productStatus === 'DISCONTINUED' ? R.restore : R.reactivate} aria-label={row.productStatus === 'DISCONTINUED' ? R.restore : R.reactivate}>
                    <PlayCircle className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}
          </div>
        </td>
      </tr>

      {expanded && (
        <tr className="bg-background border-b border-border">
          <td colSpan={cols.length + 2} className="px-6 py-cell">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <p className="font-semibold text-foreground-secondary mb-1.5 flex items-center gap-1"><Box className="w-3 h-3" /> {R.invByStatus}</p>
                {Object.entries(row.statusCounts ?? {}).map(([s, n]) => (
                  <div key={s} className="flex justify-between py-0.5 border-b border-border">
                    <span className="text-muted-foreground">{labelOf(m.status.stock, s)}</span>
                    <span className="font-bold tabular-nums">{n as number}</span>
                  </div>
                ))}
                {Object.keys(row.statusCounts ?? {}).length === 0 && <p className="text-muted-foreground">{R.noStock}</p>}
              </div>
              <div>
                <p className="font-semibold text-foreground-secondary mb-1.5 flex items-center gap-1"><Building2 className="w-3 h-3" /> {R.location}</p>
                <div className="space-y-1">
                  <div className="flex justify-between"><span className="text-muted-foreground">{m.products.cols.warehouse}</span><span className="font-medium">{row.primaryWarehouse || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">{R.rack}</span><span className="font-medium font-mono">{row.primaryRack || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">{R.slot}</span><span className="font-medium font-mono">{row.primarySlot || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">{R.totalQty}</span><span className="font-bold">{row.totalQty}</span></div>
                </div>
              </div>
              <div>
                <p className="font-semibold text-foreground-secondary mb-1.5 flex items-center gap-1"><FileText className="w-3 h-3" /> {R.references}</p>
                <div className="space-y-1">
                  <div className="flex justify-between"><span className="text-muted-foreground">{m.products.cols.awb}</span><span className="font-mono">{row.awbNumber || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">{R.invoice}</span><span className="font-mono">{row.invoiceNumber || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">{R.customerCase}</span><span className="font-mono">{row.gswNumber || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">{R.rmaRef}</span><span className="font-mono">{row.rmaRef || row.receivingRmaRef || '—'}</span></div>
                </div>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// ─── Enterprise Product Master Tab ────────────────────────────────────────────

function EnterpriseMasterTab({ brands, warehouses, canWrite, userId, onBrandCreated }: {
  brands: any[]; warehouses: any[]; canWrite: boolean; userId?: string; onBrandCreated: (b: any) => void;
}) {
  const { m, t, fmt } = useT();
  const P = m.products;
  const [kpi, setKpi] = useState<any>(null);
  const [kpiLoading, setKpiLoading] = useState(true);
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const LIMIT = 50;

  // Filters
  const [search, setSearch] = useState('');
  const [whFilter, setWhFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [productStatusFilter, setProductStatusFilter] = useState('ACTIVE');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [serialOnly, setSerialOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  // Selection / modals
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drilldownRow, setDrilldownRow] = useState<any>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<any>(null);
  const [importOpen, setImportOpen] = useState(false);

  // Columns: order within group + hidden, remembered per user (plan 2.2).
  const prefs = useColumnPrefs(COLUMN_META, userId);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const columns = useMemo(() => buildColumns(m, fmt, t, setDrilldownRow), [m, fmt, t]);
  const visible = prefs.order.filter((id) => columns[id] && !prefs.hidden.includes(id)).map((id) => columns[id]);
  const groupSpans = COLUMN_GROUPS.map((g) => ({ g, span: visible.filter((c) => c.group === g).length })).filter((x) => x.span > 0);

  const loadKpi = useCallback(async () => {
    setKpiLoading(true);
    try { setKpi(await productsApi.kpi()); } catch { /* KPI is informational */ } finally { setKpiLoading(false); }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await productsApi.enterpriseList({
        search, warehouseId: whFilter, brandId: brandFilter,
        productType: typeFilter, stockStatus: statusFilter,
        productStatus: productStatusFilter || undefined,
        category: categoryFilter || undefined,
        serialOnly, page, limit: LIMIT,
      });
      setRows(res.data ?? []);
      setTotal(res.total ?? 0);
    } catch (e: any) { toast.error(localizeError(e)); } finally { setLoading(false); }
  }, [search, whFilter, brandFilter, typeFilter, statusFilter, productStatusFilter, categoryFilter, serialOnly, page]);

  useEffect(() => { loadKpi(); }, [loadKpi]);
  useEffect(() => { setPage(1); }, [search, whFilter, brandFilter, typeFilter, statusFilter, productStatusFilter, categoryFilter, serialOnly]);
  useEffect(() => { load(); }, [load]);

  async function handleStatusChange(productId: string, newStatus: string) {
    try {
      await productsApi.changeStatus(productId, newStatus);
      const T = getT().m.products.toast;
      toast.success(newStatus === 'ACTIVE' ? T.activated : newStatus === 'INACTIVE' ? T.deactivated : T.discontinued);
      load(); loadKpi();
    } catch (e: any) { toast.error(localizeError(e)); }
  }

  function openEdit(product: any) {
    setSelectedId(null); // close drawer first
    setEditProduct(product);
    setFormOpen(true);
  }

  const thBase = 'text-left px-3 py-2.5 font-semibold text-xs uppercase tracking-wide whitespace-nowrap text-muted-foreground border-b border-r border-border bg-background';
  const colCount = visible.length + 2;

  return (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      <KpiBar kpi={kpi} loading={kpiLoading} />

      {/* Toolbar */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[min(16rem,100%)]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder={P.toolbar.search} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-8 text-sm" />
        </div>
        <Button variant="outline" size="sm" className={cn('h-8 gap-1.5 text-xs', showFilters && 'bg-accent border-success-border text-primary')} onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
          <Filter className="w-3.5 h-3.5" /> {P.toolbar.filters} {showFilters ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
        </Button>
        <label className="inline-flex min-h-6 items-center gap-1.5 text-xs cursor-pointer" title={P.toolbar.serialOnlyHint}>
          <input type="checkbox" checked={serialOnly} onChange={(e) => setSerialOnly(e.target.checked)} className="size-4 accent-primary" />
          {P.toolbar.serialOnly}
        </label>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <ColumnsMenu
            columns={COLUMN_META.map((c) => ({ ...c, label: columns[c.id]?.label ?? c.id }))}
            order={prefs.order} hidden={prefs.hidden}
            onToggle={prefs.toggle} onShift={prefs.shift} onReset={prefs.reset}
          />
          {canWrite && (
            <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" onClick={() => setImportOpen(true)}>
              <Upload className="w-3.5 h-3.5" /> {P.toolbar.import}
            </Button>
          )}
          <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" onClick={() => downloadAuthed(productsApi.exportUrl('xlsx'), 'products.xlsx')}>
            <Download className="w-3.5 h-3.5" /> {P.toolbar.export}
          </Button>
          {canWrite && (
            <Button size="sm" className="h-8 bg-primary hover:bg-primary-hover text-white gap-1.5 text-xs" onClick={() => { setEditProduct(null); setFormOpen(true); }}>
              <Plus className="w-3.5 h-3.5" /> {P.toolbar.newProduct}
            </Button>
          )}
        </div>
      </div>
      {!canWrite && <p className="text-xs text-muted-foreground">{P.readOnly}</p>}

      {/* Filter bar */}
      {showFilters && (
        <div className="flex flex-wrap gap-2 bg-background border border-border rounded-xl p-3">
          <div className="flex flex-wrap gap-2 w-full">
            <select className="border border-border rounded-lg px-2.5 py-1.5 text-xs bg-card font-medium" value={productStatusFilter} onChange={(e) => setProductStatusFilter(e.target.value)}>
              <option value="">{P.filters.allProductStatus}</option>
              {PRODUCT_STATUSES.map((s) => <option key={s} value={s}>{labelOf(P.status, s)}</option>)}
            </select>
            <input className="border border-border rounded-lg px-2.5 py-1.5 text-xs bg-card min-w-[140px]" placeholder={P.filters.category}
              value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} />
            <select className="border border-border rounded-lg px-2.5 py-1.5 text-xs bg-card" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">{P.filters.allTypes}</option>
              {PRODUCT_TYPES.map((x) => <option key={x} value={x}>{labelOf(P.type, x)}</option>)}
            </select>
            <select className="border border-border rounded-lg px-2.5 py-1.5 text-xs bg-card" value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)}>
              <option value="">{P.filters.allBrands}</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select className="border border-border rounded-lg px-2.5 py-1.5 text-xs bg-card" value={whFilter} onChange={(e) => setWhFilter(e.target.value)}>
              <option value="">{P.filters.allWarehouses}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
            </select>
            <select className="border border-border rounded-lg px-2.5 py-1.5 text-xs bg-card" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">{P.filters.allStockStatus}</option>
              {STOCK_STATUSES.map((s) => <option key={s} value={s}>{labelOf(m.status.stock, s)}</option>)}
            </select>
          </div>
          <button onClick={() => { setWhFilter(''); setBrandFilter(''); setTypeFilter(''); setStatusFilter(''); setProductStatusFilter('ACTIVE'); setCategoryFilter(''); setSerialOnly(false); }}
            className="text-xs text-muted-foreground hover:text-foreground-secondary px-2">{P.filters.clearAll}</button>
        </div>
      )}

      {/* Enterprise Table */}
      <div className="flex-1 min-h-0 bg-card border border-border rounded-xl shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-auto flex-1">
          <table className="w-full text-xs min-w-[1200px]">
            <thead className="sticky top-0 z-10 table-head">
              <tr>
                <th className="border-b border-border w-8" />
                {groupSpans.map(({ g, span }) => (
                  <th key={g} colSpan={span} className="text-center py-cell border-b border-r border-border">
                    {P.groups[g]}
                  </th>
                ))}
                <th className="border-b border-border" />
              </tr>
              <tr>
                <th className="w-8 border-b border-border" />
                {visible.map((c) => (
                  <th key={c.id} title={c.hint}
                    draggable
                    onDragStart={(e) => { setDragId(c.id); try { e.dataTransfer.setData('text/plain', c.id); e.dataTransfer.effectAllowed = 'move'; } catch { /* ignore */ } }}
                    onDragOver={(e) => { if (dragId && prefs.sameGroup(dragId, c.id)) { e.preventDefault(); setDragOver(c.id); } }}
                    onDragLeave={() => setDragOver((d) => (d === c.id ? null : d))}
                    onDrop={(e) => { e.preventDefault(); if (dragId) prefs.move(dragId, c.id); setDragId(null); setDragOver(null); }}
                    onDragEnd={() => { setDragId(null); setDragOver(null); }}
                    className={cn(thBase, 'cursor-grab select-none', dragId === c.id && 'opacity-50', dragOver === c.id && dragId !== c.id && 'bg-accent text-primary')}>
                    <span className="inline-flex items-center gap-1">
                      <GripVertical className="w-3 h-3 text-muted-foreground" aria-hidden />
                      {c.label}
                    </span>
                  </th>
                ))}
                <th className="px-3 py-cell border-b border-border w-20 text-center">{P.cols.actions}</th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? [...Array(8)].map((_, i) => (
                    <tr key={i} className="border-b border-border">
                      {[...Array(colCount)].map((_, j) => <td key={j} className="px-3 py-cell"><Skeleton className="h-3.5" /></td>)}
                    </tr>
                  ))
                : rows.length === 0
                ? <tr><td colSpan={colCount} className="px-4 py-10 text-center text-muted-foreground">{P.empty}</td></tr>
                : rows.map((row) => (
                    <EnterpriseRow
                      key={row.id}
                      row={row}
                      cols={visible}
                      canWrite={canWrite}
                      isSelected={selectedId === row.id}
                      onSelect={() => setSelectedId(selectedId === row.id ? null : row.id)}
                      onEdit={() => openEdit(row)}
                      onStatusChange={(s) => handleStatusChange(row.id, s)}
                    />
                  ))}
            </tbody>
          </table>
        </div>

        {total > LIMIT && (
          <div className="flex flex-wrap gap-2 items-center justify-between px-4 py-2.5 border-t border-border bg-background flex-shrink-0">
            <p className="text-xs text-muted-foreground">{t(P.pagination, { total: fmt.number(total), page, pages: Math.ceil(total / LIMIT) })}</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="h-7 text-xs" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>{m.common.actions.previous}</Button>
              <Button variant="outline" size="sm" className="h-7 text-xs" disabled={page >= Math.ceil(total / LIMIT)} onClick={() => setPage((p) => p + 1)}>{m.common.actions.next}</Button>
            </div>
          </div>
        )}
      </div>

      {drilldownRow && <DrilldownModal product={drilldownRow} onClose={() => setDrilldownRow(null)} />}

      {canWrite && (
        <>
          <ProductFormDialog
            open={formOpen}
            product={editProduct}
            brands={brands}
            onBrandCreated={onBrandCreated}
            onClose={() => { setFormOpen(false); setEditProduct(null); }}
            onSaved={() => { setFormOpen(false); setEditProduct(null); load(); loadKpi(); }}
          />
          <ProductImportDialog open={importOpen} onClose={() => setImportOpen(false)} onImported={() => { load(); loadKpi(); }} />
        </>
      )}

      {selectedId && (
        <>
          <div className="fixed inset-0 z-40 bg-foreground/20" onClick={() => setSelectedId(null)}  role="button" tabIndex={0} onKeyDown={keyActivate}/>
          <ProductDetailDrawer productId={selectedId} canWrite={canWrite} onClose={() => setSelectedId(null)} onEdit={openEdit} />
        </>
      )}
    </div>
  );
}

// ─── Stock Register Tab (3-panel) ─────────────────────────────────────────────

function StockRegisterTab({ warehouses, brands, canWrite }: { warehouses: any[]; brands: any[]; canWrite: boolean }) {
  const { m, t, fmt } = useT();
  const R = m.products.register;
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [whFilter, setWhFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await productsApi.stockRegister({ search: search || undefined, warehouseId: whFilter || undefined, brandId: brandFilter || undefined, productType: typeFilter || undefined })); }
    catch (e: any) { toast.error(localizeError(e)); }
    finally { setLoading(false); }
  }, [search, whFilter, brandFilter, typeFilter]);
  useEffect(() => { load(); }, [load]);

  const stats = { total: rows.length, available: rows.filter((r) => r.status === 'AVAILABLE').length, warehouses: new Set(rows.map((r) => r.warehouseId).filter(Boolean)).size, products: new Set(rows.map((r) => r.productId)).size };

  function handleExport(format: 'xlsx' | 'csv') {
    const filter: Record<string, string> = {};
    if (search) filter.search = search;
    if (whFilter) filter.warehouseId = whFilter;
    if (brandFilter) filter.brandId = brandFilter;
    if (typeFilter) filter.productType = typeFilter;
    downloadAuthed(productsApi.exportUrl(format, filter), `stock-register.${format}`);
  }

  async function handleImport(file: File) {
    setImporting(true);
    try {
      const r = await productsApi.import(file);
      const { m: mm, t: tt } = getT();
      toast.success(tt(mm.products.register.imported, { created: r.created, updated: r.updated }));
      load();
    } catch (e: any) { toast.error(localizeError(e)); } finally { setImporting(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  const C = R.cols;
  const COLS = [
    { key: 'receiveDate',      label: C.date,         render: (r: any) => fmt.date(r.receiveDate) },
    { key: 'brand',            label: C.brand,        render: (r: any) => r.brand || '—' },
    { key: 'awbNumber',        label: C.awb,          render: (r: any) => <span className="font-mono text-xs">{r.awbNumber || '—'}</span> },
    { key: 'invoiceNumber',    label: C.invoice,      render: (r: any) => <span className="font-mono text-xs">{r.invoiceNumber || '—'}</span> },
    { key: 'gswNumber',        label: C.customerCase, render: (r: any) => <span className="font-mono text-xs">{r.gswNumber || '—'}</span> },
    { key: 'productType',      label: C.type,         render: (r: any) => <Badge variant="outline" className={cn('text-xs rounded-full', TYPE_BADGE[r.productType])}>{labelOf(m.products.type, r.productType)}</Badge> },
    { key: 'productName',      label: C.product,      render: (r: any) => <span className="font-medium">{r.productName}</span> },
    { key: 'model',            label: C.model,        render: (r: any) => r.model || '—' },
    { key: 'vendorPartNumber', label: C.vendorPart,   render: (r: any) => <span className="font-mono text-xs">{r.vendorPartNumber || '—'}</span> },
    { key: 'partNumber',       label: C.partNumber,   render: (r: any) => <span className="font-mono text-xs">{r.partNumber || '—'}</span> },
    { key: 'serialNumber',     label: C.serial,       render: (r: any) => <span className="font-mono text-xs">{r.serialNumber || '—'}</span> },
    { key: 'description',      label: C.description,  render: (r: any) => <span className="max-w-[120px] truncate block text-xs text-muted-foreground">{r.description || '—'}</span> },
    { key: 'warehouse',        label: C.wh,           render: (r: any) => r.warehouse || '—' },
    { key: 'qty',              label: C.qty,          render: (r: any) => <span className="font-bold">{r.qty}</span> },
  ];

  const filterDefs = [
    { label: R.warehouse, value: whFilter, onChange: setWhFilter, options: warehouses.map((w) => ({ value: w.id, label: `${w.code} — ${w.name}` })) },
    { label: R.brand, value: brandFilter, onChange: setBrandFilter, options: brands.map((b) => ({ value: b.id, label: b.name })) },
    { label: R.type, value: typeFilter, onChange: setTypeFilter, options: PRODUCT_TYPES.map((x) => ({ value: x, label: labelOf(m.products.type, x) })) },
  ];
  const actions = [
    { label: R.template, icon: FileText, action: () => downloadAuthed(productsApi.templateUrl(), 'template.xlsx'), show: true },
    { label: R.import, icon: Upload, action: () => fileRef.current?.click(), show: canWrite },
    { label: R.exportXlsx, icon: Download, action: () => handleExport('xlsx'), show: true },
    { label: R.exportCsv, icon: Download, action: () => handleExport('csv'), show: true },
  ].filter((a) => a.show);

  return (
    <div className="flex flex-col lg:flex-row gap-4 lg:h-[calc(100vh-220px)] min-h-0">
      <div className="lg:w-56 flex-shrink-0 flex flex-col gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input placeholder={R.search} className="pl-8 h-8 text-xs" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="bg-card border border-border rounded-xl p-3 space-y-3 shadow-sm">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5"><Filter className="w-3 h-3" /> {R.filters}</p>
          {filterDefs.map(({ label, value, onChange, options }) => (
            <div key={label} className="space-y-1">
              <label className="text-xs text-muted-foreground">{label}</label>
              <select className="w-full border border-border rounded-lg px-2.5 py-1.5 text-xs" value={value} onChange={(e) => onChange(e.target.value)}>
                <option value="">{R.all}</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          ))}
        </div>
        <div className="bg-card border border-border rounded-xl p-3 space-y-2 shadow-sm">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5"><BarChart3 className="w-3 h-3" /> {R.summary}</p>
          {[{ label: R.totalItems, value: stats.total, icon: Box }, { label: R.available, value: stats.available, icon: CheckCircle2 }, { label: R.warehouses, value: stats.warehouses, icon: Building2 }, { label: R.products, value: stats.products, icon: Package }].map(({ label, value, icon: Icon }) => (
            <div key={label} className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className="w-3.5 h-3.5 text-primary" />{label}</div>
              <span className="text-xs font-bold">{loading ? '…' : fmt.number(value)}</span>
            </div>
          ))}
        </div>
        <div className="bg-card border border-border rounded-xl p-3 space-y-2 shadow-sm">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{R.importExport}</p>
          {actions.map(({ label, icon: Icon, action }) => (
            <Button key={label} variant="outline" size="sm" className="w-full h-7 text-xs gap-1 justify-start" onClick={action}>
              <Icon className="w-3 h-3 text-muted-foreground" />{label}
            </Button>
          ))}
          <input ref={fileRef} type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImport(f); }} />
        </div>
      </div>

      <div className="flex-1 min-w-0 min-h-[320px] flex flex-col bg-card border border-border rounded-xl shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-background flex-shrink-0">
          <span className="text-xs font-semibold text-foreground-secondary">{loading ? R.loading : t(R.items, { count: fmt.number(rows.length) })}</span>
          <span className="text-xs text-muted-foreground hidden sm:inline">{R.clickRow}</span>
        </div>
        <div className="overflow-auto flex-1">
          <table className="w-full text-xs min-w-[1200px]">
            <thead className="sticky top-0 z-10 table-head">
              <tr>
                {COLS.map((c) => <th key={c.key} className="text-left px-3 py-cell whitespace-nowrap border-b border-border">{c.label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? [...Array(8)].map((_, i) => <tr key={i}>{COLS.map((_, j) => <td key={j} className="px-3 py-cell"><Skeleton className="h-3.5" /></td>)}</tr>)
                : rows.length === 0 ? <tr><td colSpan={COLS.length} className="px-4 py-10 text-center text-muted-foreground">{R.empty}</td></tr>
                : rows.map((r, i) => (
                  <tr key={r.id} onClick={() => setSelected(r)}
                    className={cn('cursor-pointer transition-colors', i % 2 === 1 ? 'bg-background/60' : 'bg-card', selected?.id === r.id ? 'bg-accent ring-1 ring-inset ring-ring' : 'hover:bg-accent/40')} tabIndex={0} onKeyDown={keyActivate}>
                    {COLS.map((c) => <td key={c.key} className="px-3 py-cell whitespace-nowrap">{c.render(r)}</td>)}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={cn('lg:w-72 flex-shrink-0 flex flex-col gap-3 transition-all', !selected && 'opacity-40 pointer-events-none')}>
        {selected ? (
          <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="bg-background border-b border-border px-4 py-3 flex items-start justify-between">
              <div>
                <p className="font-bold text-foreground text-sm">{selected.productName}</p>
                <p className="text-muted-foreground text-xs mt-0.5 font-mono">{selected.partNumber || selected.productCode}</p>
              </div>
              <button onClick={() => setSelected(null)} className="text-muted-foreground hover:text-foreground-secondary" aria-label={m.common.actions.close}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className={cn('text-xs rounded-full', TYPE_BADGE[selected.productType])}>{labelOf(m.products.type, selected.productType)}</Badge>
                <Badge variant="outline" className={cn('text-xs rounded-full', STATUS_BADGE[selected.status] ?? 'bg-muted text-foreground-secondary')}>{labelOf(m.status.stock, selected.status)}</Badge>
              </div>
              {[{ label: R.sections.receiving, rows: [{ l: C.date, v: fmt.date(selected.receiveDate) }, { l: C.awb, v: selected.awbNumber || '—', mo: true }, { l: C.invoice, v: selected.invoiceNumber || '—', mo: true }, { l: C.customerCase, v: selected.gswNumber || '—', mo: true }] },
                { label: R.sections.product, rows: [{ l: C.brand, v: selected.brand || '—' }, { l: C.model, v: selected.model || '—' }, { l: C.vendorPart, v: selected.vendorPartNumber || '—', mo: true }, { l: C.partNumber, v: selected.partNumber || '—', mo: true }, { l: C.serial, v: selected.serialNumber || '—', mo: true }] },
                { label: R.sections.location, rows: [{ l: C.wh, v: selected.warehouse || '—' }, { l: C.rack, v: selected.rack || '—' }, { l: C.slot, v: selected.slot || '—' }, { l: C.qty, v: String(selected.qty) }] },
              ].map(({ label, rows: rs }) => (
                <div key={label}>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">{label}</p>
                  <div className="space-y-1">
                    {rs.map(({ l, v, mo }: { l: string; v: string; mo?: boolean }) => (
                      <div key={l} className="flex items-start justify-between gap-2 text-xs">
                        <span className="text-muted-foreground flex-shrink-0">{l}</span>
                        <span className={cn('text-foreground text-right break-all', mo && 'font-mono')}>{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-xl p-6 text-center text-muted-foreground hidden lg:block">
            <ChevronRight className="w-6 h-6 mx-auto mb-2 opacity-40" />
            <p className="text-sm">{R.selectRow}</p>
          </div>
        )}
      </div>

      {importing && <div className="fixed inset-0 z-50 bg-foreground/30 flex items-center justify-center"><div className="bg-card rounded-xl p-6 text-sm font-medium text-primary animate-pulse">{R.importing}</div></div>}
    </div>
  );
}

// ─── Tab bar ──────────────────────────────────────────────────────────────────

function TabBar({ active, onChange }: { active: string; onChange: (t: string) => void }) {
  const { m } = useT();
  const tabs = [{ id: 'master', label: m.products.tabs.master, icon: Tag }, { id: 'register', label: m.products.tabs.register, icon: Layers }];
  return (
    <div className="flex gap-1 bg-muted rounded-lg p-1">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button key={id} onClick={() => onChange(id)}
          className={cn('flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-md text-sm font-medium transition-all',
            active === id ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground-secondary')}>
          <Icon className="w-4 h-4" />{label}
        </button>
      ))}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ProductsPage() {
  const { m } = useT();
  const user = useAuthStore((s) => s.user);
  const canWrite = canWriteProducts(user?.role);
  const [tab, setTab] = useState<'master' | 'register'>('master');
  const [brands, setBrands] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);

  useEffect(() => {
    Promise.all([warehouseApi.brands(), warehouseApi.list()])
      .then(([b, w]) => { setBrands(b); setWarehouses(w); })
      .catch(() => {});
  }, []);

  // Brand quick-add: show the new brand in every brand list right away.
  const onBrandCreated = useCallback((b: any) => {
    setBrands((list) => (list.some((x) => x.id === b.id) ? list : [...list, b].sort((a, z) => String(a.name).localeCompare(String(z.name)))));
  }, []);

  return (
    <div className="p-4 sm:p-6 sm:p-5 flex flex-col gap-4 h-full overflow-hidden">
      <div className="flex items-center justify-between flex-wrap gap-3 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-primary rounded-xl flex items-center justify-center">
            <Tag className="w-4.5 h-4.5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-foreground">{m.products.title}</h1>
            <p className="text-xs text-muted-foreground mt-0.5">{m.products.subtitle}</p>
          </div>
        </div>
        <TabBar active={tab} onChange={(t) => setTab(t as 'master' | 'register')} />
      </div>

      {tab === 'master'
        ? <EnterpriseMasterTab brands={brands} warehouses={warehouses} canWrite={canWrite} userId={user?.id} onBrandCreated={onBrandCreated} />
        : <StockRegisterTab warehouses={warehouses} brands={brands} canWrite={canWrite} />
      }
    </div>
  );
}
