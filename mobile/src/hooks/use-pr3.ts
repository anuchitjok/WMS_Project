import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { qk, STOCK_ROOTS } from '../lib/query-keys';
import { requestsService, REQUEST_PENDING_STATUSES } from '../services/requests.service';
import { notificationsService } from '../services/notifications.service';
import { doaService, doaMasterData, rtvService } from '../services/doa.service';
import { cycleCountService } from '../services/cycle-count.service';
import { fulfillmentService } from '../services/fulfillment.service';
import { relocationService, type RelocationLine } from '../services/relocation.service';
import { warehouseService } from '../services/warehouse.service';
import { useStockMutation } from './use-mutations';

// ── Approval queue ──────────────────────────────────────────────────────────

/**
 * Pending requests, fetched one status at a time because the backend filter
 * takes a single value. Two small calls beat fetching everything and filtering
 * on the device.
 */
export function usePendingRequests() {
  return useQuery({
    queryKey: qk.approval.pending(),
    queryFn: async () => {
      const pages = await Promise.all(
        REQUEST_PENDING_STATUSES.map((status) => requestsService.list({ status, limit: 50 })),
      );
      const rows = pages.flatMap((p) => p.data ?? []);
      // The same request cannot be in two statuses, but be safe about it.
      return Array.from(new Map(rows.map((r) => [r.id, r])).values());
    },
  });
}

export function useRequest(id: string | undefined) {
  return useQuery({
    queryKey: ['requests', 'one', id ?? ''],
    queryFn: () => requestsService.byId(id as string),
    enabled: !!id,
  });
}

/** Approving reserves stock, so this invalidates the stock roots too. */
export function useDecideRequest(id: string) {
  return useStockMutation(
    (args: { approved: boolean; rejectReason?: string }) =>
      requestsService.decide(id, args.approved, args.rejectReason),
    { alsoInvalidate: [qk.approval.pending(), ['requests']] },
  );
}

// ── Notifications ───────────────────────────────────────────────────────────

export function useNotifications() {
  return useQuery({
    queryKey: qk.notifications.list(undefined),
    queryFn: () => notificationsService.list({ limit: 50 }),
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsService.markRead(id),
    retry: false,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => notificationsService.markAllRead(),
    retry: false,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

// ── DOA / RTV ───────────────────────────────────────────────────────────────

export function useDoaList() {
  return useQuery({ queryKey: ['doa', 'list'], queryFn: () => doaService.list() });
}

export function useRtvList() {
  return useQuery({ queryKey: ['rtv', 'list'], queryFn: () => rtvService.list() });
}

export function useDeclareDoa() {
  return useStockMutation(
    (args: { stockItemId: string; reason?: string; reasonCode?: string }) =>
      doaService.declare(args.stockItemId, { reason: args.reason, reasonCode: args.reasonCode }),
    { alsoInvalidate: [['doa'], ['rtv']] },
  );
}

export function useRaiseRtv() {
  return useStockMutation(
    (args: { stockItemId: string; vendorId?: string }) => doaService.raiseRtv(args.stockItemId, args.vendorId),
    { alsoInvalidate: [['doa'], ['rtv']] },
  );
}

/**
 * DOA reason codes. An empty list means the server accepts free text; a
 * non-empty one means it refuses anything but these codes.
 */
export function useDoaReasonCodes() {
  return useQuery({
    queryKey: ['master-data', 'reason-codes', 'DOA'],
    queryFn: () => doaMasterData.reasonCodes(),
    staleTime: 10 * 60 * 1000,
  });
}

export function useVendors() {
  return useQuery({
    queryKey: ['vendors'],
    queryFn: () => doaMasterData.vendors(),
    staleTime: 10 * 60 * 1000,
  });
}

// ── Cycle count (read only) ─────────────────────────────────────────────────

export function useCycleCounts() {
  return useQuery({ queryKey: qk.cycleCount.list(undefined), queryFn: () => cycleCountService.list() });
}

export function useCycleCountSchedule() {
  return useQuery({ queryKey: ['cycle-count', 'schedule'], queryFn: () => cycleCountService.schedule() });
}

// ── Packing ─────────────────────────────────────────────────────────────────

export function usePackingTasks() {
  return useQuery({
    queryKey: qk.fulfillment.list({ status: 'PACKING' }),
    queryFn: () => fulfillmentService.list({ status: 'PACKING' }),
  });
}

export function usePickedTasks() {
  return useQuery({
    queryKey: qk.fulfillment.list({ status: 'PICKED' }),
    queryFn: () => fulfillmentService.list({ status: 'PICKED' }),
  });
}

export function useStartPacking(id: string) {
  return useStockMutation(() => fulfillmentService.startPacking(id), {
    alsoInvalidate: [qk.fulfillment.one(id)],
  });
}

export function useUpdatePacking(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { cartonCount?: number; totalWeight?: number; notes?: string }) =>
      fulfillmentService.updatePacking(id, body),
    retry: false,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fulfillment'] }),
  });
}

export function useCompletePacking(id: string) {
  return useStockMutation(() => fulfillmentService.completePacking(id), {
    alsoInvalidate: [qk.fulfillment.one(id)],
  });
}

// ── Relocation (the live replacement for stock transfer) ────────────────────

export function useWarehouses() {
  return useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehouseService.list(),
    staleTime: 10 * 60 * 1000,
  });
}

export function useRelocations() {
  return useQuery({
    queryKey: ['relocations', 'list'],
    queryFn: () => relocationService.list({ limit: 50 }),
  });
}

/** Products that have movable stock, for the relocation picker. */
export function useMovableProducts(warehouseId: string | undefined, q: string) {
  return useQuery({
    queryKey: ['relocations', 'products', warehouseId ?? '', q],
    queryFn: () => relocationService.products(warehouseId as string, q || undefined),
    enabled: !!warehouseId,
  });
}

export function useMovableStock(args: { warehouseId?: string; productId?: string; slotId?: string }) {
  const enabled = !!args.warehouseId && (!!args.productId || !!args.slotId);
  return useQuery({
    queryKey: ['relocations', 'movable', args],
    queryFn: () =>
      relocationService.movable({
        warehouseId: args.warehouseId as string,
        productId: args.productId,
        slotId: args.slotId,
      }),
    enabled,
  });
}

export function useRelocationDestinations(args: { warehouseId?: string; stockItemId?: string }) {
  return useQuery({
    queryKey: ['relocations', 'destinations', args],
    queryFn: () =>
      relocationService.destinations({
        warehouseId: args.warehouseId as string,
        stockItemId: args.stockItemId as string,
      }),
    enabled: !!args.warehouseId && !!args.stockItemId,
  });
}

export function useCreateRelocation() {
  return useStockMutation(
    (body: { warehouseId: string; reason?: string; lines: RelocationLine[] }) =>
      relocationService.create(body),
    { alsoInvalidate: [['relocations']] },
  );
}

// ── Handover ────────────────────────────────────────────────────────────────

export function useHandoverTasks() {
  return useQuery({
    queryKey: qk.fulfillment.handoverQueue(),
    queryFn: () => fulfillmentService.handoverQueue(),
  });
}

/** Handing over closes the task and issues the goods, so stock roots go stale. */
export function useIssueToRma(id: string) {
  return useStockMutation(
    (args: { receiver: string; rmaId?: string }) => fulfillmentService.issueToRma(id, args.receiver, args.rmaId),
    { alsoInvalidate: [qk.fulfillment.handoverQueue(), qk.fulfillment.one(id), ['requests']] },
  );
}

export { STOCK_ROOTS };
