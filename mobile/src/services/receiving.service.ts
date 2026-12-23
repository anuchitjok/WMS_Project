import { api } from './api';
import type { Receiving } from '../types/entities';

export type { Receiving };

/** Inspection outcomes, from backend InspectReceivingDto.INSPECTION_OUTCOMES. */
export const INSPECTION_OUTCOMES = [
  'good',
  'doa',
  'damaged',
  'short_qty',
  'wrong_item',
  'missing_accessories',
] as const;
export type InspectionOutcome = (typeof INSPECTION_OUTCOMES)[number];

/** One line of an inspection, matching InspectItemDto exactly. */
export interface InspectItem {
  itemId: string;
  inspectedQty: number;
  inspectionOutcome: InspectionOutcome;
  inspectorNotes?: string;
  serialNumber?: string;
  batchNumber?: string;
}

export const receivingService = {
  /** GET /receiving answers a plain array — there is no paged envelope here. */
  async list(status?: string) {
    const { data } = await api.get('/receiving', { params: { status } });
    return data as Receiving[];
  },

  async byId(id: string) {
    const { data } = await api.get(`/receiving/${id}`);
    return data as Receiving;
  },

  /**
   * Record inspection results. The DTO requires at least one line and the
   * backend whitelists its fields, so nothing beyond InspectItem may be sent.
   */
  async inspect(id: string, items: InspectItem[]) {
    const { data } = await api.patch(`/receiving/${id}/inspect`, { items });
    return data as Receiving;
  },

  /** Verify a receipt — this is what turns inspected goods into stock. */
  async verify(id: string) {
    const { data } = await api.patch(`/receiving/${id}/verify`, {});
    return data as Receiving;
  },
};
