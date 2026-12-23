import { api } from './api';

/**
 * Cycle count — READ ONLY from the device.
 *
 * POST /cycle-count and every write under it (count a line, submit, approve,
 * recount) carry @Retired('Cycle Count') and answer 410 Gone. The reads stay
 * open so past counts remain visible, so this service offers those and
 * nothing else. A count cannot be recorded from the app, and the screen says
 * so rather than offering a button that always fails.
 */
export interface CycleCount {
  id: string;
  refNumber?: string | null;
  status?: string | null;
  warehouseId?: string | null;
  createdAt?: string;
  lines?: unknown[];
}

export const cycleCountService = {
  async list() {
    const { data } = await api.get('/cycle-count');
    return data as CycleCount[];
  },

  async byId(id: string) {
    const { data } = await api.get(`/cycle-count/${id}`);
    return data as CycleCount;
  },

  /** The configured count cadence per warehouse. */
  async schedule() {
    const { data } = await api.get('/cycle-count/schedule');
    return data as { frequency?: string | null; periodDays?: number | null; warehouses?: unknown[] };
  },
};
