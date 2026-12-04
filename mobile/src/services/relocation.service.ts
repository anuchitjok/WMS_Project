import { api } from './api';
import type { Paged } from '../types/api';

/**
 * Relocations — the live replacement for Stock Transfer.
 *
 * POST /transfer and PATCH /transfer/:id/complete carry @Retired('Stock
 * Transfer') and answer 410 Gone, so moving stock between locations goes
 * through a relocation request: raise it, an approver accepts it, then the
 * mover confirms it. Mirrors backend/src/relocation.
 *
 * Every shape below was read off the running API, not inferred from the
 * Prisma models — `movable` and `destinations` both answer purpose-built
 * envelopes rather than bare StockItem rows.
 */
export interface Relocation {
  id: string;
  refNumber?: string | null;
  status: string;
  warehouseId?: string | null;
  reason?: string | null;
  requestedById?: string | null;
  createdAt?: string;
  lines?: unknown[];
}

/** One stock row a relocation may move. */
export interface MovableRow {
  id: string;
  quantity: number;
  status: string;
  serialNumber?: string | null;
  batchNumber?: string | null;
  slotId?: string | null;
  slot?: { id: string; code?: string | null; rack?: { id: string; code?: string | null } | null } | null;
  product?: { id: string; code?: string | null; name?: string | null; unit?: string | null } | null;
  /**
   * The refNumber of the open relocation this row is already on, or null.
   * A string, not an object — the service maps the request's refNumber in.
   * A row with one is refused with 409, so it is never offered twice.
   */
  openRelocation?: string | null;
  /** Non-null when a cycle count has the row locked. */
  countRef?: string | null;
}

/** A product that has movable stock in the warehouse, for the picker. */
export interface MovableProduct {
  id: string;
  code: string;
  name: string;
  unit?: string | null;
  quantity: number;
  rows: number;
  slots: number;
}

/**
 * A candidate destination slot. The two ceilings are kept apart on purpose by
 * the backend: PLACES (`capacity`, counts rows) only warns, PIECES
 * (`maxQuantity`) refuses. `maxMovable` is the figure to cap input at.
 */
export interface DestinationSlot {
  slotId: string;
  code?: string | null;
  rackCode?: string | null;
  status?: string | null;
  capacity?: number | null;
  placesUsed?: number | null;
  placesFree?: number | null;
  atPlaceLimit?: boolean;
  maxQuantity?: number | null;
  piecesOnHand?: number | null;
  piecesFree?: number | null;
  unavailable?: string | null;
  /** Most pieces of this row the slot can take. Null means no piece ceiling. */
  maxMovable?: number | null;
}

export interface DestinationsResult {
  row: {
    id: string;
    quantity: number;
    status: string;
    serialNumber?: string | null;
    product?: { id: string; code?: string | null; name?: string | null; unit?: string | null } | null;
    slot?: { id: string; code?: string | null } | null;
  };
  slots: DestinationSlot[];
  /** How many slots the backend left out, and why. */
  hidden?: Record<string, number> | null;
}

export interface RelocationLine {
  stockItemId: string;
  toSlotId: string;
  quantity: number;
}

export const relocationService = {
  async list(params: Record<string, string | number | undefined> = {}) {
    const { data } = await api.get('/relocations', { params });
    return data as Paged<Relocation>;
  },

  async byId(id: string) {
    const { data } = await api.get(`/relocations/${id}`);
    return data as Relocation;
  },

  /** Products with movable stock in one warehouse; `q` searches code and name. */
  async products(warehouseId: string, q?: string) {
    const { data } = await api.get('/relocations/products', { params: { warehouseId, q } });
    return data as MovableProduct[];
  },

  /**
   * Stock rows a relocation may move. The backend requires warehouseId AND one
   * of slotId or productId — everything in one slot, or everywhere one product
   * is. Omitting both answers 400.
   */
  async movable(args: { warehouseId: string; slotId?: string; productId?: string }) {
    if (!args.slotId && !args.productId) {
      throw new Error('movable needs a slotId or a productId as well as the warehouse');
    }
    const { data } = await api.get('/relocations/movable', { params: args });
    return data as MovableRow[];
  },

  /** Slots that can take this stock row, with the room left in each. */
  async destinations(args: { warehouseId: string; stockItemId: string }) {
    const { data } = await api.get('/relocations/destinations', { params: args });
    return data as DestinationsResult;
  },

  /** Raise the request. Stock does not move until it is approved and completed. */
  async create(body: { warehouseId: string; reason?: string; lines: RelocationLine[] }) {
    const { data } = await api.post('/relocations', body);
    return data as Relocation;
  },

  async approve(id: string) {
    const { data } = await api.post(`/relocations/${id}/approve`, {});
    return data as Relocation;
  },

  async reject(id: string, reason?: string) {
    const { data } = await api.post(`/relocations/${id}/reject`, { reason });
    return data as Relocation;
  },

  async cancel(id: string, reason?: string) {
    const { data } = await api.post(`/relocations/${id}/cancel`, { reason });
    return data as Relocation;
  },

  /** Confirm the stock actually moved. This is where inventory changes. */
  async complete(id: string) {
    const { data } = await api.post(`/relocations/${id}/complete`, {});
    return data as Relocation;
  },
};
