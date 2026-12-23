import { api } from './api';

/** GET /api/dashboard/* — read-only; every route takes an optional warehouseId. */
export const dashboardService = {
  async stats(warehouseId?: string) {
    const { data } = await api.get('/dashboard/stats', { params: { warehouseId } });
    return data as {
      totals: {
        totalStock: number;
        availableStock: number;
        pendingRequests: number;
        totalProducts: number;
      };
      stockByStatus: { status: string; _count: { _all: number } }[];
      requestsByStatus: { status: string; _count: { _all: number } }[];
      recentAuditLogs: unknown[];
      lowStockAlerts: unknown[];
    };
  },

  async kpis(warehouseId?: string) {
    const { data } = await api.get('/dashboard/kpis', { params: { warehouseId } });
    return data as Record<string, unknown>;
  },

  async workQueue(warehouseId?: string) {
    const { data } = await api.get('/dashboard/work-queue', { params: { warehouseId } });
    return data as Record<string, unknown>;
  },

  async inventoryHealth(warehouseId?: string) {
    const { data } = await api.get('/dashboard/inventory-health', { params: { warehouseId } });
    return data as Record<string, unknown>;
  },

  async activity(limit = 20) {
    const { data } = await api.get('/dashboard/activity', { params: { limit: String(limit) } });
    return data as unknown[];
  },
};
