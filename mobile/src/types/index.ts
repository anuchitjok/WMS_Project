/** Shape returned by GET /api/auth/me (backend AuthService.getProfile). */
export interface User {
  id: string;
  username: string;
  fullName: string | null;
  email: string | null;
  role: string;
  department: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  isActive?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
}

/** Shape returned by GET /api/auth/permissions. */
export interface AuthPermissions {
  roleKey: string | null;
  roleKeys: string[];
  permissions: string[];
  warehouseIds: string[];
  /** Legacy role enum — what authorises a user who holds no DB role. */
  role: string | null;
  /** True once the user holds any DB role; then permission codes alone decide. */
  rbacAssigned: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
  statusCode?: number;
}

/**
 * Entity shapes live in ./entities.ts, read off the running API. The mock
 * InventoryItem / Task / Notification interfaces that used to sit here were
 * removed with PR 3: they described a demo payload, not this backend, and
 * every screen now types against the real shapes.
 */

export type ScanContext = 'item' | 'location' | 'pick' | 'receive' | 'transfer' | 'count';
