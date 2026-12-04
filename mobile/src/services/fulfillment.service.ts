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

  /**
   * Tasks waiting to be handed over — READY_TO_SHIP and SHIPPED only
   * (HandoverService.getHandoverQueue). The rows carry the requester and the
   * delivery method, which the task itself has no FK to.
   */
  async handoverQueue(warehouseId?: string) {
    const { data } = await api.get('/fulfillment/handover-queue', { params: { warehouseId } });
    return data as HandoverTask[];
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
  /** Idempotent: an existing session is returned rather than refused. */
  async startPacking(id: string) {
    const { data } = await api.post(`/fulfillment/${id}/packing/start`, {});
    return data as FulfillmentTask;
  },

  /** Carton count, weight and notes — packing is carton-level, not per line. */
  async updatePacking(id: string, body: { cartonCount?: number; totalWeight?: number; notes?: string }) {
    const { data } = await api.patch(`/fulfillment/${id}/packing`, body);
    return data as FulfillmentTask;
  },

  /**
   * Finish packing → PACKED. The server refuses it while any line still holds
   * stock that was never picked, and it takes no body.
   */
  async completePacking(id: string) {
    const { data } = await api.post(`/fulfillment/${id}/packing/complete`, {});
    return data as Record<string, unknown>;
  },

  // ── Handover ──────────────────────────────────────────────────────────────

  /**
   * Hand the goods to the requester. This CLOSES the task and, from
   * READY_TO_SHIP, creates and dispatches the shipment — which is the goods
   * issue, so stock leaves. Only READY_TO_SHIP, SHIPPED and DELIVERED tasks
   * are accepted.
   */
  async issueToRma(id: string, receiver: string, rmaId?: string) {
    const { data } = await api.post(`/fulfillment/${id}/handover/rma`, {
      receiver,
      ...(rmaId ? { rmaId } : {}),
    });
    return data as Record<string, unknown>;
  },
};

/** A handover-queue row: a task plus the lookups the queue adds. */
export interface HandoverTask extends FulfillmentTask {
  shipment?: {
    id: string;
    refNumber?: string | null;
    carrier?: string | null;
    trackingNumber?: string | null;
    receiverName?: string | null;
    shippedAt?: string | null;
    deliveredAt?: string | null;
  } | null;
  requester?: { id: string; fullName?: string | null } | null;
  deliveryMethod?: string | null;
}
