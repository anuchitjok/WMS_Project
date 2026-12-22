'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { requestsApi, warehouseApi, thaiAddressApi, type ThaiTambon } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';
import type { WithdrawalRequest, RequestStage } from '@/types';
import type { PaginatedResponse } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import Link from 'next/link';
import { REQUEST_STAGE_COLORS, REQUEST_STAGE_LABELS, REQUEST_STATUS_COLORS } from '@/lib/utils';
import { labelOf, useT } from '@/i18n';
import { Plus, Trash2, User, Search, ChevronDown, AlertTriangle, Package, CheckCircle2, Eye, Send, X, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { requestsApiP4, DELIVERY_METHODS, type DeliveryMethod } from '@/lib/api-requests';
import { DeliveryMethodBadge } from '@/components/requests/delivery-method-badge';
import { PickList } from '@/components/ui/pick-list';
import { Field } from '@/components/ui/field';
import { keyActivate } from '@/lib/a11y';

// ── Lifecycle timeline row ──────────────────────────────────────────────────────
function TimelineRow({ label, who, at, done, tone = 'slate' }: {
  label: string; who?: string; at?: string | null; done: boolean; tone?: 'slate' | 'green' | 'red';
}) {
  const { fmt } = useT();
  const dot = !done ? 'bg-border' : tone === 'red' ? 'bg-destructive' : tone === 'green' ? 'bg-primary' : 'bg-border-strong';
  return (
    <li className="flex items-start gap-3">
      <span className={`mt-1 h-2.5 w-2.5 rounded-full shrink-0 ${dot}`} />
      <div className="min-w-0">
        <p className={`text-sm ${done ? 'text-foreground' : 'text-muted-foreground'}`}>{label}</p>
        {(who || at) && (
          <p className="text-xs text-muted-foreground">
            {who}{who && at ? ' · ' : ''}{at ? fmt.dateTime(at) : ''}
          </p>
        )}
      </div>
    </li>
  );
}

// ── Types ────────────────────────────────────────────────────────────────────

interface ProductAvailable {
  id: string;
  code: string;
  name: string;
  brand?: { id: string; name: string } | null;
  availableQty: number;
  /** RQ22: false when the product's status keeps it out of requests. Absent on the older API shape → treat as requestable. */
  requestable?: boolean;
}

interface Brand { id: string; name: string; }

/** RQ22: why a brand cannot be picked, or null when it can. */
type BrandWhy = 'noProducts' | 'noActive' | 'noStock' | null;

/** A brand as the Brand dropdown shows it: always listed, disabled only when nothing can be requested. */
interface BrandOption extends Brand {
  disabled: boolean;
  why: BrandWhy;
}

/** The older API shape had no `requestable` field and only ever returned ACTIVE rows. */
const isRequestable = (p: ProductAvailable) => p.requestable !== false;

/**
 * RQ22 — the Brand dropdown used to be `brands.filter(has a product)`, so a brand
 * whose products were all non-ACTIVE disappeared without a word (users saw only
 * "ACER"). Every brand is listed now; one with no requestable SKU is disabled and
 * carries the reason. A brand that has requestable SKUs but no stock stays
 * selectable — exactly as before — and only shows a hint.
 */
function brandOptionsFrom(brands: Brand[], products: ProductAvailable[]): BrandOption[] {
  return brands.map((b) => {
    const mine = products.filter((p) => p.brand?.id === b.id);
    const requestable = mine.filter(isRequestable);
    const why: BrandWhy = requestable.length === 0
      ? (mine.length === 0 ? 'noProducts' : 'noActive')
      : requestable.every((p) => p.availableQty <= 0) ? 'noStock' : null;
    return { ...b, disabled: requestable.length === 0, why };
  });
}

interface ItemRow {
  brandId: string;
  productId: string;
  quantity: number;
}

// ── Constants ────────────────────────────────────────────────────────────────

// Filter by the derived stage (request + its fulfillment task), the same value
// the badges show — so every request is reachable, including in-fulfillment ones.
const STAGE_VALUES: (RequestStage | 'ALL')[] = ['ALL', ...(Object.keys(REQUEST_STAGE_LABELS) as RequestStage[])];

/** Badge for a request: the derived stage when the API sent one, else the raw status. */
function RequestStageBadge({ req }: { req: WithdrawalRequest }) {
  const { m } = useT();
  if (req.stage) {
    return (
      <Badge className={REQUEST_STAGE_COLORS[req.stage]} variant="outline">
        {labelOf(m.status.stage, req.stage)}
      </Badge>
    );
  }
  return (
    <Badge className={REQUEST_STATUS_COLORS[req.status]} variant="outline">
      {labelOf(m.status.request, req.status)}
    </Badge>
  );
}

const EMPTY_ITEM: ItemRow = { brandId: '', productId: '', quantity: 1 };

// ── SearchableDropdown ────────────────────────────────────────────────────────

function SearchableDropdown({
  placeholder,
  value,
  options,
  renderOption,
  renderSelected,
  onSelect,
  disabled,
}: {
  placeholder: string;
  value: string;
  options: { value: string; label: string; sublabel?: string }[];
  renderOption?: (opt: { value: string; label: string; sublabel?: string }) => React.ReactNode;
  renderSelected?: () => React.ReactNode;
  onSelect: (val: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const { m } = useT();

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filtered = options.filter(
    (o) =>
      o.label.toLowerCase().includes(search.toLowerCase()) ||
      (o.sublabel ?? '').toLowerCase().includes(search.toLowerCase()),
  );

  const selected = options.find((o) => o.value === value);

  return (
    <div ref={ref} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => { setOpen((v) => !v); setSearch(''); }}
        className="w-full flex items-center justify-between px-3 py-2 text-sm border border-input rounded-md bg-background hover:bg-accent/30 disabled:opacity-50 disabled:cursor-not-allowed text-left transition-colors"
      >
        <span className={selected ? 'text-foreground truncate' : 'text-muted-foreground'}>
          {renderSelected ? renderSelected() : selected?.label ?? placeholder}
        </span>
        <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0 ml-2" />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full min-w-[240px] bg-card border border-border rounded-lg shadow-xl">
          <div className="p-2 border-b border-border">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <input
                autoFocus
                className="w-full pl-8 pr-3 py-1.5 text-sm border border-border rounded-md outline-none focus-visible:ring-ring focus-visible:ring-1 focus-visible:ring-ring/20"
                placeholder={m.common.search.placeholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <ul className="max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-3 text-sm text-muted-foreground text-center">{m.common.states.noResults}</li>
            ) : (
              filtered.map((o) => (
                <li
                  key={o.value}
                  onClick={() => { onSelect(o.value); setOpen(false); }}
                  className={`px-3 py-2 text-sm cursor-pointer transition-colors ${
                    o.value === value
                      ? 'bg-accent text-primary'
                      : 'hover:bg-muted text-foreground-secondary'
                  }`}
                 role="button" tabIndex={0} onKeyDown={keyActivate}>
                  {renderOption ? renderOption(o) : (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{o.label}</span>
                      {o.sublabel && <span className="text-xs text-muted-foreground">{o.sublabel}</span>}
                    </div>
                  )}
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── Item Card ─────────────────────────────────────────────────────────────────

function ItemCard({
  idx,
  item,
  brands,
  brandProducts,
  selectedProduct,
  canRemove,
  onUpdate,
  onRemove,
}: {
  idx: number;
  item: ItemRow;
  brands: BrandOption[];
  brandProducts: ProductAvailable[];
  selectedProduct: ProductAvailable | undefined;
  canRemove: boolean;
  onUpdate: (patch: Partial<ItemRow>) => void;
  onRemove: () => void;
}) {
  const { m, t, fmt } = useT();
  const R = m.requests;
  const overQty = !!selectedProduct && item.quantity > selectedProduct.availableQty;
  const stockOk = !!selectedProduct && selectedProduct.availableQty > 0;

  return (
    <Card className="border-primary/20 shadow-none overflow-visible">
      <CardHeader className="border-b pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-xs font-semibold px-2.5 py-0.5">
              {t(R.itemNo, { n: idx + 1 })}
            </Badge>
          </div>
          {canRemove && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onRemove}
              className="h-7 w-7 p-0 text-danger-foreground hover:text-danger-foreground hover:bg-danger-subtle"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {/* Row 1: Brand | SKU */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* Brand */}
          <Field className="space-y-1.5">
            <Label className="text-sm font-medium">
              {R.brand} <span className="text-danger-foreground">*</span>
            </Label>
            <Select
              value={item.brandId}
              onValueChange={(v) => onUpdate({ brandId: v ?? '' })}
            >
              <SelectTrigger className="bg-background">
                <SelectValue>
                  {item.brandId
                    ? brands.find((b) => b.id === item.brandId)?.name
                    : <span className="text-muted-foreground">{R.selectBrand}</span>}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {brands.length === 0 && (
                  <p className="px-2 py-1.5 text-xs text-muted-foreground">{R.brandNone}</p>
                )}
                {brands.map((b) => (
                  // RQ22: a brand with nothing requestable is shown and disabled with its
                  // reason, never dropped from the list.
                  <SelectItem key={b.id} value={b.id} disabled={b.disabled}>
                    <span className="flex w-full items-center justify-between gap-3">
                      <span className="truncate">{b.name}</span>
                      {b.why && (
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {labelOf(R.brandWhy, b.why)}
                        </span>
                      )}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {brands.some((b) => b.disabled) && (
              <p className="text-xs text-muted-foreground">{R.brandGreyHint}</p>
            )}
          </Field>

          {/* SKU */}
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">
              {R.sku} <span className="text-danger-foreground">*</span>
            </Label>
            <SearchableDropdown
              placeholder={item.brandId ? R.searchSku : R.selectBrandFirst}
              disabled={!item.brandId}
              value={item.productId}
              options={brandProducts.map((p) => ({
                value: p.id,
                label: `${p.code} — ${p.name}`,
                sublabel: t(R.avail, { qty: p.availableQty }),
              }))}
              renderOption={(o) => {
                const prod = brandProducts.find((p) => p.id === o.value);
                const qty = prod?.availableQty ?? 0;
                return (
                  <div className="flex items-center justify-between gap-3 py-0.5">
                    <div className="flex flex-col min-w-0">
                      <span className="font-mono text-xs font-semibold text-foreground truncate">{prod?.code}</span>
                      <span className="text-xs text-muted-foreground truncate">{prod?.name}</span>
                    </div>
                    <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      qty === 0 ? 'bg-danger-subtle text-danger-foreground' : 'bg-accent text-primary'
                    }`}>
                      {qty}
                    </span>
                  </div>
                );
              }}
              renderSelected={() =>
                selectedProduct ? (
                  <span className="font-mono text-xs font-medium">
                    {selectedProduct.code} — {selectedProduct.name}
                  </span>
                ) : undefined
              }
              onSelect={(v) => onUpdate({ productId: v })}
            />
          </div>
        </div>

        {/* Row 2: Quantity | Available Stock */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* Quantity */}
          <Field className="space-y-1.5">
            <Label className="text-sm font-medium">
              {R.quantity} <span className="text-danger-foreground">*</span>
            </Label>
            <Input
              type="number"
              min={1}
              max={selectedProduct?.availableQty ?? undefined}
              value={item.quantity}
              onChange={(e) => onUpdate({ quantity: Number(e.target.value) })}
              className={overQty ? 'border-danger-border focus-visible:border-destructive' : ''}
            />
          </Field>

          {/* Available Stock display */}
          <div className="space-y-1.5">
            <Label className="text-sm font-medium text-muted-foreground">{R.availableStock}</Label>
            {selectedProduct ? (
              <div className={`flex items-center gap-2 px-3 py-2 rounded-md border text-sm font-semibold ${
                stockOk
                  ? 'bg-accent border-success-border text-primary'
                  : 'bg-danger-subtle border-danger-border text-danger-foreground'
              }`}>
                {stockOk
                  ? <CheckCircle2 className="h-4 w-4 shrink-0" />
                  : <AlertTriangle className="h-4 w-4 shrink-0" />}
                {t(R.unitsCount, { count: fmt.number(selectedProduct.availableQty) })}
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-dashed border-border bg-background text-sm text-muted-foreground">
                <Package className="h-4 w-4" />
                {R.selectSkuFirst}
              </div>
            )}
          </div>
        </div>

        {/* Product Summary Panel */}
        {selectedProduct && (
          <div className="rounded-lg bg-muted/30 border border-border p-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">{R.productDetail}</p>
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">{R.sku}</p>
                <p className="font-mono font-semibold text-foreground">{selectedProduct.code}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{R.available}</p>
                <Badge
                  variant="secondary"
                  className={`text-xs mt-0.5 ${stockOk ? 'bg-accent text-primary' : 'bg-danger-subtle text-danger-foreground'}`}
                >
                  {t(R.unitsCount, { count: fmt.number(selectedProduct.availableQty) })}
                </Badge>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{R.brand}</p>
                <p className="text-foreground-secondary font-medium truncate">{selectedProduct.brand?.name ?? '—'}</p>
              </div>
            </div>
            <p className="text-foreground font-medium mt-2 text-sm">{selectedProduct.name}</p>
          </div>
        )}

        {/* Qty over-stock warning */}
        {overQty && (
          <div className="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-subtle px-3 py-2.5 text-sm text-danger-foreground">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {R.overQty}{' '}
              {R.maxAllowed} <span className="font-bold">{selectedProduct!.availableQty}</span>
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function RequestsPage() {
  const { user } = useAuthStore();
  const { m, t, fmt } = useT();
  const R = m.requests;

  const [data, setData] = useState<PaginatedResponse<WithdrawalRequest> | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  // P4 4.1: server-side search, debounced so typing does not fire a request per key.
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const next = searchInput.trim();
    if (next === q) return;
    const h = setTimeout(() => { setQ(next); setPage(1); }, 350);
    return () => clearTimeout(h);
  }, [searchInput, q]);

  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Detail / action state
  const [detailReq, setDetailReq] = useState<WithdrawalRequest | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null); // 'submit' | 'cancel'

  const [brands, setBrands] = useState<Brand[]>([]);
  const [allProducts, setAllProducts] = useState<ProductAvailable[]>([]);

  const [rmaCaseNumber, setRmaCaseNumber] = useState('');
  const [remark, setRemark] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('COLLECT');
  // Migration 44 — the delivery address, asked for only when Ship is chosen.
  const [shipTo, setShipTo] = useState({
    name: '', phone: '', address: '', note: '',
    tambonId: '', tambon: '', district: '', province: '', postCode: '',
  });
  const [placeQuery, setPlaceQuery] = useState('');
  const [places, setPlaces] = useState<ThaiTambon[]>([]);
  const [placesLoading, setPlacesLoading] = useState(false);

  // One call per thought, not per keystroke. Digits are read as a postal code
  // and anything else as a place name - the server decides which, so the box
  // takes "10330" and "บางรัก" alike.
  useEffect(() => {
    const q = placeQuery.trim();
    if (deliveryMethod !== 'SHIP' || q.length < 2) { setPlaces([]); return; }
    let live = true;
    setPlacesLoading(true);
    const id = setTimeout(() => {
      thaiAddressApi.search(q, 30)
        .then((r) => { if (live) setPlaces(r.rows); })
        .catch(() => { if (live) setPlaces([]); })
        .finally(() => { if (live) setPlacesLoading(false); });
    }, 250);
    return () => { live = false; clearTimeout(id); };
  }, [placeQuery, deliveryMethod]);
  const [items, setItems] = useState<ItemRow[]>([{ ...EMPTY_ITEM }]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await requestsApi.list({
        stage: status !== 'ALL' ? status : undefined,
        q: q || undefined,
        page,
        limit: 20,
      });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [status, page, q]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!open) return;
    // Reset scroll to top every time the dialog opens
    scrollRef.current?.scrollTo({ top: 0 });
    Promise.all([
      warehouseApi.brands().catch(() => []),
      requestsApi.productsAvailable().catch(() => []),
    ]).then(([b, prods]) => {
      setBrands(b as Brand[]);
      setAllProducts(prods as ProductAvailable[]);
    });
  }, [open]);

  function resetForm() {
    setRmaCaseNumber('');
    setRemark('');
    setDeliveryMethod('COLLECT');
    setShipTo({ name: '', phone: '', address: '', note: '', tambonId: '', tambon: '', district: '', province: '', postCode: '' });
    setPlaceQuery('');
    setPlaces([]);
    setItems([{ ...EMPTY_ITEM }]);
  }

  function addItem() {
    setItems((prev) => [...prev, { ...EMPTY_ITEM }]);
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  function updateItem(index: number, patch: Partial<ItemRow>) {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const next = { ...item, ...patch };
        if (patch.brandId !== undefined && patch.brandId !== item.brandId) {
          next.productId = '';
          next.quantity = 1;
        }
        return next;
      }),
    );
  }

  // RQ22: every brand is offered; the ones with nothing requestable are disabled
  // with a reason instead of being filtered out of the list.
  const brandOptions = brandOptionsFrom(brands, allProducts);
  // Requestable SKUs that have no brand at all: unreachable through the Brand
  // field (brand is mandatory), so say so rather than leave them invisible.
  const unbrandedCount = allProducts.filter((p) => isRequestable(p) && !p.brand?.id).length;

  function productsForBrand(brandId: string) {
    const pool = allProducts.filter(isRequestable);
    if (!brandId) return pool;
    return pool.filter((p) => p.brand?.id === brandId);
  }

  function getProduct(productId: string) {
    return allProducts.find((p) => p.id === productId);
  }

  function openDetail(req: WithdrawalRequest) {
    setDetailReq(req);
    setDetailOpen(true);
  }

  async function handleSubmitReq(id: string) {
    setActionLoading('submit');
    try {
      await requestsApi.submit(id);
      toast.success(R.toast.submitted);
      setDetailOpen(false);
      load();
    } catch (e: any) {
      toast.error(e.message || R.toast.submitFailed);
    } finally {
      setActionLoading(null);
    }
  }

  async function handleCancelReq(id: string) {
    setActionLoading('cancel');
    try {
      await requestsApi.cancel(id);
      toast.success(R.toast.cancelled);
      setDetailOpen(false);
      load();
    } catch (e: any) {
      toast.error(e.message || R.toast.cancelFailed);
    } finally {
      setActionLoading(null);
    }
  }

  // Phase 4: what still blocks Create Request (same checks as handleSubmit and the API).
  const missingForCreate = [
    !rmaCaseNumber.trim() && R.need.rma,
    items.some((i) => !i.brandId) && R.need.brand,
    items.some((i) => !i.productId) && R.need.sku,
    items.some((i) => !(Number(i.quantity) >= 1)) && R.need.qty,
  ].filter(Boolean) as string[];

  async function handleSubmit() {
    if (!rmaCaseNumber.trim()) { toast.error(R.toast.rmaRequired); return; }
    if (items.some((i) => !i.brandId)) { toast.error(R.toast.brandRequired); return; }
    if (items.some((i) => !i.productId)) { toast.error(R.toast.skuRequired); return; }
    if (items.some((i) => i.quantity < 1)) { toast.error(R.toast.qtyMin); return; }
    for (const item of items) {
      const prod = getProduct(item.productId);
      if (prod && item.quantity > prod.availableQty) {
        toast.error(t(R.toast.overStock, { code: prod.code, qty: prod.availableQty }));
        return;
      }
    }

    // The owner's rule: a half-filled delivery address is a warning, not a
    // refusal. The person raising the request often does not have the whole
    // address yet, and the warehouse fills the rest in before it ships.
    if (deliveryMethod === 'SHIP' && !(shipTo.name.trim() && shipTo.address.trim() && shipTo.postCode)) {
      toast.warning(R.shipTo.incomplete);
    }

    setSubmitting(true);
    try {
      await requestsApiP4.create({
        rmaCaseNumber: rmaCaseNumber.trim(),
        remark: remark.trim() || undefined,
        deliveryMethod,
        ...(deliveryMethod === 'SHIP' ? {
          shipToName: shipTo.name.trim() || undefined,
          shipToPhone: shipTo.phone.trim() || undefined,
          shipToAddress: shipTo.address.trim() || undefined,
          shipToTambonId: shipTo.tambonId || undefined,
          shipToTambon: shipTo.tambon || undefined,
          shipToDistrict: shipTo.district || undefined,
          shipToProvince: shipTo.province || undefined,
          shipToPostCode: shipTo.postCode || undefined,
          shipToNote: shipTo.note.trim() || undefined,
        } : {}),
        items: items.map((i) => ({ productId: i.productId, quantity: Number(i.quantity) })),
      });
      toast.success(R.toast.created);
      setOpen(false);
      resetForm();
      load();
    } catch (e: any) {
      toast.error(e.message || R.toast.createFailed);
    } finally {
      setSubmitting(false);
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="p-6 space-y-5">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{R.title}</h1>
          <p className="text-muted-foreground text-sm mt-1">{data ? t(R.count, { count: fmt.number(data.total) }) : m.common.states.loading}</p>
        </div>

        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetForm(); }}>
          <DialogTrigger render={<Button className="bg-primary hover:bg-primary-hover text-white" />}>
            <Plus className="h-4 w-4 mr-2" />{R.newRequest}
          </DialogTrigger>

          {/* ── Modal ── */}
          {/* sm:max-w-4xl overrides the base-ui default sm:max-w-sm; gap-0 overrides default gap-4 */}
          <DialogContent className="w-full sm:max-w-4xl max-h-[90vh] overflow-hidden flex flex-col p-0 gap-0">

            {/* ── Fixed header ── */}
            <DialogHeader className="px-6 pt-5 pb-4 border-b shrink-0">
              <DialogTitle className="text-lg font-semibold">{R.newTitle}</DialogTitle>
            </DialogHeader>

            {/* ── Pinned: Request Information (never scrolls away) ── */}
            <div className="shrink-0 px-6 py-4 border-b bg-muted/20">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                {R.requestInfo}
              </p>
              <div className="grid grid-cols-2 gap-4">
                {/* Created By */}
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium text-muted-foreground">{R.createdBy}</Label>
                  <div className="flex items-center gap-2 px-3 py-2.5 bg-background border border-border rounded-md text-sm">
                    <User className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="font-medium text-foreground truncate">{user?.fullName ?? '—'}</span>
                    {user?.username && (
                      <span className="text-muted-foreground shrink-0">({user.username})</span>
                    )}
                  </div>
                </div>
                {/* RMA Case Number */}
                <Field className="space-y-1.5">
                  <Label className="text-sm font-medium">
                    {R.rmaCase} <span className="text-danger-foreground">*</span>
                  </Label>
                  <Input
                    placeholder="RMA-2026-0001"
                    value={rmaCaseNumber}
                    onChange={(e) => setRmaCaseNumber(e.target.value)}
                  />
                </Field>
                {/* P4 4.7: Delivery method — Collect (default) / Ship. No address fields yet (on hold). */}
                <div className="col-span-2 space-y-1.5">
                  <Label className="text-sm font-medium">{R.deliveryMethod}</Label>
                  <div role="radiogroup" aria-label={R.deliveryMethod} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {DELIVERY_METHODS.map((dm) => {
                      const on = deliveryMethod === dm;
                      const Icon = dm === 'SHIP' ? Truck : Package;
                      return (
                        <button
                          key={dm}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => setDeliveryMethod(dm)}
                          className={`flex items-center gap-3 rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                            on ? 'border-primary bg-accent ring-1 ring-ring/30' : 'border-input bg-background hover:bg-muted'
                          }`}
                        >
                          <Icon className={`h-4 w-4 shrink-0 ${on ? 'text-primary' : 'text-muted-foreground'}`} />
                          <span className="min-w-0">
                            <span className={`block font-medium ${on ? 'text-primary' : 'text-foreground'}`}>{R.delivery[dm]}</span>
                            <span className="block text-xs text-muted-foreground">{R.deliveryHint[dm]}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Migration 44 — Ship asks where it is going, here and now.
                    Nothing is required: an incomplete address warns on submit. */}
                {deliveryMethod === 'SHIP' && (
                  <div className="col-span-2 space-y-3 rounded-md border border-success-border bg-accent/40 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                      {R.shipTo.title}
                    </p>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field className="space-y-1.5">
                        <Label className="text-sm font-medium">{R.shipTo.name}</Label>
                        <Input value={shipTo.name} placeholder={R.shipTo.namePlaceholder}
                          onChange={(e) => setShipTo((v) => ({ ...v, name: e.target.value }))} />
                      </Field>
                      <Field className="space-y-1.5">
                        <Label className="text-sm font-medium">{R.shipTo.phone}</Label>
                        <Input value={shipTo.phone} placeholder={R.shipTo.phonePlaceholder} inputMode="tel"
                          onChange={(e) => setShipTo((v) => ({ ...v, phone: e.target.value }))} />
                      </Field>
                    </div>

                    <Field className="space-y-1.5">
                      <Label className="text-sm font-medium">{R.shipTo.address}</Label>
                      <Input value={shipTo.address} placeholder={R.shipTo.addressPlaceholder}
                        onChange={(e) => setShipTo((v) => ({ ...v, address: e.target.value }))} />
                    </Field>

                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">{R.shipTo.place}</Label>
                      <PickList
                        items={places.map((p) => ({
                          id: p.id,
                          label: `${p.nameTh} · ${p.district.nameTh} · ${p.district.province.nameTh}`,
                          hint: p.postCodeRemark ?? undefined,
                          trailing: p.postCode,
                        }))}
                        value={shipTo.tambonId}
                        onQuery={setPlaceQuery}
                        loading={placesLoading}
                        placeholder={R.shipTo.placePlaceholder}
                        empty={placeQuery.trim().length < 2 ? R.shipTo.placeStart : R.shipTo.placeNone}
                        clearLabel={R.shipTo.placeClear}
                        onChange={(id) => {
                          const p = places.find((x) => x.id === id);
                          setShipTo((v) => p
                            ? { ...v, tambonId: p.id, tambon: p.nameTh, district: p.district.nameTh,
                                province: p.district.province.nameTh, postCode: p.postCode }
                            : { ...v, tambonId: '', tambon: '', district: '', province: '', postCode: '' });
                        }}
                      />
                      {shipTo.tambonId ? (
                        <p className="text-xs text-foreground-secondary">
                          {shipTo.tambon} · {shipTo.district} · {shipTo.province} ·{' '}
                          <span className="font-mono font-semibold text-primary">{shipTo.postCode}</span>
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">{R.shipTo.placeHint}</p>
                      )}
                    </div>

                    <Field className="space-y-1.5">
                      <Label className="text-sm font-medium">{R.shipTo.note}</Label>
                      <Input value={shipTo.note} placeholder={R.shipTo.notePlaceholder}
                        onChange={(e) => setShipTo((v) => ({ ...v, note: e.target.value }))} />
                    </Field>
                  </div>
                )}
              </div>
            </div>

            {/* ── Scrollable body ── */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">

              {/* ── Requested Items ── */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-foreground">
                    {R.requestedItems}
                    <span className="ml-2 text-sm font-normal text-muted-foreground">
                      {t(R.itemCount, { count: items.length })}
                    </span>
                  </h3>
                  <Button type="button" variant="outline" size="sm" onClick={addItem} className="gap-1.5">
                    <Plus className="h-3.5 w-3.5" /> {R.addItem}
                  </Button>
                </div>

                {/* RQ22: SKUs with no brand can never be reached through the Brand field. */}
                {unbrandedCount > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {t(R.brandNoBrandItems, { count: unbrandedCount })}
                  </p>
                )}

                <div className="space-y-4">
                  {items.map((item, idx) => (
                    <ItemCard
                      key={idx}
                      idx={idx}
                      item={item}
                      brands={brandOptions}
                      brandProducts={productsForBrand(item.brandId)}
                      selectedProduct={getProduct(item.productId)}
                      canRemove={items.length > 1}
                      onUpdate={(patch) => updateItem(idx, patch)}
                      onRemove={() => removeItem(idx)}
                    />
                  ))}
                </div>
              </div>

              {/* ── Remarks ── */}
              <Card>
                <CardHeader className="border-b pb-3">
                  <CardTitle className="text-base font-semibold">{R.remarks}</CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-2">
                  <textarea
                    rows={5}
                    maxLength={500}
                    placeholder={R.remarksPlaceholder}
                    value={remark}
                    onChange={(e) => setRemark(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-input rounded-md bg-background resize-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-ring transition-colors"
                  />
                  <p className="text-right text-xs text-muted-foreground">{remark.length} / 500</p>
                </CardContent>
              </Card>
            </div>

            {/* ── Sticky Footer (plain div — avoids DialogFooter's -mx-4 -mb-4 that assumes p-4 on dialog) ── */}
            <div className="shrink-0 flex justify-end items-center gap-2 px-6 py-4 border-t bg-background">
              {missingForCreate.length > 0 && <p className="mr-auto text-xs text-warning-foreground">{t(R.stillNeeded, { list: missingForCreate.join(', ') })}</p>}
              <Button
                variant="outline"
                onClick={() => { setOpen(false); resetForm(); }}
                disabled={submitting}
              >
                {m.common.actions.cancel}
              </Button>
              <Button
                className="bg-primary hover:bg-primary-hover text-white min-w-[140px]"
                onClick={handleSubmit}
                disabled={submitting || missingForCreate.length > 0}
              >
                {submitting ? R.creating : R.create}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Filter bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={R.searchPlaceholder}
            aria-label={R.searchPlaceholder}
            className="pl-8"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground-secondary"
              aria-label={m.common.actions.clear}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <Select value={status} onValueChange={(v) => { setStatus(v ?? 'ALL'); setPage(1); }}>
          <SelectTrigger className="w-52">
            <SelectValue>{status === 'ALL' ? R.allStatuses : labelOf(m.status.stage, status)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {STAGE_VALUES.map((v) => <SelectItem key={v} value={v}>{v === 'ALL' ? R.allStatuses : labelOf(m.status.stage, v)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Detail Dialog */}
      {detailReq && (
        <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
          <DialogContent className="w-full sm:max-w-2xl max-h-[90vh] overflow-hidden flex flex-col p-0 gap-0">
            <DialogHeader className="px-6 pt-5 pb-4 border-b shrink-0 flex-row items-start justify-between">
              <div>
                <DialogTitle className="text-base font-semibold font-mono text-primary">
                  {detailReq.refNumber}
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">{fmt.dateTime(detailReq.createdAt)}</p>
              </div>
              <RequestStageBadge req={detailReq} />
            </DialogHeader>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Meta */}
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">{R.createdBy}</p>
                  <p className="font-medium">{detailReq.requester?.fullName ?? '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">{R.rmaCase}</p>
                  <p className="font-mono font-semibold text-info-foreground">{detailReq.rmaCaseNumber ?? '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">{R.deliveryMethod}</p>
                  <DeliveryMethodBadge value={(detailReq as any).deliveryMethod} />
                </div>
                {detailReq.notes && (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground mb-1">{R.remark}</p>
                    <p className="text-foreground-secondary">{detailReq.notes}</p>
                  </div>
                )}
              </div>

              {/* Items */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                  {t(R.detailItems, { count: detailReq.items?.length ?? 0 })}
                </p>
                <div className="rounded-lg border border-border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-background border-b border-border">
                        <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground">{R.sku}</th>
                        <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground">{R.product}</th>
                        <th className="text-right px-3 py-2 text-xs font-medium text-muted-foreground">{R.qtyRequested}</th>
                        <th className="text-right px-3 py-2 text-xs font-medium text-muted-foreground">{R.qtyApproved}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {detailReq.items?.map((item: any) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2 font-mono text-xs font-semibold text-foreground-secondary">
                            {item.product?.code ?? '—'}
                          </td>
                          <td className="px-3 py-2 text-foreground-secondary">{item.product?.name ?? '—'}</td>
                          <td className="px-3 py-2 text-right font-medium">{item.quantityRequested}</td>
                          <td className="px-3 py-2 text-right text-muted-foreground">
                            {item.quantityApproved ?? '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Progress timeline — real milestones the requester can trust */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">{R.progress}</p>
                <ol className="space-y-2.5">
                  <TimelineRow done label={R.tl.created} who={detailReq.requester?.fullName} at={detailReq.createdAt} />
                  <TimelineRow done={detailReq.status !== 'DRAFT'} label={R.tl.submitted} />
                  {detailReq.status === 'REJECTED'
                    ? <TimelineRow done label={R.tl.rejected} tone="red" who={detailReq.approver?.fullName} at={detailReq.approvedAt} />
                    : <TimelineRow done={!!detailReq.approvedAt} label={R.tl.approved} tone="green" who={detailReq.approver?.fullName} at={detailReq.approvedAt} />}
                  {detailReq.status !== 'REJECTED' && (
                    <TimelineRow
                      done={!!(detailReq as any).fulfillmentStatus || detailReq.status === 'COMPLETED'}
                      label={(detailReq as any).fulfillmentStatus
                        ? t(R.tl.fulfillmentAt, { status: labelOf(m.status.fulfillment, String((detailReq as any).fulfillmentStatus)) })
                        : R.tl.fulfillment}
                    />
                  )}
                </ol>
              </div>

              {/* Next-step hint — tells the requester where the request goes after approval */}
              {detailReq.status === 'APPROVED' && (
                <div className="flex items-start gap-2 rounded-lg bg-accent border border-success-border px-3 py-2.5 text-sm text-primary">
                  <Truck className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    {R.approvedHint}{' '}
                    <Link href="/outbound/fulfillment" className="font-semibold underline underline-offset-2">{R.fulfillmentBoard}</Link>.
                  </span>
                </div>
              )}

              {/* Status hint */}
              {detailReq.status === 'DRAFT' && (
                <div className="flex items-start gap-2 rounded-lg bg-warning-subtle border border-warning-border px-3 py-2.5 text-sm text-warning-foreground">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{R.draftHint} <strong className="mx-1">{R.submitForApproval}</strong> {R.draftHint2}</span>
                </div>
              )}
              {detailReq.rejectReason && (
                <div className="rounded-lg bg-danger-subtle border border-danger-border px-3 py-2.5 text-sm text-danger-foreground">
                  <p className="font-semibold mb-0.5">{R.rejectReason}</p>
                  <p>{detailReq.rejectReason}</p>
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="shrink-0 flex items-center justify-between gap-2 px-6 py-4 border-t bg-background">
              <div className="flex gap-2">
                {(detailReq.status === 'DRAFT' || detailReq.status === 'SUBMITTED') && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-danger-foreground border-danger-border hover:bg-danger-subtle"
                    disabled={!!actionLoading}
                    onClick={() => handleCancelReq(detailReq.id)}
                  >
                    <X className="h-3.5 w-3.5 mr-1" />
                    {actionLoading === 'cancel' ? R.cancelling : R.cancelRequest}
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setDetailOpen(false)}>
                  {m.common.actions.close}
                </Button>
                {detailReq.status === 'DRAFT' && (
                  <Button
                    size="sm"
                    className="bg-primary hover:bg-primary-hover text-white"
                    disabled={!!actionLoading}
                    onClick={() => handleSubmitReq(detailReq.id)}
                  >
                    <Send className="h-3.5 w-3.5 mr-1" />
                    {actionLoading === 'submit' ? R.submitting : R.submitForApproval}
                  </Button>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Table */}
      <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-background">
              <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{R.table.ref}</th>
              <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{R.table.createdBy}</th>
              <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{R.table.rmaCase}</th>
              <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{R.deliveryCol}</th>
              <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{R.table.status}</th>
              <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{R.table.items}</th>
              <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{R.table.created}</th>
              <th className="text-left px-4 py-3 font-medium text-foreground-secondary">{R.table.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              [...Array(6)].map((_, i) => (
                <tr key={i}>
                  {[...Array(8)].map((_, j) => (
                    <td key={j} className="px-4 py-3"><Skeleton className="h-4" /></td>
                  ))}
                </tr>
              ))
            ) : data?.data.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">{R.empty}</td>
              </tr>
            ) : (
              data?.data.map((req) => (
                <tr key={req.id} className="hover:bg-muted transition-colors">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{req.refNumber}</td>
                  <td className="px-4 py-3 text-foreground">{req.requester?.fullName ?? '—'}</td>
                  <td className="px-4 py-3 text-xs font-mono text-muted-foreground">
                    {req.rmaCaseNumber ? (
                      <span className="px-1.5 py-0.5 bg-info-subtle text-info-foreground rounded font-medium">
                        {req.rmaCaseNumber}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <DeliveryMethodBadge value={(req as any).deliveryMethod} />
                  </td>
                  <td className="px-4 py-3">
                    <RequestStageBadge req={req} />
                  </td>
                  <td className="px-4 py-3 text-foreground-secondary">{req.items?.length ?? 0}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">{fmt.dateTime(req.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-muted-foreground hover:text-foreground"
                        onClick={() => openDetail(req)}
                      >
                        <Eye className="h-3.5 w-3.5 mr-1" /> {R.view}
                      </Button>
                      {req.status === 'DRAFT' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-primary hover:text-primary hover:bg-accent"
                          onClick={() => handleSubmitReq(req.id)}
                          disabled={actionLoading === 'submit'}
                        >
                          <Send className="h-3.5 w-3.5 mr-1" /> {R.submit}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-background">
            <p className="text-sm text-muted-foreground">{t(m.common.pagination.pageOf, { page: data.page, pages: data.totalPages })}</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>{m.common.actions.previous}</Button>
              <Button variant="outline" size="sm" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>{m.common.actions.next}</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
