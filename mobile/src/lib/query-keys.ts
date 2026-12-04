/**
 * One place for react-query keys, so an invalidation after a write cannot miss
 * a list that shows the same data under a different key.
 */
export const qk = {
  dashboard: {
    stats: (warehouseId?: string) => ['dashboard', 'stats', warehouseId ?? null] as const,
    kpis: (warehouseId?: string) => ['dashboard', 'kpis', warehouseId ?? null] as const,
    workQueue: (warehouseId?: string) => ['dashboard', 'work-queue', warehouseId ?? null] as const,
    activity: (limit?: number) => ['dashboard', 'activity', limit ?? null] as const,
  },
  inventory: {
    list: (filter?: Record<string, unknown>) => ['inventory', 'list', filter ?? null] as const,
    kpi: (warehouseId?: string) => ['inventory', 'kpi', warehouseId ?? null] as const,
    one: (id: string) => ['inventory', 'one', id] as const,
    byBarcode: (barcode: string) => ['inventory', 'barcode', barcode] as const,
  },
  receiving: {
    list: (status?: string) => ['receiving', 'list', status ?? null] as const,
    one: (id: string) => ['receiving', 'one', id] as const,
  },
  putaway: {
    pending: () => ['putaway', 'pending'] as const,
    suggestions: (stockItemId: string, warehouseId?: string) =>
      ['putaway', 'suggestions', stockItemId, warehouseId ?? null] as const,
  },
  fulfillment: {
    list: (filter?: Record<string, unknown>) => ['fulfillment', 'list', filter ?? null] as const,
    board: (warehouseId?: string) => ['fulfillment', 'board', warehouseId ?? null] as const,
    one: (id: string) => ['fulfillment', 'one', id] as const,
    handoverQueue: () => ['fulfillment', 'handover-queue'] as const,
  },
  scan: {
    history: (filter?: Record<string, unknown>) => ['scan', 'history', filter ?? null] as const,
  },
  notifications: {
    list: (filter?: Record<string, unknown>) => ['notifications', 'list', filter ?? null] as const,
    unreadCount: () => ['notifications', 'unread-count'] as const,
  },
  approval: {
    pending: () => ['approval', 'pending'] as const,
  },
  cycleCount: {
    list: (status?: string) => ['cycle-count', 'list', status ?? null] as const,
    one: (id: string) => ['cycle-count', 'one', id] as const,
  },
} as const;

/**
 * Anything that moves stock can change inventory counts, the dashboard and the
 * work queue, so a write invalidates these roots rather than one list.
 */
export const STOCK_ROOTS = ['inventory', 'dashboard', 'putaway', 'fulfillment', 'receiving', 'cycle-count'] as const;
