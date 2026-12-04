import { api } from './api';
import type { Paged } from '../types/api';
import type { StockItem } from '../types/entities';

/**
 * Relocations — the live replacement for Stock Transfer.
 *
 * POST /transfer and PATCH /transfer/:id/complete carry @Retired('Stock
 * Transfer') and answer 410 Gone, so moving stock between locations goes
 * through a relocation request: raise it, an approver accepts it, then the
 * mover confirms it. Mirrors backend/src/relocation.
 */
export interface Relocation {
  id: string;
  status: string;
  stockItemId?: string | null;
  fromSlotId?: string | null;
  toSlotId?: string | null;
  requestedById?: string | null;
  reason?: string | null;
  createdAt?: string;
}

export const relocationService = {
  async list(params: Record<string, string | undefined> = {}) {
    const { data } = await api.get('/relocations', { params });
    return data as Paged<Relocation> | Relocation[];
  },

  async byId(id: string) {
    const { data } = await api.get(`/relocations/${id}`);
    return data as Relocation;
  },

  /**
   * Stock a relocation may move. The backend requires warehouseId AND one of
   * slotId or productId — everything in one slot, or everywhere one product
   * is. Omitting both answers 400.
   */
  async movable(args: { warehouseId: string; slotId?: string; productId?: string }) {
    if (!args.slotId && !args.productId) {
      throw new Error('movable needs a slotId or a productId as well as the warehouse');
    }
    const { data } = await api.get('/relocations/movable', { params: args });
    return data as StockItem[];
  },

  /**
   * Slots that can take this stock row, with the room left in each. Full,
   * blocked and retired slots are left out by the backend.
   */
  async destinations(args: { warehouseId: string; stockItemId: string }) {
    const { data } = await api.get('/relocations/destinations', { params: args });
    return data as {
      slotId: string;
      slotCode?: string | null;
      rackCode?: string | null;
      roomLeft?: number | null;
      maxMovable?: number | null;
    }[];
  },

  async create(body: Record<string, unknown>) {
    const { data } = await api.post('/relocations', body);
    return data as Relocation;
  },

  async approve(id: string, body: Record<string, unknown> = {}) {
    const { data } = await api.post(`/relocations/${id}/approve`, body);
    return data as Relocation;
  },

  /** Confirm the stock actually moved. */
  async complete(id: string, body: Record<string, unknown> = {}) {
    const { data } = await api.post(`/relocations/${id}/complete`, body);
    return data as Relocation;
  },

  async cancel(id: string, body: Record<string, unknown> = {}) {
    const { data } = await api.post(`/relocations/${id}/cancel`, body);
    return data as Relocation;
  },
};
