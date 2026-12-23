import { api } from './api';

/**
 * Warehouses for the scope picker.
 *
 * There is no plain GET /warehouses — the list a device needs comes from
 * warehouse-master/space-summary, which is already warehouse-scoped to the
 * signed-in user, so a worker only ever sees their own sites.
 */
export interface WarehouseSummary {
  warehouseId: string;
  code: string;
  name: string;
  isActive: boolean;
  racks?: number;
  slots?: number;
  stockQty?: number;
  capacityUsedPct?: number | null;
}

export const warehouseService = {
  async list() {
    const { data } = await api.get('/warehouse-master/space-summary');
    const rows = Array.isArray(data) ? data : (data?.warehouses ?? data?.data ?? []);
    return (rows as WarehouseSummary[]).filter((w) => w.isActive !== false);
  },
};
