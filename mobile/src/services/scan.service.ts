import { api } from './api';

/**
 * POST /api/scan and friends. These are NOT retired: the scan service writes
 * real scan events, ships shipments, records cycle-count lines and flags RTV.
 */
export const scanService = {
  /** Resolve a raw barcode to whatever entity it names. */
  async resolve(raw: string) {
    const { data } = await api.get(`/barcode/resolve/${encodeURIComponent(raw)}`);
    return data as { kind?: string; id?: string; [k: string]: unknown };
  },

  /** Check a raw value without committing anything. */
  async validate(rawValue: string) {
    const { data } = await api.post('/scan/validate', { rawValue });
    return data as { valid?: boolean; [k: string]: unknown };
  },

  /** Commit one scan in a workflow context. */
  async scan(body: Record<string, unknown>) {
    const { data } = await api.post('/scan', body);
    return data as Record<string, unknown>;
  },

  /** Commit many scans at once — the offline queue drains through this. */
  async batch(scans: Record<string, unknown>[]) {
    const { data } = await api.post('/scan/batch', { scans });
    return data as Record<string, unknown>;
  },

  async history(params: { limit?: number; context?: string } = {}) {
    const { data } = await api.get('/scan/history', { params });
    return data as unknown[];
  },
};
