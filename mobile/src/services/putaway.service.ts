import { api } from './api';
import type { LocationBody } from '../types/api';
import type { StockItem } from '../types/entities';

export interface SlotSuggestion {
  slotId: string;
  slotCode: string;
  rackId: string;
  rackCode: string;
  zone?: string | null;
  warehouseId: string;
  warehouseCode?: string | null;
  status?: string | null;
  capacity?: number | null;
  used?: number | null;
  score?: number;
  holdsSameProduct?: boolean;
  reason?: string | null;
}

/**
 * The suggestions envelope. `suggestions` being empty is a normal answer, not a
 * failure — `slotsConsidered` and `skipped` say why (every slot full, blocked,
 * or too small for the box), and `hasProductSize` false means the product has
 * no dimensions so volume could not be checked. A screen must show that reason
 * instead of an empty list, and let the worker scan a slot by hand.
 */
export interface SuggestionsResult {
  item: {
    id: string;
    quantity: number;
    productCode?: string | null;
    productName?: string | null;
    box?: { lengthCm: number | null; widthCm: number | null; heightCm: number | null };
  };
  warehouseId: string;
  slotsConsidered: number;
  hasProductSize: boolean;
  need?: Record<string, number | null>;
  suggestions: SlotSuggestion[];
  skipped: { full: number; blocked: number; tooSmall: number };
}

export const putawayService = {
  /** Stock waiting to be put away. */
  async pending() {
    const { data } = await api.get('/putaway/pending');
    return data as StockItem[];
  },

  /** Slots that suit this quantity (read only). */
  async suggestions(stockItemId: string, opts: { warehouseId?: string; limit?: number } = {}) {
    const { data } = await api.get(`/putaway/${stockItemId}/suggestions`, {
      params: {
        warehouseId: opts.warehouseId,
        limit: opts.limit === undefined ? undefined : String(opts.limit),
      },
    });
    return data as SuggestionsResult;
  },

  async fitCheck(body: { slotId: string; length: number; width: number; height: number }) {
    const { data } = await api.post('/putaway/fit-check', body);
    return data as { fits?: boolean; [k: string]: unknown };
  },

  /** Commit the put-away. Body is LocationDto — only these three fields. */
  async confirm(stockItemId: string, location: LocationBody) {
    const { data } = await api.patch(`/putaway/${stockItemId}/confirm`, location);
    return data as Record<string, unknown>;
  },
};
