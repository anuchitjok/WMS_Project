import { api } from './api';
import type { Paged, StockFilter, StockStatus } from '../types/api';
import type { StockItem } from '../types/entities';

export type { StockItem };

export const inventoryService = {
  async list(filter: StockFilter = {}) {
    const { data } = await api.get('/inventory', { params: filter });
    return data as Paged<StockItem> | StockItem[];
  },

  async kpi(warehouseId?: string) {
    const { data } = await api.get('/inventory/kpi', { params: { warehouseId } });
    return data as Record<string, unknown>;
  },

  async summary() {
    const { data } = await api.get('/inventory/summary');
    return data as Record<string, unknown>;
  },

  async byId(id: string) {
    const { data } = await api.get(`/inventory/${id}`);
    return data as StockItem;
  },

  async detailFull(id: string) {
    const { data } = await api.get(`/inventory/${id}/detail-full`);
    return data as StockItem & Record<string, unknown>;
  },

  /**
   * The scan path. A barcode that belongs to another warehouse answers 403, not
   * 404 — the caller must show that difference rather than "not found".
   */
  async byBarcode(barcode: string) {
    const { data } = await api.get(`/inventory/barcode/${encodeURIComponent(barcode)}`);
    return data as StockItem;
  },

  /**
   * Inventory is READ-ONLY from the device, by backend design.
   *
   * POST /inventory, PATCH /inventory/:id/status and PATCH /inventory/:id/location
   * all carry @Retired('Direct stock editing (Inventory)') and answer 410 Gone
   * unless ENABLE_STEP5_LEGACY is set (see backend/src/common/retired.ts). Stock
   * now changes only through receiving, putaway, requests, fulfillment, returns,
   * RTV and scrap. Moving a stock item is a relocation request — see
   * relocation.service.ts — not a direct location edit.
   *
   * No write methods are exposed here on purpose: a screen that called them
   * would fail at runtime with 410 for every user.
   */
};
