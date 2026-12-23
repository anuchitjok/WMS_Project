import { api } from './api';
import type { StockItem } from '../types/entities';

/**
 * DOA and RTV.
 *
 * Declaring stock dead on arrival and raising a return to vendor are both live
 * write paths — they are part of how stock legitimately changes state, unlike
 * the retired direct-edit endpoints.
 */
export interface RtvCase {
  id: string;
  refNumber: string;
  stockItemId?: string | null;
  reason?: string | null;
  description?: string | null;
  status: string;
  vendorId?: string | null;
  shipmentRef?: string | null;
  resolution?: string | null;
  createdAt?: string;
  stockItem?: StockItem | null;
  vendor?: { id: string; code?: string | null; name?: string | null } | null;
  rtvOfficer?: { fullName?: string | null } | null;
  /** Backend-computed SLA figures — shown, not recalculated on the device. */
  ageDays?: number | null;
  slaDays?: number | null;
  overdue?: boolean;
}

export const doaService = {
  /** Stock already flagged DOA. */
  async list() {
    const { data } = await api.get('/doa');
    return data as StockItem[];
  },

  /** Flag one stock row as dead on arrival. */
  async declare(stockItemId: string, body: { reason?: string; reasonCode?: string }) {
    const { data } = await api.patch(`/doa/${stockItemId}/declare`, body);
    return data as StockItem;
  },

  /**
   * Raise a return-to-vendor case from a DOA row. The controller reads only
   * `vendorId`; anything else in the body is ignored.
   */
  async raiseRtv(stockItemId: string, vendorId?: string) {
    const { data } = await api.post(`/doa/${stockItemId}/rtv`, { vendorId });
    return data as RtvCase;
  },
};

export const rtvService = {
  async list() {
    const { data } = await api.get('/rtv');
    return data as RtvCase[];
  },

  async byId(id: string) {
    const { data } = await api.get(`/rtv/${id}`);
    return data as RtvCase;
  },

  async setStatus(id: string, body: Record<string, unknown>) {
    const { data } = await api.patch(`/rtv/${id}/status`, body);
    return data as RtvCase;
  },
};

/** Reason codes and vendors the DOA / RTV forms must pick from. */
export interface ReasonCode {
  id?: string;
  code: string;
  description: string;
  category?: string;
  isActive?: boolean;
}

export interface Vendor {
  id: string;
  code: string;
  name: string;
  email?: string | null;
  isActive?: boolean;
}

export const doaMasterData = {
  /**
   * Active DOA reason codes.
   *
   * This matters: MasterDataService.resolveReason REFUSES free text once any
   * active code exists in the category, so the form has to offer the codes.
   * An empty list means free text is accepted, which is the case on a fresh
   * install.
   */
  async reasonCodes() {
    const { data } = await api.get('/master-data/reason-codes', { params: { category: 'DOA' } });
    const rows = (Array.isArray(data) ? data : (data?.data ?? [])) as ReasonCode[];
    return rows.filter((r) => r.isActive !== false);
  },

  async vendors() {
    const { data } = await api.get('/warehouse/vendors');
    return ((data ?? []) as Vendor[]).filter((v) => v.isActive !== false);
  },
};
