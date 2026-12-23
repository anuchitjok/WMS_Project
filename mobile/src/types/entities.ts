/**
 * Entity shapes confirmed against a running API with seeded data, not inferred
 * from the Prisma schema. Field names here are the ones the HTTP layer actually
 * sends — notably `product.code` (not `sku`) and `refNumber` (not `taskNo` /
 * `receiptNo`), which is what a screen must render to show anything at all.
 */
import type { FulfillmentStatus, StockStatus } from './api';

export interface Product {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  partNumber?: string | null;
  category?: string | null;
  unit?: string | null;
  serialControlled?: boolean;
  batchControlled?: boolean;
  minStock?: number | null;
  productStatus?: string | null;
  isActive?: boolean;
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  location?: string | null;
}

export interface Rack {
  id: string;
  warehouseId: string;
  code: string;
  name?: string | null;
  zone?: string | null;
}

export interface Slot {
  id: string;
  rackId: string;
  code: string;
  name?: string | null;
  level?: number | null;
  column?: number | null;
  slotType?: string | null;
  status?: string | null;
}

export interface StockItem {
  id: string;
  productId: string;
  serialNumber?: string | null;
  batchNumber?: string | null;
  quantity: number;
  status: StockStatus;
  ownershipType?: string | null;
  warehouseId: string;
  rackId?: string | null;
  slotId?: string | null;
  containerId?: string | null;
  receivedDate?: string | null;
  expiryDate?: string | null;
  notes?: string | null;
  updatedAt?: string;
  product?: Product | null;
  warehouse?: Warehouse | null;
  rack?: Rack | null;
  slot?: Slot | null;
}

/** A human-readable location, assembled from whatever the row carries. */
export function locationLabel(item: Pick<StockItem, 'rack' | 'slot' | 'warehouse'>): string {
  const parts = [item.warehouse?.code, item.rack?.code, item.slot?.code].filter(Boolean);
  return parts.length ? parts.join(' / ') : 'Unassigned';
}

export interface ReceivingItem {
  id: string;
  receivingId: string;
  productId: string;
  serialNumber?: string | null;
  batchNumber?: string | null;
  expiryDate?: string | null;
  quantity: number;
  condition?: string | null;
  itemCondition?: string | null;
  stockItemId?: string | null;
  inspectedQty?: number | null;
  inspectionOutcome?: string | null;
  inspectorNotes?: string | null;
  product?: Product | null;
  stockItem?: StockItem | null;
}

export interface Receiving {
  id: string;
  refNumber: string;
  sourceType?: string | null;
  sourceRef?: string | null;
  /** Lowercase workflow state, e.g. 'pending_inspection', 'completed'. */
  status: string;
  statusEnum?: string | null;
  poNumber?: string | null;
  supplierId?: string | null;
  awbNumber?: string | null;
  invoiceNumber?: string | null;
  receivedDate?: string | null;
  expectedDate?: string | null;
  notes?: string | null;
  createdAt?: string;
  items?: ReceivingItem[];
  discrepancies?: unknown[];
}

export interface FulfillmentItem {
  id: string;
  taskId: string;
  productId: string;
  stockItemId?: string | null;
  qtyRequested: number;
  qtyPicked: number;
  binLocation?: string | null;
  isShortPick?: boolean;
  pickedAt?: string | null;
  scanEventId?: string | null;
  product?: Product | null;
}

export interface FulfillmentTask {
  id: string;
  refNumber: string;
  requestId?: string | null;
  requestRef?: string | null;
  status: FulfillmentStatus;
  progressPct?: number | null;
  pickingNotes?: string | null;
  partialPick?: boolean;
  warehouseId: string;
  /** Optimistic-locking counter; a stale write is rejected with a conflict. */
  version?: number;
  createdAt?: string;
  updatedAt?: string;
  items?: FulfillmentItem[];
  packing?: unknown;
  shipment?: unknown;
}
