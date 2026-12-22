import type { DashboardStats, PaginatedResponse, StockItem, WithdrawalRequest, User, AuditLog } from '@/types';
import { getT } from '@/i18n';

const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('wms_token');
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── Error localization ────────────────────────────────────────────────────────
// Messages the web app creates are shown in the user's language. Messages from the
// API are translated when they match a known message (errors.api) or are empty
// (then a message for the HTTP status is used); any other API message is shown as
// sent. The original text stays on `rawMessage`, and `status`/`body` are unchanged,
// so code that branches on them keeps working.
type ApiError = Error & { status?: number; body?: unknown; rawMessage?: string };

function localizeServerMessage(raw: string | undefined, status?: number): string {
  const { m, t } = getT();
  const api = m.errors.api as Record<string, string>;
  const http = m.errors.http as Record<string, string>;
  const text = (raw ?? '').trim();
  if (text && api[text]) return api[text];
  if (!text || /^(Request|Upload|Print|Import) failed/.test(text)) {
    if (status && http[status]) return http[status];
    return status ? t(m.errors.requestFailedStatus, { status }) : m.errors.requestFailed;
  }
  return text;
}

function apiError(raw: string | undefined, status?: number, body?: unknown): ApiError {
  return Object.assign(new Error(localizeServerMessage(raw, status)), { status, body, rawMessage: raw });
}

/** Readable, localized message for any caught error (for toasts). */
export function localizeError(err: unknown): string {
  const { m } = getT();
  if (err instanceof Error) return err.message || m.errors.unexpected;
  if (typeof err === 'string' && err) return localizeServerMessage(err);
  return m.errors.unexpected;
}

function serverMessage(err: any): string | undefined {
  return Array.isArray(err?.message) ? err.message.join(', ') : err?.message;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const method = (init.method ?? 'GET').toUpperCase();
  // Only retry idempotent reads — never retry POST/PATCH/DELETE (avoids double-writes)
  const maxAttempts = method === 'GET' ? 3 : 1;

  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${BASE}/api${path}`, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...init.headers,
        },
      });
    } catch (networkErr) {
      lastErr = networkErr;
      if (attempt < maxAttempts) { await sleep(300 * attempt); continue; }
      throw Object.assign(new Error(getT().m.errors.network), { rawMessage: 'Network error' });
    }

    // A 401 from the login call means bad credentials, not an expired session:
    // let it fall through so the server's message ("Invalid credentials",
    // "Account is inactive", …) reaches the login form.
    if (res.status === 401 && path !== '/auth/login') {
      localStorage.removeItem('wms_token');
      localStorage.removeItem('wms_user');
      if (typeof window !== 'undefined') {
        try { if (window.location.pathname !== '/login') sessionStorage.setItem('wms_return_to', window.location.pathname + window.location.search); } catch { /* storage blocked */ }
        window.location.href = '/login';
      }
      throw apiError('Unauthorized', 401);
    }

    // Retry transient server errors (5xx) and rate-limit (429) for GETs
    if ((res.status >= 500 || res.status === 429) && attempt < maxAttempts) {
      await sleep(300 * attempt);
      continue;
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: '' }));
      // Keep the structured body (e.g. cycle-count `conflicts`) for callers that need it.
      throw apiError(serverMessage(err), res.status, err);
    }

    return res.json();
  }

  throw lastErr instanceof Error ? lastErr : apiError(undefined);
}

// Server status (GET /health: liveness + database check, not rate limited)
export interface HealthStatus { status: 'ok' | 'degraded'; database: 'up' | 'down'; uptime: number; timestamp: string }
export const healthApi = {
  get: () => request<HealthStatus>('/health'),
};

// Auth
export const authApi = {
  login: (username: string, password: string) =>
    request<{ accessToken: string; refreshToken: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  me: () => request<User>('/auth/me'),
  register: (data: { username: string; fullName: string; email?: string; password: string; role?: string; department?: string }) =>
    request<User>('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  changePassword: (oldPassword: string, newPassword: string) =>
    request<{ changed: boolean }>('/auth/change-password', { method: 'POST', body: JSON.stringify({ oldPassword, newPassword }) }),
};

// Inventory
export const inventoryApi = {
  list: (params?: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v != null && q.set(k, String(v)));
    return request<PaginatedResponse<StockItem>>(`/inventory?${q}`);
  },
  get: (id: string) => request<StockItem>(`/inventory/${id}`),
  barcode: (code: string) => request<StockItem>(`/inventory/barcode/${encodeURIComponent(code)}`),
  create: (data: Partial<StockItem>) =>
    request<StockItem>('/inventory', { method: 'POST', body: JSON.stringify(data) }),
  updateStatus: (id: string, status: string) =>
    request<StockItem>(`/inventory/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  updateLocation: (id: string, loc: { warehouseId?: string; rackId?: string; slotId?: string }) =>
    request<StockItem>(`/inventory/${id}/location`, { method: 'PATCH', body: JSON.stringify(loc) }),
  releaseReservation: (id: string) =>
    request<StockItem>(`/inventory/${id}/release-reservation`, { method: 'PATCH' }),
  summary: () => request<unknown>('/inventory/summary'),
  kpi: (warehouseId?: string) => request<any>(`/inventory/kpi${warehouseId ? `?warehouseId=${warehouseId}` : ''}`),
  enterpriseList: (filter: Record<string, any> = {}) => {
    const q = new URLSearchParams();
    Object.entries(filter).forEach(([k, v]) => { if (v !== undefined && v !== '' && v !== false) q.set(k, String(v)); });
    return request<any>(`/inventory/enterprise-list${q.toString() ? `?${q}` : ''}`);
  },
  detailFull: (id: string) => request<any>(`/inventory/${id}/detail-full`),
};

// Dashboard
export interface DashboardKpis {
  todayReceiving: number;
  pendingPutaway: number;
  pendingApproval: number;
  activeFulfillment: number;
  shipmentToday: number;
  openReturns: number;
  lowStockAlerts: number;
  inventoryAccuracy: number | null; // null = not available (no cycle-count source)
}
export interface InventoryHealth {
  available: number;
  reserved: number;
  picked: number;
  qcHold: number;
  rtvPending: number;
}
export interface ActivityEvent {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  detail: string | null;
  createdAt: string;
  user?: { fullName: string } | null;
  /** Document number resolved by the backend (GR/request/task/shipment/RTV, or SKU · serial). */
  ref?: string | null;
}

// Operations Control Tower (/dashboard/overview)
export type DashboardRange = '7d' | '30d' | '90d' | '12m';
export type DashboardGranularity = 'day' | 'week' | 'month';
export type FlowKey = 'receiving' | 'putaway' | 'fulfillment' | 'shipment';
export type FlowCounts = Record<FlowKey, number>;
export interface WarehouseStock { available: number; reserved: number; picked: number; qcHold: number; rtvPending: number; total: number }
export interface DashboardOverview {
  generatedAt: string;
  timeZone: string;
  period: { range: DashboardRange; granularity: DashboardGranularity; start: string; previousStart: string };
  kpis: DashboardKpis & { rtvOverdue: number | null };
  inventory: InventoryHealth;
  flows: { current: FlowCounts; previous: FlowCounts };
  trend: ({ bucket: string } & FlowCounts)[];
  control: {
    overdueApprovals: number;
    overduePicking: number;
    overdueRtv: number | null;
    fulfillmentExceptions: number;
    doaAwaitingRtv: number;
  };
  warehouses: { id: string; code: string; name: string }[];
  byWarehouse: { id: string | null; code: string | null; name: string | null; stock: WarehouseStock; volume: FlowCounts }[];
  lowStock: {
    count: number;
    top: {
      id: string; code: string; name: string; available: number; minStock: number;
      thresholdSource: 'product' | 'system'; shortage: number; severity: 'critical' | 'warning';
      warehouses: { id: string | null; code: string | null; available: number }[];
    }[];
  };
}

export const dashboardApi = {
  overview: (p: { warehouseId?: string; range: DashboardRange; granularity: DashboardGranularity; tz?: string }) => {
    const q = new URLSearchParams({ range: p.range, granularity: p.granularity });
    if (p.warehouseId) q.set('warehouseId', p.warehouseId);
    if (p.tz) q.set('tz', p.tz);
    return request<DashboardOverview>(`/dashboard/overview?${q}`);
  },
  stats: () => request<DashboardStats>('/dashboard/stats'),
  // Dashboard V2 (now the live dashboard)
  kpis: (warehouseId?: string) =>
    request<DashboardKpis>(`/dashboard/kpis${warehouseId ? `?warehouseId=${warehouseId}` : ''}`),
  inventoryHealth: (warehouseId?: string) =>
    request<InventoryHealth>(`/dashboard/inventory-health${warehouseId ? `?warehouseId=${warehouseId}` : ''}`),
  activity: (limit = 15) => request<ActivityEvent[]>(`/dashboard/activity?limit=${limit}`),
  workQueue: (warehouseId?: string) =>
    request<{ items: WorkItem[]; counts: Record<string, number> }>(`/dashboard/work-queue${warehouseId ? `?warehouseId=${warehouseId}` : ''}`),
};

export interface WorkItem {
  stage: 'Receive' | 'Putaway' | 'Approve' | 'Allocate' | 'Fulfil' | 'Return' | 'Scrap';
  ref: string; summary: string; nextAction: string; owner: string; waitingSince: string; href: string;
}

// Requests
export const requestsApi = {
  list: (params?: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v != null && q.set(k, String(v)));
    return request<PaginatedResponse<WithdrawalRequest>>(`/requests?${q}`);
  },
  get: (id: string) => request<WithdrawalRequest>(`/requests/${id}`),
  create: (data: { rmaCaseNumber: string; remark?: string; department?: string; purpose?: string; items: { productId: string; quantity: number }[] }) =>
    request<WithdrawalRequest>('/requests', { method: 'POST', body: JSON.stringify(data) }),
  rmaCases: () => request<any[]>('/requests/rma-cases'),
  productsAvailable: (brandId?: string) =>
    request<any[]>(`/requests/products-available${brandId ? `?brandId=${brandId}` : ''}`),
  submit: (id: string) => request<WithdrawalRequest>(`/requests/${id}/submit`, { method: 'PATCH' }),
  cancel: (id: string) => request<WithdrawalRequest>(`/requests/${id}/cancel`, { method: 'PATCH' }),
  // PR6: `picks` = approver-chosen stock rows; absent = FIFO as before.
  approve: (id: string, approved: boolean, rejectReason?: string, picks?: PickChoice[]) =>
    request<WithdrawalRequest>(`/requests/${id}/approve`, {
      method: 'PATCH',
      body: JSON.stringify({ approved, rejectReason, ...(picks?.length ? { picks } : {}) }),
    }),
  pickOptions: (id: string) => request<PickOptions>(`/requests/${id}/pick-options`),
};

/** PR6: one stock row chosen for a request line. */
export interface PickChoice { itemId: string; stockItemId: string; qty: number }
export interface PickOption {
  stockItemId: string;
  quantity: number;
  serialNumber: string | null;
  batchNumber: string | null;
  receivedDate: string;
  expiryDate: string | null;
  warehouseId: string | null;
  warehouseCode: string | null;
  warehouseName: string | null;
  rackCode: string | null;
  slotCode: string | null;
}
export interface PickOptions {
  requestId: string;
  canPick: boolean;
  /** Why locations cannot be chosen now. */
  blocked: 'STATUS' | 'MODE' | 'NOT_FINAL_STEP' | null;
  lines: Array<{
    itemId: string;
    productId: string;
    productCode: string | null;
    productName: string | null;
    partNumber: string | null;
    quantity: number;
    /** The row FIFO would take first (any warehouse). */
    fifoStockItemId: string | null;
    /** More rows exist than are listed. */
    more: boolean;
    options: PickOption[];
  }>;
}

// Users
export const usersApi = {
  list: (role?: string) => request<any[]>(`/users${role ? `?role=${role}` : ''}`),
  get: (id: string) => request<any>(`/users/${id}`),
  create: (dto: any) => request<any>('/users', { method: 'POST', body: JSON.stringify(dto) }),
  update: (id: string, dto: any) => request<any>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  toggle: (id: string) => request<{ id: string; isActive: boolean }>(`/users/${id}/toggle`, { method: 'PATCH' }),
  resetPassword: (id: string) => request<{ tempPassword: string }>(`/users/${id}/reset-password`, { method: 'POST' }),
  forceChange: (id: string) => request<any>(`/users/${id}/force-change`, { method: 'PATCH' }),
  loginHistory: (id: string) => request<any[]>(`/users/${id}/login-history`),
  setWarehouses: (id: string, warehouseIds: string[]) =>
    request<any>(`/users/${id}/warehouses`, { method: 'PATCH', body: JSON.stringify({ warehouseIds }) }),
  setRole: (id: string, roleId: string | null) =>
    request<any>(`/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ roleId }) }),
  remove: (id: string) => request<any>(`/users/${id}`, { method: 'DELETE' }),
};

// Roles & Permissions (RBAC)
export const rolesApi = {
  list: () => request<any[]>('/roles'),
  get: (id: string) => request<any>(`/roles/${id}`),
  permissions: () => request<any[]>('/roles/permissions'),
  matrix: () => request<{ permissions: any[]; roles: any[] }>('/roles/matrix'),
  create: (dto: any) => request<any>('/roles', { method: 'POST', body: JSON.stringify(dto) }),
  clone: (id: string, name: string) => request<any>(`/roles/${id}/clone`, { method: 'POST', body: JSON.stringify({ name }) }),
  toggle: (id: string) => request<any>(`/roles/${id}/toggle`, { method: 'PATCH' }),
  setPermissions: (id: string, permissionCodes: string[]) =>
    request<any>(`/roles/${id}/permissions`, { method: 'PATCH', body: JSON.stringify({ permissionCodes }) }),
  remove: (id: string) => request<any>(`/roles/${id}`, { method: 'DELETE' }),
  createPermission: (dto: { module: string; action: string; description?: string }) =>
    request<any>('/roles/permissions', { method: 'POST', body: JSON.stringify(dto) }),
  deletePermission: (permId: string) => request<any>(`/roles/permissions/${permId}`, { method: 'DELETE' }),
};

// Multi-role assignment (per user)
export const userRolesApi = {
  list: (userId: string) => request<any[]>(`/users/${userId}/role-assignments`),
  assign: (userId: string, dto: { roleId: string; warehouseId?: string; department?: string; expiresAt?: string }) =>
    request<any>(`/users/${userId}/role-assignments`, { method: 'POST', body: JSON.stringify(dto) }),
  unassign: (userId: string, assignmentId: string) =>
    request<any>(`/users/${userId}/role-assignments/${assignmentId}`, { method: 'DELETE' }),
};

// Audit
export interface AuditListResponse {
  data: AuditLog[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  filters: { actions: string[]; entityTypes: string[] };
}

export const auditApi = {
  list: (params?: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v != null && v !== '' && q.set(k, String(v)));
    return request<AuditListResponse>(`/audit?${q}`);
  },
  timeline: (ref: string) => request<TimelineResponse>(`/audit/timeline?ref=${encodeURIComponent(ref)}`),
};

export interface TimelineEvent {
  id: string; at: string; action: string; entityType: string | null; entityId: string | null;
  ref: string | null; detail: string | null; changes: Record<string, any> | null; user: string;
}
export interface TimelineResponse {
  query: string;
  matches: { type: string; ref: string; id: string }[];
  events: TimelineEvent[];
  truncated: boolean;
}

// Warehouse
export interface SlotStockAge {
  warehouseId: string;
  asOf: string; // server time the ages are measured against
  slots: { slotId: string; oldestReceivedDate: string; items: number }[];
}
export const warehouseApi = {
  list: () => request<any[]>('/warehouse'),
  get: (id: string) => request<any>(`/warehouse/${id}`),
  stats: (warehouseId?: string) => request<any>(`/warehouse/stats${warehouseId ? `?warehouseId=${warehouseId}` : ''}`),
  products: () => request<any[]>('/warehouse/products'),
  brands: () => request<any[]>('/warehouse/brands'),
  vendors: () => request<any[]>('/warehouse/vendors'),
  // Rack
  createRack: (dto: any) => request<any>('/warehouse/racks', { method: 'POST', body: JSON.stringify(dto) }),
  updateRack: (id: string, dto: any) => request<any>(`/warehouse/racks/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  deleteRack: (id: string) => request<any>(`/warehouse/racks/${id}`, { method: 'DELETE' }),
  // Slot
  createSlot: (rackId: string, dto: any) => request<any>(`/warehouse/racks/${rackId}/slots`, { method: 'POST', body: JSON.stringify(dto) }),
  bulkGenerateSlots: (rackId: string, dto: any) => request<any>(`/warehouse/racks/${rackId}/slots/bulk`, { method: 'POST', body: JSON.stringify(dto) }),
  updateSlot: (id: string, dto: any) => request<any>(`/warehouse/slots/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  deleteSlot: (id: string) => request<any>(`/warehouse/slots/${id}`, { method: 'DELETE' }),
  getSlotDetail: (id: string) => request<any>(`/warehouse/slots/${id}/detail`),
  // 3D view, Stock age mode: oldest receivedDate per occupied slot (stock still in location).
  slotStockAge: (warehouseId: string) => request<SlotStockAge>(`/warehouse/${warehouseId}/slot-stock-age`),
  // Brand Master
  brandsManaged: () => request<any[]>('/warehouse/brands/managed'),
  createBrand: (dto: { code?: string; name: string; contact?: string }) => request<any>('/warehouse/brands', { method: 'POST', body: JSON.stringify(dto) }),
  updateBrand: (id: string, dto: { name?: string; contact?: string; isActive?: boolean }) => request<any>(`/warehouse/brands/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),

  // MDM-003 — product families. `families` is the short list a product form
  // offers; `familiesManaged` carries the counts the master screen shows.
  families: () => request<{ id: string; code: string; name: string; parentId: string | null }[]>('/warehouse/product-families'),
  familiesManaged: () => request<any[]>('/warehouse/product-families/managed'),
  createFamily: (dto: { code?: string; name: string; description?: string; parentId?: string }) =>
    request<any>('/warehouse/product-families', { method: 'POST', body: JSON.stringify(dto) }),
  updateFamily: (id: string, dto: { name?: string; description?: string; parentId?: string | null; isActive?: boolean }) =>
    request<any>(`/warehouse/product-families/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  deleteBrand: (id: string) => request<any>(`/warehouse/brands/${id}`, { method: 'DELETE' }),
  // Vendor Master
  vendorsManaged: () => request<any[]>('/warehouse/vendors/managed'),
  createVendor: (dto: { code: string; name: string; contact?: string; email?: string }) => request<any>('/warehouse/vendors', { method: 'POST', body: JSON.stringify(dto) }),
  updateVendor: (id: string, dto: { name?: string; contact?: string; email?: string; isActive?: boolean }) => request<any>(`/warehouse/vendors/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  deleteVendor: (id: string) => request<any>(`/warehouse/vendors/${id}`, { method: 'DELETE' }),
  // Phase 2: per-brand inventory rollup
  inventoryByBrand: () => request<any[]>('/warehouse/inventory-by-brand'),
};

// Warehouse Master (admin structure management — separate from Operations Control Center)
export const warehouseMasterApi = {
  tree: () => request<any[]>('/warehouse-master'),
  summary: () => request<{ totalWarehouses: number; activeWarehouses: number; totalRacks: number; totalSlots: number }>('/warehouse-master/summary'),
  impact: (entity: 'warehouse' | 'rack' | 'slot', id: string) => request<any>(`/warehouse-master/${entity}/${id}/impact`),
  // Warehouse
  createWarehouse: (dto: { code: string; name: string; location?: string }) => request<any>('/warehouse-master/warehouses', { method: 'POST', body: JSON.stringify(dto) }),
  updateWarehouse: (id: string, dto: { name?: string; location?: string }) => request<any>(`/warehouse-master/warehouses/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  activateWarehouse: (id: string) => request<any>(`/warehouse-master/warehouses/${id}/activate`, { method: 'PATCH', body: '{}' }),
  deactivateWarehouse: (id: string) => request<any>(`/warehouse-master/warehouses/${id}/deactivate`, { method: 'PATCH', body: '{}' }),
  // Rack
  createRack: (dto: any) => request<any>('/warehouse-master/racks', { method: 'POST', body: JSON.stringify(dto) }),
  updateRack: (id: string, dto: any) => request<any>(`/warehouse-master/racks/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  deleteRack: (id: string) => request<any>(`/warehouse-master/racks/${id}`, { method: 'DELETE' }),
  // Slot
  createSlot: (dto: any) => request<any>('/warehouse-master/slots', { method: 'POST', body: JSON.stringify(dto) }),
  updateSlot: (id: string, dto: any) => request<any>(`/warehouse-master/slots/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  deleteSlot: (id: string) => request<any>(`/warehouse-master/slots/${id}`, { method: 'DELETE' }),
};

// Physical Warehouse Layout (Sprint 3 API). Read-only surface is all the Floor
// Plan tab needs today; the write calls exist for the Sprint 5 editor.
// RQ8: DOOR is appended last, mirroring the Prisma enum — Postgres
// `ALTER TYPE ... ADD VALUE` without BEFORE/AFTER appends, so the live enum sorts
// it last too. Like AISLE it is a "keep clear" opening, not an area.
export type LayoutObjectType =
  | 'ZONE' | 'RACK' | 'SHELF' | 'BIN' | 'AISLE'
  | 'RECEIVING_AREA' | 'SHIPPING_AREA' | 'STAGING_AREA'
  | 'QC_AREA' | 'WORK_AREA' | 'STORAGE_AREA' | 'CUSTOM_AREA'
  | 'DOOR';
export type LayoutObjectStatus = 'ACTIVE' | 'INACTIVE' | 'BLOCKED' | 'PLANNED';

export interface LayoutObject {
  id: string;
  layoutId: string;
  parentObjectId: string | null;
  objectType: LayoutObjectType;
  name: string;
  code: string | null;
  x: number; y: number; width: number; height: number;
  rotation: number; zIndex: number; displayOrder: number;
  slotId: string | null;
  rackId: string | null;
  capacity: number | null;
  color: string | null;
  status: LayoutObjectStatus;
  metadata: string | null;
  updatedAt: string;
}

/** RQ13 — where a floor plan is in its approval. */
export type LayoutStatus = 'DRAFT' | 'PENDING' | 'PUBLISHED';

export interface WarehouseLayout {
  id: string;
  warehouseId: string;
  name: string;
  widthUnits: number;
  heightUnits: number;
  gridSize: number;
  unitLabel: string;
  version: number;
  notes: string | null;
  /** F6: metres per plan unit and the floor's top-left corner (m); null until saved from 3D. */
  metersPerUnit?: number | null;
  floorOriginX?: number | null;
  floorOriginZ?: number | null;
  /** RQ13 lifecycle. DRAFT until the plan has been through an approval. */
  status?: LayoutStatus;
  submittedAt?: string | null;
  submittedById?: string | null;
  publishedAt?: string | null;
  publishedById?: string | null;
  rejectedReason?: string | null;
}

/** RQ13 — the approval chain for a plan (the shared engine, entityType 'WarehouseLayout'). */
export interface LayoutApproval {
  id: string;
  status: string; // PENDING | APPROVED | REJECTED | CANCELLED | ESCALATED
  requestedById?: string | null;
  completedById?: string | null;
  completedAt?: string | null;
  steps?: { stepOrder: number; stepName: string; status: string; actorName?: string | null; decidedAt?: string | null; notes?: string | null }[];
}

/** F6: one rack's position from the 3D arrange mode (metres; rotation 0/90/180/270). */
export interface RackPositionInput { rackId: string; cx: number; cz: number; length: number; depth: number; rotation: number }

export interface LayoutResponse {
  warehouse: { id: string; code: string; name: string; isActive: boolean };
  layout: WarehouseLayout | null; // null = this warehouse has no layout yet
  objects: LayoutObject[];
  /** RQ13: the latest approval chain, or null before the plan is first sent. */
  approval?: LayoutApproval | null;
}

export const layoutApi = {
  get: (warehouseId: string) => request<LayoutResponse>(`/warehouse-layout/${warehouseId}`),
  /** F6: save every active rack's 3D position onto the Floor Plan (drawings only). */
  saveRackPositions: (warehouseId: string, dto: { version?: number; metersPerUnit: number; floorOriginX?: number; floorOriginZ?: number; racks: RackPositionInput[] }) =>
    request<{ layout: WarehouseLayout; objects: LayoutObject[] }>(`/warehouse-layout/${warehouseId}/rack-positions`, { method: 'PUT', body: JSON.stringify(dto) }),
  /** F6: back to auto layout — removes the rack drawings 3D created. */
  resetRackPositions: (warehouseId: string, version: number) =>
    request<{ layout: WarehouseLayout; objects: LayoutObject[]; removed: number; kept: number }>(`/warehouse-layout/${warehouseId}/rack-positions/reset`, { method: 'POST', body: JSON.stringify({ version }) }),
  /** RQ13: send the plan for approval (DRAFT -> PENDING). It is frozen while it waits. */
  submitPlan: (warehouseId: string) =>
    request<{ layout: WarehouseLayout; approval: LayoutApproval }>(`/warehouse-layout/${warehouseId}/submit`, { method: 'POST' }),
  /** RQ13: approve the plan (-> PUBLISHED) or send it back (-> DRAFT). Never the person who sent it. */
  decidePlan: (warehouseId: string, approved: boolean, notes?: string) =>
    request<{ layout: WarehouseLayout; approval: LayoutApproval }>(`/warehouse-layout/${warehouseId}/decision`, {
      method: 'POST', body: JSON.stringify({ approved, notes }),
    }),
  create: (warehouseId: string, dto: Partial<WarehouseLayout> = {}) =>
    request<WarehouseLayout>(`/warehouse-layout/${warehouseId}`, { method: 'POST', body: JSON.stringify(dto) }),
  updateCanvas: (layoutId: string, dto: Partial<WarehouseLayout>) =>
    request<WarehouseLayout>(`/warehouse-layout/${layoutId}/canvas`, { method: 'PATCH', body: JSON.stringify(dto) }),
  createObject: (layoutId: string, dto: Partial<LayoutObject>) =>
    request<LayoutObject>(`/warehouse-layout/${layoutId}/objects`, { method: 'POST', body: JSON.stringify(dto) }),
  updateObject: (id: string, dto: Partial<LayoutObject>) =>
    request<LayoutObject>(`/warehouse-layout/objects/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  deleteObject: (id: string, cascade = false) =>
    request<{ success: boolean; deletedIds: string[] }>(`/warehouse-layout/objects/${id}${cascade ? '?cascade=true' : ''}`, { method: 'DELETE' }),
  // The editor's primary write: one transaction per save, guarded by `version`.
  // A 409 means someone else saved in the meantime.
  batchSave: (layoutId: string, payload: { version: number; upserts: unknown[]; deletes: string[] }) =>
    request<{ version: number; objects: LayoutObject[] }>(`/warehouse-layout/${layoutId}/objects/batch`, {
      method: 'PATCH', body: JSON.stringify(payload),
    }),
  duplicateObject: (id: string, dto: { offsetX?: number; offsetY?: number; includeChildren?: boolean } = {}) =>
    request<LayoutObject[]>(`/warehouse-layout/objects/${id}/duplicate`, { method: 'POST', body: JSON.stringify(dto) }),
  // Sprint 6 — the only place the drawing and the WMS touch.
  link: (id: string, dto: { slotId?: string; rackId?: string }) =>
    request<LayoutObject>(`/warehouse-layout/objects/${id}/link`, { method: 'PATCH', body: JSON.stringify(dto) }),
  unlink: (id: string) =>
    request<LayoutObject>(`/warehouse-layout/objects/${id}/link`, { method: 'DELETE' }),
  generateBins: (id: string) =>
    request<{ created: number; skipped: number }>(`/warehouse-layout/objects/${id}/generate-bins`, { method: 'POST' }),
  occupancy: (warehouseId: string) =>
    request<LayoutOccupancy[]>(`/warehouse-layout/${warehouseId}/occupancy`),
  /**
   * RQ10: geometry warnings for the plan. READ ONLY, and every problem is a
   * WARNING — decision C5 ("the plan is a drawing") means a wrong drawing never
   * blocks a save, so nothing in the editor may depend on this call succeeding.
   */
  problems: (warehouseId: string) =>
    request<LayoutProblemsResponse>(`/warehouse-layout/${warehouseId}/problems`),
  /**
   * RQ27: draw the warehouse's unplaced racks on the plan in one go.
   * `version` is the layout version last read (omit when there is no layout yet);
   * a stale one comes back as 409. `dryRun` computes the positions and writes
   * nothing — always preview before committing.
   */
  placeRacks: (warehouseId: string, dto: { version?: number; rackIds?: string[]; gap?: number; metersPerUnit?: number; dryRun?: boolean } = {}) =>
    request<PlaceRacksResult>(`/warehouse-layout/${warehouseId}/place-racks`, { method: 'POST', body: JSON.stringify(dto) }),
};

// ─── RQ10: plan geometry problems ───────────────────────────────────────────────

export type LayoutProblemKind =
  | 'OUT_OF_BOUNDS' | 'OVERLAP' | 'BLOCKS_AISLE' | 'BLOCKS_DOOR' | 'BLOCKS_WALKWAY';

/**
 * Where the boundary the objects were checked against came from.
 * `OUTLINE` the real building outline · `CANVAS` the plan's own extent, for a
 * hand-drawn plan with no saved scale · `NONE` no extent is known, so the
 * boundary check was SKIPPED and only overlaps are reported.
 */
export type LayoutFloorSource = 'OUTLINE' | 'CANVAS' | 'NONE';

export interface LayoutProblem {
  kind: LayoutProblemKind;
  /** Always 'WARNING'. Nothing here refuses a save. */
  severity: 'WARNING';
  objectId: string;
  objectType: LayoutObjectType;
  objectName: string;
  objectCode: string | null;
  /** The second object — present on every kind except OUT_OF_BOUNDS. */
  otherId?: string;
  otherType?: LayoutObjectType;
  otherName?: string;
  otherCode?: string | null;
  /** Server's plain-English explanation. The UI translates by `kind` instead. */
  message: string;
}

export interface LayoutProblemsResponse {
  warehouseId: string;
  /** null when this warehouse has no layout yet. */
  layoutId: string | null;
  floor: { source: LayoutFloorSource; points: [number, number][] | null };
  counts: {
    total: number; outOfBounds: number; overlap: number;
    blocksAisle: number; blocksDoor: number; blocksWalkway: number;
  };
  problems: LayoutProblem[];
}

// ─── RQ27: bulk rack placement ─────────────────────────────────────────────────

/** Why a rack was not drawn. Never silent, and never stacked on top of another. */
export type RackPlacementSkipReason = 'ALREADY_DRAWN' | 'NO_SIZE' | 'NO_ROOM';

export interface PlaceRacksResult {
  dryRun: boolean;
  layout: WarehouseLayout | null;
  objects: LayoutObject[];
  /** `objectId` is null on a dry run — nothing was written. */
  placed: { rackId: string; code: string; objectId: string | null; x: number; y: number; width: number; height: number }[];
  skipped: { rackId: string; code: string; reason: RackPlacementSkipReason }[];
}

// Live per-bin rollup, derived from StockItem at read time. Nothing here is
// stored on the layout — the WMS remains the only inventory system.
export interface LayoutOccupancy {
  objectId: string;
  slotId: string;
  orphaned: boolean; // the linked slot was soft-deleted out from under the drawing
  code: string | null;
  name: string | null;
  slotStatus: string | null;
  capacity: number;
  items: number;
  quantity: number;
  available: number;
  committed: number;
  skuCount: number;
  utilizationPct: number;
  lastActivityAt: string | null;
}

// Receiving
export interface ReceivingImportRow { rowNumber: number; data: Record<string, any>; errors: string[]; valid: boolean }
/** Phase 6: set when this exact file was already imported (same content, any file name). */
export interface PriorImport { at: string; by: string | null; refNumber?: string | null; batch?: string | null }
export interface ReceivingImportPreview { columns: string[]; rows: ReceivingImportRow[]; summary: { total: number; valid: number; invalid: number }; alreadyImported?: PriorImport | null }
export const receivingApi = {
  list: (status?: string) => request<any[]>(`/receiving${status ? `?status=${status}` : ''}`),
  get: (id: string) => request<any>(`/receiving/${id}`),
  create: (dto: any) => request<any>('/receiving', { method: 'POST', body: JSON.stringify(dto) }),
  inspect: (id: string, dto: { items: { itemId: string; inspectedQty: number; inspectionOutcome: string; inspectorNotes?: string; serialNumber?: string; batchNumber?: string }[] }) =>
    request<any>(`/receiving/${id}/inspect`, { method: 'PATCH', body: JSON.stringify(dto) }),
  verify: (id: string) => request<any>(`/receiving/${id}/verify`, { method: 'PATCH' }),
  /** Phase 6: reverse a mistaken receipt before putaway (supervisor, not the person who received it). */
  reverse: (id: string, reason: string) =>
    request<{ refNumber: string; reversedUnits: number }>(`/receiving/${id}/reverse`, { method: 'POST', body: JSON.stringify({ reason }) }),
  // Bulk import (one file = one goods receipt)
  importTemplate: () => downloadFile('/receiving/import/template', 'template-receiving.xlsx'),
  importPreview: (file: File) => uploadMultipart<ReceivingImportPreview>('/receiving/import/preview', file),
  importCommit: (header: Record<string, string | undefined>, file: File) =>
    uploadMultipart<any>('/receiving/import/commit', file, header),
};

// Putaway
/** RQ15 — one place the item could go, with the reason it is being offered. */
export interface PutawaySuggestion {
  slotId: string; slotCode: string; rackId: string; rackCode: string; zone: string | null;
  warehouseId: string; warehouseCode: string;
  capacity: number; used: number; free: number;
  /** true / false by size, or null when the product or the slot has no size. */
  fits: boolean | null;
  unitsBySize: number | null;
  holdsSameProduct: boolean;
  reason: 'SAME_PRODUCT' | 'EMPTY' | 'HAS_ROOM';
}

export interface PutawaySuggestions {
  item: { id: string; quantity: number; productCode: string | null; productName: string | null;
          box: { lengthCm: number | null; widthCm: number | null; heightCm: number | null } };
  warehouseId: string | null;
  slotsConsidered: number;
  hasProductSize: boolean;
  need: { quantity: number; unitVolumeM3: number | null; totalVolumeM3: number | null; unitFootprintM2: number | null };
  suggestions: PutawaySuggestion[];
  skipped: { full: number; blocked: number; tooSmall: number };
}

export const putawayApi = {
  pending: () => request<any[]>('/putaway/pending'),
  /** RQ15: room this quantity needs + the slots that suit it. Read only. */
  suggestions: (stockItemId: string, warehouseId?: string) =>
    request<PutawaySuggestions>(`/putaway/${stockItemId}/suggestions${warehouseId ? `?warehouseId=${encodeURIComponent(warehouseId)}` : ''}`),
  confirm: (stockItemId: string, loc: { warehouseId?: string; rackId?: string; slotId?: string }) =>
    request<any>(`/putaway/${stockItemId}/confirm`, { method: 'PATCH', body: JSON.stringify(loc) }),
  fitCheck: (slotId: string, box: { length: number; width: number; height: number }) =>
    request<{ hasSlotDimensions: boolean; fits: boolean | null; box: any; slot: any; occupied: number; capacity: number }>(
      '/putaway/fit-check', { method: 'POST', body: JSON.stringify({ slotId, ...box }) },
    ),
};

// ─── Fulfillment (Unified) ───────────────────────────────────────────────────
export const fulfillmentApi = {
  // Board & visibility
  board: (warehouseId?: string) =>
    request<any>(`/fulfillment/board${warehouseId ? `?warehouseId=${warehouseId}` : ''}`),
  list: (status?: string, warehouseId?: string) => {
    const q = new URLSearchParams();
    if (status) q.set('status', status);
    if (warehouseId) q.set('warehouseId', warehouseId);
    return request<any[]>(`/fulfillment?${q}`);
  },
  get: (id: string) => request<any>(`/fulfillment/${id}`),
  handoverQueue: (warehouseId?: string) =>
    request<any[]>(`/fulfillment/handover-queue${warehouseId ? `?warehouseId=${warehouseId}` : ''}`),
  allocatableRequests: () => request<any[]>('/fulfillment/allocatable-requests'),
  reservationMode: () => request<{ mode: 'ALLOCATION' | 'APPROVAL'; summary: string }>('/fulfillment/reservation-mode'),

  // Orchestration
  allocate: (requestId: string) =>
    request<any>(`/fulfillment/allocate/${requestId}`, { method: 'POST' }),
  advance: (id: string, body?: { notes?: string; barcode?: string }) =>
    request<any>(`/fulfillment/${id}/advance`, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  setException: (id: string, status: string, reason?: string) =>
    request<any>(`/fulfillment/${id}/exception`, { method: 'PATCH', body: JSON.stringify({ status, reason }) }),

  // Picking
  confirmPick: (taskId: string, itemId: string, qty: number, barcode?: string) =>
    request<any>(`/fulfillment/${taskId}/items/${itemId}/pick`, {
      method: 'PATCH',
      body: JSON.stringify({ qty, barcode }),
    }),

  // Packing
  startPacking: (taskId: string) =>
    request<any>(`/fulfillment/${taskId}/packing/start`, { method: 'POST' }),
  updatePacking: (taskId: string, dto: { cartonCount?: number; totalWeight?: number; notes?: string }) =>
    request<any>(`/fulfillment/${taskId}/packing`, { method: 'PATCH', body: JSON.stringify(dto) }),
  completePacking: (taskId: string) =>
    request<any>(`/fulfillment/${taskId}/packing/complete`, { method: 'POST' }),

  // Dispatch (Goods Issue)
  /** LOG-001 — change the shipping details after the shipment was raised, until it is delivered. */
  updateLogistics: (shipmentId: string, dto: { carrier?: string | null; carrierBrand?: string | null; trackingNumber?: string | null; awbNumber?: string | null; warehouseNumber?: string | null }) =>
    request<any>(`/fulfillment/shipments/${shipmentId}/logistics`, { method: 'PATCH', body: JSON.stringify(dto) }),
  /** LOG-001 — the shipping details may also be filled in later, see updateLogistics. */
  createShipment: (taskId: string, dto: { carrier?: string; trackingNumber?: string; receiverName?: string; notes?: string; awbNumber?: string; warehouseNumber?: string; carrierBrand?: string }) =>
    request<any>(`/fulfillment/${taskId}/shipment`, { method: 'POST', body: JSON.stringify(dto) }),
  confirmDispatch: (shipmentId: string) =>
    request<any>(`/fulfillment/shipments/${shipmentId}/dispatch`, { method: 'POST' }),

  // Handover & completion
  // NOTE: field names must match the backend controller DTOs exactly.
  confirmDelivery: (shipmentId: string, dto: { receiverName?: string; podReference?: string; notes?: string }) =>
    request<any>(`/fulfillment/shipments/${shipmentId}/deliver`, {
      method: 'POST',
      body: JSON.stringify(dto),
    }),
  issueToRma: (taskId: string, body: { receiver: string; rmaId?: string }) =>
    request<any>(`/fulfillment/${taskId}/handover/rma`, { method: 'POST', body: JSON.stringify(body) }),
  cancel: (taskId: string, reason?: string) =>
    request<any>(`/fulfillment/${taskId}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
};

// RMA Usage
export interface IssuedUnitRow {
  stockItemId: string; productId: string; quantity: number; requestItemId: string | null;
  serialNumber: string | null; batchNumber: string | null; stockStatus: string | null;
  productCode: string | null; productName: string | null; unit: string | null;
  usage: string | null; returnStatus: string | null; recordedAt: string | null;
}

export const rmaApi = {
  // RQ23: an envelope, not a bare array — `scope` tells the page whether it is
  // showing everyone's issued items or only the viewer's own, so an empty list
  // can explain itself. `pendingElsewhere` is only set when scope is 'own'.
  pendingUsage: () =>
    request<{ rows: any[]; scope: 'own' | 'all'; pendingElsewhere: boolean | null }>(
      '/rma/pending-usage',
    ),
  confirmUsage: (requestId: string, usage: string, notes?: string) =>
    request<any>(`/rma/${requestId}/usage`, { method: 'PATCH', body: JSON.stringify({ usage, notes }) }),
  /** Phase 5: issued units of a request and what has been recorded for each. */
  units: (requestId: string) => request<{ refNumber: string; status: string; units: IssuedUnitRow[] }>(`/rma/${requestId}/units`),
  /** Phase 5: record usage for some units only (part used, part returned). */
  confirmUnits: (requestId: string, units: { stockItemId: string; usage: string }[], notes?: string) =>
    request<any>(`/rma/${requestId}/usage`, { method: 'PATCH', body: JSON.stringify({ units, notes }) }),
};

// DOA
export const doaApi = {
  list: () => request<any[]>('/doa'),
  declare: (stockItemId: string, reason?: string, reasonCode?: string) =>
    request<any>(`/doa/${stockItemId}/declare`, { method: 'PATCH', body: JSON.stringify({ reason, reasonCode }) }),
  createRtv: (stockItemId: string, vendorId?: string) =>
    request<any>(`/doa/${stockItemId}/rtv`, { method: 'POST', body: JSON.stringify({ vendorId }) }),
};

// Unused Return
export const unusedApi = {
  pending: () => request<any[]>('/unused/pending'),
  /** Received back → putaway queue. Omit unit ids to process every unit still awaiting return. */
  returnToStock: (requestId: string, stockItemIds?: string[]) =>
    request<any>(`/unused/${requestId}/return`, { method: 'PATCH', body: JSON.stringify(stockItemIds?.length ? { stockItemIds } : {}) }),
  markDoa: (requestId: string, stockItemIds?: string[]) =>
    request<any>(`/unused/${requestId}/doa`, { method: 'PATCH', body: JSON.stringify(stockItemIds?.length ? { stockItemIds } : {}) }),
};

// Adjustment
export const adjustmentApi = {
  list: (status?: string) => request<any[]>(`/adjustment${status ? `?status=${status}` : ''}`),
  create: (dto: any) => request<any>('/adjustment', { method: 'POST', body: JSON.stringify(dto) }),
  approve: (id: string) => request<any>(`/adjustment/${id}/approve`, { method: 'PATCH' }),
  reject: (id: string) => request<any>(`/adjustment/${id}/reject`, { method: 'PATCH' }),
};

// Transfer
export const transferApi = {
  list: (status?: string) => request<any[]>(`/transfer${status ? `?status=${status}` : ''}`),
  create: (dto: any) => request<any>('/transfer', { method: 'POST', body: JSON.stringify(dto) }),
  complete: (id: string, dest?: any) =>
    request<any>(`/transfer/${id}/complete`, { method: 'PATCH', body: JSON.stringify(dest ?? {}) }),
};

// Products
export const productsApi = {
  list: (search?: string, productType?: string) => {
    const q = new URLSearchParams();
    if (search) q.set('search', search);
    if (productType) q.set('productType', productType);
    const qs = q.toString();
    return request<any[]>(`/products${qs ? `?${qs}` : ''}`);
  },
  get: (id: string) => request<any>(`/products/${id}`),
  create: (dto: any) => request<any>('/products', { method: 'POST', body: JSON.stringify(dto) }),
  update: (id: string, dto: any) => request<any>(`/products/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  changeStatus: (id: string, productStatus: string) =>
    request<any>(`/products/${id}/status`, { method: 'PATCH', body: JSON.stringify({ productStatus }) }),
  activeForDropdown: () => request<any[]>('/products/active'),
  // KPI & Enterprise
  kpi: () => request<any>('/products/kpi'),
  enterpriseList: (filter: Record<string, any> = {}) => {
    const q = new URLSearchParams();
    Object.entries(filter).forEach(([k, v]) => { if (v !== undefined && v !== '' && v !== false) q.set(k, String(v)); });
    return request<any>(`/products/enterprise-list${q.toString() ? `?${q}` : ''}`);
  },
  detailFull: (id: string) => request<any>(`/products/${id}/detail-full`),
  // Stock Register
  stockRegister: (filter: { search?: string; warehouseId?: string; brandId?: string; productType?: string }) => {
    const q = new URLSearchParams();
    Object.entries(filter).forEach(([k, v]) => { if (v) q.set(k, v); });
    return request<any[]>(`/products/stock-register/list${q.toString() ? `?${q}` : ''}`);
  },
  exportUrl: (format: 'xlsx' | 'csv', filter: Record<string, string> = {}) => {
    const q = new URLSearchParams({ format, ...filter });
    return `${BASE}/api/products/stock-register/export?${q}`;
  },
  templateUrl: () => `${BASE}/api/products/stock-register/template`,
  import: (file: File) => {
    const token = getToken();
    const fd = new FormData();
    fd.append('file', file);
    return fetch(`${BASE}/api/products/stock-register/import`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd,
    }).then(async (r) => {
      const json = await r.json();
      if (!r.ok) throw apiError(serverMessage(json), r.status, json);
      return json;
    });
  },
};

// Settings
export type SetupStepStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'READY' | 'NEEDS_FIX' | 'REVIEW';
export interface SetupStep { key: string; order: number; title: string; status: SetupStepStatus; summary: string; issues: string[]; href: string }
export const settingsApi = {
  list: () => request<any[]>('/settings'),
  setupChecklist: () => request<{ steps: SetupStep[]; ready: boolean; counts: Record<SetupStepStatus, number> }>('/settings/setup-checklist'),
  update: (key: string, value: string) =>
    request<any>(`/settings/${key}`, { method: 'PATCH', body: JSON.stringify({ value }) }),
  retentionPreview: () => request<any>('/audit/retention/preview'),
  retentionArchive: () => request<any>('/audit/retention/archive', { method: 'POST', body: JSON.stringify({ confirm: true }) }),
};

// ─── Master data (reason codes, departments, units of measure) ───────────────
export type ReasonCategory = 'ADJUSTMENT' | 'DOA' | 'SCRAP';
export const masterDataApi = {
  reasonCodes: (category?: ReasonCategory, includeInactive = false) => {
    const q = new URLSearchParams();
    if (category) q.set('category', category);
    if (includeInactive) q.set('includeInactive', 'true');
    return request<any[]>(`/master-data/reason-codes?${q}`);
  },
  createReasonCode: (dto: { category: string; code: string; description: string }) =>
    request<any>('/master-data/reason-codes', { method: 'POST', body: JSON.stringify(dto) }),
  updateReasonCode: (id: string, dto: { description?: string; isActive?: boolean }) =>
    request<any>(`/master-data/reason-codes/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  departments: (includeInactive = false) => request<any[]>(`/master-data/departments${includeInactive ? '?includeInactive=true' : ''}`),
  createDepartment: (dto: { code: string; name: string }) =>
    request<any>('/master-data/departments', { method: 'POST', body: JSON.stringify(dto) }),
  updateDepartment: (id: string, dto: { name?: string; isActive?: boolean }) =>
    request<any>(`/master-data/departments/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  uoms: (includeInactive = false) => request<any[]>(`/master-data/uoms${includeInactive ? '?includeInactive=true' : ''}`),
  createUom: (dto: { code: string; name: string }) =>
    request<any>('/master-data/uoms', { method: 'POST', body: JSON.stringify(dto) }),
  updateUom: (id: string, dto: { name?: string; isActive?: boolean }) =>
    request<any>(`/master-data/uoms/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
};

// ─── Notification templates ───────────────────────────────────────────────────
export const notificationTemplatesApi = {
  list: () => request<any[]>('/notifications/templates'),
  save: (type: string, dto: { title: string; body: string; emailSubject?: string | null; emailBody?: string | null; isActive?: boolean }) =>
    request<any>(`/notifications/templates/${type}`, { method: 'PUT', body: JSON.stringify(dto) }),
  reset: (type: string) => request<any>(`/notifications/templates/${type}`, { method: 'DELETE' }),
  deliveryStatus: () => request<any>('/notifications/delivery-status'),
};

// Reports
export type ReportType = 'master-data' | 'balance' | 'receive';
export interface ReportColumn { header: string; key: string }
export interface ReportResult { columns: ReportColumn[]; rows: Record<string, any>[] }
function reportQuery(filters: Record<string, string | undefined> = {}) {
  const q = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => { if (v) q.set(k, v); });
  const s = q.toString();
  return s ? `?${s}` : '';
}
export const reportsApi = {
  summary: () => request<any>('/reports/summary'),
  data: (report: ReportType, filters: Record<string, string | undefined> = {}) =>
    request<ReportResult>(`/reports/${report}${reportQuery(filters)}`),
  export: (report: ReportType, format: 'xlsx' | 'csv', filters: Record<string, string | undefined> = {}) =>
    downloadFile(`/reports/${report}/export${reportQuery({ ...filters, format })}`, `${report}.${format}`),
};

// RTV
export const rtvApi = {
  list: (status?: string) => request<any[]>(`/rtv${status ? `?status=${status}` : ''}`),
  get: (id: string) => request<any>(`/rtv/${id}`),
  updateStatus: (id: string, status: string, extra: { creditNoteRef?: string } = {}) =>
    request<any>(`/rtv/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, ...extra }) }),
  /** Phase 5: receive the vendor's replacement against the case (creates a Goods Receiving). */
  receiveReplacement: (id: string, body: { serialNumber?: string; batchNumber?: string; notes?: string }) =>
    request<any>(`/rtv/${id}/replacement`, { method: 'POST', body: JSON.stringify(body) }),
};

export const scrapApi = {
  list: (status?: string) => request<any[]>(`/scrap${status ? `?status=${status}` : ''}`),
  get: (id: string) => request<any>(`/scrap/${id}`),
  create: (body: { stockItemId: string; reason?: string; reasonCode?: string; description?: string; disposalMethod?: string; quantity?: number }) =>
    request<any>('/scrap', { method: 'POST', body: JSON.stringify(body) }),
  updateStatus: (id: string, status: string, extra: { disposalMethod?: string; notes?: string } = {}) =>
    request<any>(`/scrap/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, ...extra }) }),
};

/**
 * Requirement 32 — a destination the stock row can actually go into.
 *
 * Two ceilings, kept apart: `places` is how many stock rows the slot holds
 * (`Slot.capacity`), `pieces` is how many pieces it holds in total
 * (`Slot.maxQuantity`). `null` on either means nobody set a figure, so that one
 * does not limit anything. `maxMovable` is already the smaller of the row's own
 * quantity and the room in pieces.
 */
export interface RelocationDestination {
  slotId: string;
  code: string;
  rackCode: string;
  status: string;
  capacity: number;
  placesUsed: number;
  placesHeld: number;
  placesFree: number | null;
  maxQuantity: number | null;
  piecesOnHand: number;
  piecesHeld: number;
  piecesFree: number | null;
  maxMovable: number;
}
/** Requirement 32 step 1 — one line of the searchable part-number list. */
export interface RelocationProduct {
  id: string;
  code: string;
  name: string;
  unit: string | null;
  /** Movable quantity in this warehouse, across every location. */
  quantity: number;
  rows: number;
  slots: number;
}
export interface RelocationDestinations {
  row: { id: string; quantity: number; status: string; serialNumber: string | null; product: any; slot: { id: string; code: string } | null };
  slots: RelocationDestination[];
  /** Slots left out because they are full, blocked or retired. */
  hidden: number;
}

// PR7 Location Relocation Request — stock moves only on complete().
export const relocationApi = {
  list: (q: { status?: string; warehouseId?: string; page?: number; limit?: number } = {}) => {
    const p = new URLSearchParams();
    Object.entries(q).forEach(([k, v]) => { if (v !== undefined && v !== '') p.set(k, String(v)); });
    const qs = p.toString();
    return request<{ data: any[]; total: number; page: number; limit: number }>(`/relocations${qs ? `?${qs}` : ''}`);
  },
  get: (id: string) => request<any>(`/relocations/${id}`),
  /** Requirement 32 step 1 — part numbers with stock this screen can move. */
  products: (warehouseId: string, q?: string) =>
    request<RelocationProduct[]>(
      `/relocations/products?warehouseId=${encodeURIComponent(warehouseId)}${q ? `&q=${encodeURIComponent(q)}` : ''}`,
    ),
  /** Everything movable in one slot, or everywhere one product is. */
  movable: (warehouseId: string, where: { slotId?: string; productId?: string }) => {
    const key = where.slotId ? 'slotId' : 'productId';
    const val = where.slotId ?? where.productId ?? '';
    return request<any[]>(`/relocations/movable?warehouseId=${encodeURIComponent(warehouseId)}&${key}=${encodeURIComponent(val)}`);
  },
  /** Requirement 32 — only the slots that can take this row, with the room each has left. */
  destinations: (warehouseId: string, stockItemId: string) =>
    request<RelocationDestinations>(`/relocations/destinations?warehouseId=${encodeURIComponent(warehouseId)}&stockItemId=${encodeURIComponent(stockItemId)}`),
  create: (body: { warehouseId: string; reason?: string; lines: { stockItemId: string; toSlotId: string; quantity: number }[] }) =>
    request<any>('/relocations', { method: 'POST', body: JSON.stringify(body) }),
  approve: (id: string) => request<any>(`/relocations/${id}/approve`, { method: 'POST' }),
  reject: (id: string, reason: string) => request<any>(`/relocations/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
  cancel: (id: string) => request<any>(`/relocations/${id}/cancel`, { method: 'POST' }),
  complete: (id: string) => request<any>(`/relocations/${id}/complete`, { method: 'POST' }),
};

export const documentsApi = {
  pickingSlipUrl: (requestId: string) => `${BASE}/api/documents/picking-slip/${requestId}`,
  coverSheetUrl: (requestId: string) => `${BASE}/api/documents/cover-sheet/${requestId}`,
  openWithAuth: (url: string) => {
    const token = getToken();
    fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => r.blob())
      .then((blob) => { const u = URL.createObjectURL(blob); window.open(u, '_blank'); });
  },
};

// ─── Data Import / Export ────────────────────────────────────────────────────
async function uploadFile<T>(path: string, file: File): Promise<T> {
  const token = getToken();
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(`${BASE}/api${path}`, {
    method: 'POST',
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }, // no Content-Type — browser sets boundary
    body: fd,
  });
  if (res.status === 401) {
    localStorage.removeItem('wms_token');
    if (typeof window !== 'undefined') window.location.href = '/login';
    throw apiError('Unauthorized', 401);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: '' }));
    throw apiError(serverMessage(err), res.status, err);
  }
  return res.json();
}

// Upload a file plus optional extra form fields (multipart) — for flows that
// carry header metadata alongside the spreadsheet (e.g. Goods Receiving import).
async function uploadMultipart<T>(path: string, file: File, fields: Record<string, string | undefined> = {}): Promise<T> {
  const token = getToken();
  const fd = new FormData();
  fd.append('file', file);
  Object.entries(fields).forEach(([k, v]) => { if (v != null && v !== '') fd.append(k, v); });
  const res = await fetch(`${BASE}/api${path}`, {
    method: 'POST',
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }, // no Content-Type — browser sets boundary
    body: fd,
  });
  if (res.status === 401) {
    localStorage.removeItem('wms_token');
    if (typeof window !== 'undefined') window.location.href = '/login';
    throw apiError('Unauthorized', 401);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: '' }));
    throw apiError(serverMessage(err), res.status, err);
  }
  return res.json();
}

// Download an authenticated file (template / export) and trigger browser save
async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const token = getToken();
  const res = await fetch(`${BASE}/api${path}`, {
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (!res.ok) throw apiError(undefined, res.status);
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const filename = match?.[1] || fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Download an authenticated file from an absolute URL built by a *UrlHelper
 * (exportUrl, templateUrl). Pages used to hand-roll this with their own fetch,
 * which meant no 401 handling and a raw network message on failure.
 */
export async function downloadFromUrl(url: string, fallbackName: string): Promise<void> {
  const token = getToken();
  const res = await fetch(url, { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  if (!res.ok) throw apiError(undefined, res.status);
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = match?.[1] || fallbackName;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(a.href);
}

export const dataioApi = {
  downloadTemplate: (type: string) => downloadFile(`/io/template/${type}`, `template-${type}.xlsx`),
  preview: (type: string, file: File) => uploadFile<any>(`/io/import/${type}/preview`, file),
  commit: (type: string, file: File, allowReimport = false) =>
    uploadFile<any>(`/io/import/${type}/commit${allowReimport ? '?allowReimport=true' : ''}`, file),
  export: (type: string, format: 'xlsx' | 'csv') =>
    downloadFile(`/io/export/${type}?format=${format}`, `${type}.${format}`),
};

// POST then download the returned blob (for label PDFs)
async function downloadPost(path: string, body: any, fallbackName: string): Promise<void> {
  const token = getToken();
  const res = await fetch(`${BASE}/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!res.ok) { const err = await res.json().catch(() => ({ message: '' })); throw apiError(serverMessage(err), res.status, err); }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fallbackName;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

// ─── Barcode Scan (Phase 1) ──────────────────────────────────────────────────
export const scanApi = {
  scan: (dto: { workflow: string; rawValue: string; context?: any; clientScanId?: string; deviceId?: string }) =>
    request<any>('/scan', { method: 'POST', body: JSON.stringify(dto) }),
  validate: (rawValue: string) => request<any>('/scan/validate', { method: 'POST', body: JSON.stringify({ rawValue }) }),
  batch: (scans: any[]) => request<any>('/scan/batch', { method: 'POST', body: JSON.stringify({ scans }) }),
  history: (params?: { entityId?: string; serial?: string; workflow?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v != null && q.set(k, String(v)));
    return request<any[]>(`/scan/history?${q}`);
  },
};

// ─── Labels (PDF) ────────────────────────────────────────────────────────────
// ─── Thai Post address book (migration 43) ───────────────────────────────────
// Reference data, read only: type a postal code or a place name and get the
// tambon with its district and province.
export interface ThaiProvince {
  id: string; nameTh: string; nameEn: string;
  regionOfficial: string | null; region4: string | null;
  regionTourism: string | null; metroGroup: string | null;
}
export interface ThaiDistrict {
  id: string; provinceId: string; nameTh: string; nameEn: string;
  nameThShort: string | null; nameEnShort: string | null;
}
export interface ThaiTambon {
  id: string;
  nameTh: string; nameEn: string;
  nameThShort: string | null; nameEnShort: string | null;
  postCode: string;
  /** Every code this tambon may use, as Thai Post gives it ("10220/10230"). */
  postCodes: string | null;
  /** Thai sentence saying when the other code applies. */
  postCodeRemark: string | null;
  district: Omit<ThaiDistrict, 'provinceId'> & { province: ThaiProvince };
}
export interface ThaiAddressSearch {
  query: string;
  mode: 'empty' | 'postCode' | 'name';
  total: number;
  rows: ThaiTambon[];
}

export const thaiAddressApi = {
  search: (q: string, limit?: number) =>
    request<ThaiAddressSearch>(`/thai-addresses/search?q=${encodeURIComponent(q)}${limit ? `&limit=${limit}` : ''}`),
  byPostCode: (postCode: string) =>
    request<{ postCode: string; total: number; rows: ThaiTambon[] }>(`/thai-addresses/${encodeURIComponent(postCode)}`),
  provinces: () => request<ThaiProvince[]>('/thai-addresses/provinces'),
  districts: (provinceId?: string) =>
    request<ThaiDistrict[]>(`/thai-addresses/districts${provinceId ? `?provinceId=${encodeURIComponent(provinceId)}` : ''}`),
  tambons: (districtId?: string) =>
    request<ThaiTambon[]>(`/thai-addresses/tambons${districtId ? `?districtId=${encodeURIComponent(districtId)}` : ''}`),
};

export const labelsApi = {
  product: (ids: string[]) => downloadPost('/labels/product/print', { ids }, 'labels-product.pdf'),
  /** LOG-002 — the shipping label for one or more shipments. */
  logistics: (shipmentIds: string[]) =>
    downloadPost('/labels/logistics/print', { ids: shipmentIds }, 'labels-shipping.pdf'),
  serial: (ids: string[]) => downloadPost('/labels/serial/print', { ids }, 'labels-serial.pdf'),
  bin: (locations: string[]) => downloadPost('/labels/bin/print', { locations }, 'labels-bin.pdf'),
  container: (ids: string[]) => downloadPost('/labels/container/print', { ids }, 'labels-container.pdf'),
};

// ─── Fulfillment v2 (backward-compat aliases → unified /fulfillment) ─────────
// The /fulfillment2 backend controller now proxies to FulfillmentModule.
// These aliases allow existing callers to keep working without change.
//
// @deprecated TODO_REMOVE_AFTER_MIGRATION — prefer `fulfillmentApi`. Remove once
// no component imports `fulfillment2Api` (currently: none).
export const fulfillment2Api = {
  board: (warehouseId?: string) => fulfillmentApi.board(warehouseId),
  list: (status?: string) => fulfillmentApi.list(status),
  get: (id: string) => fulfillmentApi.get(id),
  allocate: (requestId: string) => fulfillmentApi.allocate(requestId),
  advance: (id: string, body?: { notes?: string; barcode?: string }) => fulfillmentApi.advance(id, body),
  confirmPick: (id: string, itemId: string, qty: number, barcode?: string) =>
    fulfillmentApi.confirmPick(id, itemId, qty, barcode),
  setException: (id: string, status: string, reason?: string) => fulfillmentApi.setException(id, status, reason),
};

// ─── Shipments (read-only tracker) ──────────────────────────────────────────
// Packing and dispatch mutations have moved to fulfillmentApi.
// Use fulfillmentApi.startPacking / completePacking / createShipment / confirmDispatch.
export const shipmentApi = {
  list: (status?: string) => request<any[]>(`/shipments${status ? `?status=${status}` : ''}`),
  get: (id: string) => request<any>(`/shipments/${id}`),
  findByTracking: (trackingNumber: string) => request<any>(`/shipments/track/${trackingNumber}`),
};

// ─── Notifications ────────────────────────────────────────────────────────────
export const notifApi = {
  list: (page?: number, limit?: number) => request<any>(`/notifications?page=${page ?? 1}&limit=${limit ?? 20}`),
  markRead: (id: string) => request<any>(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () => request<any>('/notifications/read-all', { method: 'PATCH' }),
};

// ─── Cycle Count ──────────────────────────────────────────────────────────────
export const cycleCountApi = {
  list: (warehouseId?: string, status?: string) => {
    const q = new URLSearchParams();
    if (warehouseId) q.set('warehouseId', warehouseId);
    if (status) q.set('status', status);
    return request<any[]>(`/cycle-count?${q}`);
  },
  get: (id: string) => request<any>(`/cycle-count/${id}`),
  create: (dto: any) => request<any>('/cycle-count', { method: 'POST', body: JSON.stringify(dto) }),
  countLine: (sessionId: string, lineId: string, countedQty: number) =>
    request<any>(`/cycle-count/${sessionId}/lines/${lineId}/count`, { method: 'PATCH', body: JSON.stringify({ countedQty }) }),
  submit: (id: string) => request<any>(`/cycle-count/${id}/submit`, { method: 'POST' }),
  approve: (id: string) => request<any>(`/cycle-count/${id}/approve`, { method: 'POST' }),
  recountConflicts: (id: string) => request<any>(`/cycle-count/${id}/recount-conflicts`, { method: 'POST' }),
  cancel: (id: string) => request<any>(`/cycle-count/${id}/cancel`, { method: 'POST' }),
  schedule: () => request<any>('/cycle-count/schedule'),
};

// ─── Approval Engine ──────────────────────────────────────────────────────────
export const approvalApi = {
  rules: () => request<any[]>('/approvals/rules'),
  list: (entityType?: string) => request<any[]>(`/approvals${entityType ? `?entityType=${entityType}` : ''}`),
  getByEntity: (entityType: string, entityId: string) => request<any>(`/approvals/${entityType}/${entityId}`),
  start: (entityType: string, entityId: string) =>
    request<any>('/approvals/start', { method: 'POST', body: JSON.stringify({ entityType, entityId }) }),
  decide: (instanceId: string, stepOrder: number, approved: boolean, notes?: string) =>
    request<any>(`/approvals/${instanceId}/step/${stepOrder}/decide`, { method: 'PATCH', body: JSON.stringify({ approved, notes }) }),
  rulesMeta: () => request<{ entityTypes: string[] }>('/approvals/rules/meta'),
  createRule: (dto: any) => request<any>('/approvals/rules', { method: 'POST', body: JSON.stringify(dto) }),
  updateRule: (id: string, dto: any) => request<any>(`/approvals/rules/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  setRuleActive: (id: string, isActive: boolean) =>
    request<any>(`/approvals/rules/${id}/active`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
};

// ─── Project Planning (planning only — never reserves stock or creates orders) ─
export const planningApi = {
  templates: () => request<any[]>('/planning/templates'),
  owners: () => request<{ id: string; fullName: string; username: string }[]>('/planning/owners'),
  list: (params: { warehouseId?: string; status?: string; search?: string } = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v && q.set(k, v));
    return request<any[]>(`/planning/projects?${q}`);
  },
  get: (id: string) => request<any>(`/planning/projects/${id}`),
  create: (dto: any) => request<any>('/planning/projects', { method: 'POST', body: JSON.stringify(dto) }),
  update: (id: string, dto: any) => request<any>(`/planning/projects/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  createScenario: (id: string, dto: { name: string; cloneFromId?: string; notes?: string }) =>
    request<any>(`/planning/projects/${id}/scenarios`, { method: 'POST', body: JSON.stringify(dto) }),
  updateScenario: (id: string, sid: string, dto: any) =>
    request<any>(`/planning/projects/${id}/scenarios/${sid}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  deleteScenario: (id: string, sid: string) => request<any>(`/planning/projects/${id}/scenarios/${sid}`, { method: 'DELETE' }),
  calculate: (id: string, sid: string) => request<any>(`/planning/projects/${id}/scenarios/${sid}/calculate`, { method: 'POST' }),
  run: (id: string, runId: string) => request<any>(`/planning/projects/${id}/runs/${runId}`),
  customerSummary: (id: string, runId: string) => request<any>(`/planning/projects/${id}/runs/${runId}/customer-summary`),
  verify: (id: string, runId: string) => request<any>(`/planning/projects/${id}/runs/${runId}/verify`, { method: 'POST' }),
  compare: (id: string, runIds: string[]) => request<any[]>(`/planning/projects/${id}/compare?runIds=${runIds.join(',')}`),
  submit: (id: string, runId: string, note?: string) => request<any>(`/planning/projects/${id}/submit`, { method: 'POST', body: JSON.stringify({ runId, note }) }),
  approve: (id: string, note?: string) => request<any>(`/planning/projects/${id}/approve`, { method: 'POST', body: JSON.stringify({ note }) }),
  reject: (id: string, note: string) => request<any>(`/planning/projects/${id}/reject`, { method: 'POST', body: JSON.stringify({ note }) }),
  reopen: (id: string) => request<any>(`/planning/projects/${id}/reopen`, { method: 'POST' }),
  archive: (id: string) => request<any>(`/planning/projects/${id}/archive`, { method: 'POST' }),
  // Company templates: confirmed standard values, never costs.
  companyTemplates: (status?: string) =>
    request<{ rows: any[]; userId: string; canManage: boolean; canApprove: boolean }>(`/planning/company-templates${status ? `?status=${status}` : ''}`),
  companyTemplate: (tid: string) => request<any>(`/planning/company-templates/${tid}`),
  createTemplate: (dto: { runId: string; name: string; projectType?: string; description?: string; basis?: string; replacesId?: string }) =>
    request<any>('/planning/company-templates', { method: 'POST', body: JSON.stringify(dto) }),
  updateTemplate: (tid: string, dto: any) => request<any>(`/planning/company-templates/${tid}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  confirmTemplate: (tid: string, dto: { basis?: string; note?: string; version?: number }) =>
    request<any>(`/planning/company-templates/${tid}/confirm`, { method: 'POST', body: JSON.stringify(dto) }),
  retireTemplate: (tid: string, dto: { note?: string; version?: number }) =>
    request<any>(`/planning/company-templates/${tid}/retire`, { method: 'POST', body: JSON.stringify(dto) }),
  deleteTemplate: (tid: string) => request<any>(`/planning/company-templates/${tid}`, { method: 'DELETE' }),
};

// ─── Company profile (the WMS owner's identity on customer documents) ────────
export const companyApi = {
  get: () => request<any>('/company-profile'),
  logo: () => request<{ dataUrl: string | null; width?: number; height?: number; updatedAt?: string }>('/company-profile/logo'),
  update: (dto: Record<string, unknown>) => request<any>('/company-profile', { method: 'PUT', body: JSON.stringify(dto) }),
  uploadLogo: (file: File, version: number) => uploadFile<any>(`/company-profile/logo?version=${version}`, file),
  removeLogo: (version: number) => request<any>(`/company-profile/logo?version=${version}`, { method: 'DELETE' }),
};

// ─── MRP (material planning — read-only planning, never creates purchase orders) ──
const qs = (params?: Record<string, string | number | boolean | undefined | null>) => {
  const q = new URLSearchParams();
  if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && v !== null && v !== '' && q.set(k, String(v)));
  const s = q.toString();
  return s ? `?${s}` : '';
};

export const mrpApi = {
  dashboard: () => request<any>('/mrp/dashboard'),
  run: (dto: { warehouseId?: string; asOf?: string; note?: string }) =>
    request<any>('/mrp/runs', { method: 'POST', body: JSON.stringify(dto) }),
  runs: () => request<any[]>('/mrp/runs'),
  latest: () => request<any | null>('/mrp/runs/latest'),
  getRun: (id: string) => request<any>(`/mrp/runs/${id}`),
  lines: (id: string, params?: Record<string, string | number | boolean | undefined>) =>
    request<{ total: number; page: number; pageSize: number; canSeeCost: boolean; data: any[] }>(`/mrp/runs/${id}/lines${qs(params)}`),
  line: (id: string, lineId: string) => request<any>(`/mrp/runs/${id}/lines/${lineId}`),
  verify: (id: string) => request<any>(`/mrp/runs/${id}/verify`),
  compare: (base: string, target: string) => request<any>(`/mrp/runs/compare${qs({ base, target })}`),
  exportCsv: (id: string, runNumber: string) => downloadFile(`/mrp/runs/${id}/export`, `${runNumber}.csv`),
  usage: (productId: string, params?: { warehouseId?: string; granularity?: string; periods?: number }) =>
    request<any>(`/mrp/usage/${productId}${qs(params)}`),
  forecast: (productId: string, warehouseId?: string) => request<any>(`/mrp/forecast/${productId}${qs({ warehouseId })}`),
  preview: (productId: string, warehouseId?: string) => request<any>(`/mrp/preview/${productId}${qs({ warehouseId })}`),
  cost: (productId: string) => request<any>(`/mrp/cost/${productId}`),
  config: () => request<any>('/mrp/config'),
  updateConfig: (config: Record<string, unknown>) => request<any>('/mrp/config', { method: 'PUT', body: JSON.stringify({ config }) }),
  params: (params?: { search?: string; missing?: boolean; page?: number; pageSize?: number }) => request<any>(`/mrp/parameters${qs(params)}`),
  paramHistory: (productId: string) => request<any>(`/mrp/parameters/${productId}`),
  createParam: (dto: any) => request<any>('/mrp/parameters', { method: 'POST', body: JSON.stringify(dto) }),
  updateParam: (id: string, dto: any) => request<any>(`/mrp/parameters/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  suppliers: (productId: string) => request<any[]>(`/mrp/suppliers${qs({ productId })}`),
  createSupplier: (dto: any) => request<any>('/mrp/suppliers', { method: 'POST', body: JSON.stringify(dto) }),
  updateSupplier: (id: string, dto: any) => request<any>(`/mrp/suppliers/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  supply: (params?: Record<string, string | number | boolean | undefined>) => request<any>(`/mrp/supply${qs(params)}`),
  supplyPerformance: () => request<any>('/mrp/supply/performance'),
  supplyTemplate: () => downloadFile('/mrp/supply/template', 'po-lines-template.csv'),
  supplyPreview: (file: File) => uploadFile<any>('/mrp/supply/import/preview', file),
  supplyCommit: (file: File) => uploadFile<any>('/mrp/supply/import/commit', file),
  overrides: (params?: { status?: string; productId?: string }) => request<any[]>(`/mrp/overrides${qs(params)}`),
  createOverride: (dto: any) => request<any>('/mrp/overrides', { method: 'POST', body: JSON.stringify(dto) }),
  decideOverride: (id: string, approve: boolean, note?: string) =>
    request<any>(`/mrp/overrides/${id}/decide`, { method: 'PATCH', body: JSON.stringify({ approve, note }) }),
  cancelOverride: (id: string) => request<any>(`/mrp/overrides/${id}/cancel`, { method: 'PATCH' }),
};

// ─── Warranty (informational — never blocks a transaction) ──────────────────
export const warrantyApi = {
  lookup: (params: { serial?: string; stockItemId?: string; asOf?: string; context?: string; ref?: string }) =>
    request<any>(`/warranty/lookup${qs(params)}`),
  history: (params: { serial?: string; stockItemId?: string; take?: number }) => request<any[]>(`/warranty/history${qs(params)}`),
  rules: (params?: { status?: string; search?: string }) => request<any[]>(`/warranty/rules${qs(params)}`),
  versions: (ruleCode: string) => request<any[]>(`/warranty/rules/${encodeURIComponent(ruleCode)}/versions`),
  create: (dto: any) => request<any>('/warranty/rules', { method: 'POST', body: JSON.stringify(dto) }),
  update: (id: string, dto: any) => request<any>(`/warranty/rules/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  newVersion: (id: string) => request<any>(`/warranty/rules/${id}/new-version`, { method: 'POST' }),
  activate: (id: string) => request<any>(`/warranty/rules/${id}/activate`, { method: 'PATCH' }),
  deactivate: (id: string) => request<any>(`/warranty/rules/${id}/deactivate`, { method: 'PATCH' }),
  dates: (serial: string) => request<any[]>(`/warranty/dates${qs({ serial })}`),
  recordDate: (dto: { serialNumber: string; dateType: string; date: string; reference?: string; source?: string; notes?: string }) =>
    request<any>('/warranty/dates', { method: 'PUT', body: JSON.stringify(dto) }),
};
