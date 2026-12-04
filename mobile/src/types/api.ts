/**
 * Enums copied from backend/prisma/schema.prisma. The backend's global
 * ValidationPipe whitelists its DTOs and rejects unknown fields, so request
 * shapes here stay exactly what the controllers accept.
 */

export const STOCK_STATUSES = [
  'PENDING_RECEIVING',
  'PENDING_INSPECTION',
  'AVAILABLE',
  'RESERVED',
  'PICKING',
  'PICKED',
  'PACKED',
  'READY_FOR_PICKUP',
  'SHIPPED',
  'ISSUED_TO_RMA',
  'CONSUMED',
  'RETURNED_UNUSED',
  'QUARANTINE',
  'DAMAGED',
  'DOA',
  'RTV_PENDING',
  'RTV_SHIPPED',
  'CLOSED',
  'CANCELLED',
] as const;
export type StockStatus = (typeof STOCK_STATUSES)[number];

export const FULFILLMENT_STATUSES = [
  'ALLOCATED',
  'PICKING',
  'PICKED',
  'PACKING',
  'PACKED',
  'READY_TO_SHIP',
  'SHIPPED',
  'DELIVERED',
  'CLOSED',
  'SHORT_PICK',
  'DAMAGED',
  'HOLD',
  'CANCELLED',
  'RETURNED',
] as const;
export type FulfillmentStatus = (typeof FULFILLMENT_STATUSES)[number];

/** Exception states a picker can set from the device. */
export const PICK_EXCEPTIONS = ['SHORT_PICK', 'DAMAGED', 'HOLD'] as const;
export type PickException = (typeof PICK_EXCEPTIONS)[number];

/** Body of putaway confirm / transfer complete / inventory relocate (LocationDto). */
export interface LocationBody {
  warehouseId?: string | null;
  rackId?: string | null;
  slotId?: string | null;
}

/** Query of GET /api/inventory (StockFilterDto). */
export interface StockFilter {
  search?: string;
  status?: StockStatus;
  warehouseId?: string;
  productId?: string;
  category?: string;
  page?: number;
  limit?: number;
}

/**
 * Paged envelope used by the list endpoints. The exact field names are
 * confirmed against the running API in the integration tests rather than
 * assumed here, so both spellings the backend uses are accepted.
 */
export interface Paged<T> {
  data?: T[];
  items?: T[];
  total?: number;
  page?: number;
  limit?: number;
}

/** Narrow a paged response to its rows whichever envelope came back. */
export function rowsOf<T>(res: Paged<T> | T[] | null | undefined): T[] {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  return res.data ?? res.items ?? [];
}
