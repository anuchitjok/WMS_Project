import { api } from './api';
import type { PickException } from '../types/api';
import type { FulfillmentTask } from '../types/entities';

export type { FulfillmentTask };

export const fulfillmentService = {
  /** GET /fulfillment answers a plain array. */
  async list(params: Record<string, string | number | undefined> = {}) {
    const { data } = await api.get('/fulfillment', { params });
    return data as FulfillmentTask[];
  },

  async board(warehouseId?: string) {
    const { data } = await api.get('/fulfillment/board', { params: { warehouseId } });
    return data as Record<string, unknown>;
  },

  async byId(id: string) {
    const { data } = await api.get(`/fulfillment/${id}`);
    return data as FulfillmentTask;
  },

  /** Tasks waiting to be handed over. */
  async handoverQueue() {
    const { data } = await api.get('/fulfillment/handover-queue');
    return data as FulfillmentTask[];
  },

  /** Where stock gets reserved in the running server — shown, not assumed. */
  async reservationMode() {
    const { data } = await api.get('/fulfillment/reservation-mode');
    return data as { mode: 'ALLOCATION' | 'APPROVAL'; summary: string };
  },

  /**
   * Confirm one picked line. The backend prevents a double pick and writes the
   * inventory transaction, so a retry that already succeeded is rejected there
   * rather than picking twice.
   */
  async confirmPick(taskId: string, itemId: string, body: { qty: number; barcode?: string }) {
    const { data } = await api.patch(`/fulfillment/${taskId}/items/${itemId}/pick`, body);
    return data as Record<string, unknown>;
  },

  /** Move the task one step along the pipeline. */
  async advance(id: string, body: { notes?: string; barcode?: string; deviceId?: string } = {}) {
    const { data } = await api.patch(`/fulfillment/${id}/advance`, body);
    return data as FulfillmentTask;
  },

  /** Flag a problem: SHORT_PICK, DAMAGED or HOLD. */
  async setException(id: string, status: PickException, reason?: string) {
    const { data } = await api.patch(`/fulfillment/${id}/exception`, { status, reason });
    return data as FulfillmentTask;
  },

  // ── Packing ───────────────────────────────────────────────────────────────
  async startPacking(id: string) {
    const { data } = await api.post(`/fulfillment/${id}/packing/start`, {});
    return data as FulfillmentTask;
  },

  async updatePacking(id: string, body: Record<string, unknown>) {
    const { data } = await api.patch(`/fulfillment/${id}/packing`, body);
    return data as FulfillmentTask;
  },

  async completePacking(id: string, body: Record<string, unknown> = {}) {
    const { data } = await api.post(`/fulfillment/${id}/packing/complete`, body);
    return data as FulfillmentTask;
  },
};
