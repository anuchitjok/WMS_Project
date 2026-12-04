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

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  barcode: string;
  qty: number;
  location: string;
  status: 'ACTIVE' | 'QUARANTINE' | 'DOA' | 'RTV';
  serialNumber?: string;
  warehouseId: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  type: 'PICK' | 'PUTAWAY' | 'RECEIVE' | 'TRANSFER' | 'COUNT';
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  dueAt: string;
  assignedTo: string;
  referenceNo: string;
  warehouseId: string;
}

export interface Notification {
  id: string;
  type: 'SLA_ALERT' | 'LOW_STOCK' | 'APPROVAL' | 'SYSTEM';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export type ScanContext = 'item' | 'location' | 'pick' | 'receive' | 'transfer' | 'count';
