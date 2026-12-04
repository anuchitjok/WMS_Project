/**
 * Mirror of the backend's authorisation rules (backend/src/auth/access.ts).
 *
 * The backend is the only authority — every write is guarded there. This copy
 * exists so the app does not offer a worker a screen whose every call will come
 * back 403.
 *
 * The subtlety worth preserving: a user who holds no DB role is NOT authorised
 * by permission codes at all, but by the legacy `User.role` enum. Checking only
 * `permissions` would hide features from exactly those users. `rbacAssigned`
 * says which of the two applies, and GET /api/auth/permissions publishes it.
 *
 * Keep this table in step with backend/src/auth/access.ts.
 */

export interface AccessRule {
  /** Holding any one of these DB permission codes grants access. */
  permissions: readonly string[];
  /** Roles allowed for users without a DB role; 'ANY' = any signed-in user. */
  legacyRoles: readonly string[] | 'ANY';
}

export interface AccessPrincipal {
  role?: string | null;
  roleKey?: string | null;
  permissions?: string[];
  rbacAssigned?: boolean;
}

export function hasAccess(
  user: AccessPrincipal | null | undefined,
  rule: AccessRule,
): boolean {
  if (!user) return false;
  if (user.roleKey === 'SUPER_ADMIN') return true;
  if (user.rbacAssigned) {
    const granted = user.permissions ?? [];
    return rule.permissions.some((code) => granted.includes(code));
  }
  if (rule.legacyRoles === 'ANY') return true;
  return !!user.role && (rule.legacyRoles as readonly string[]).includes(user.role);
}

const SYSTEM_ADMIN = 'SYSTEM_ADMIN';
const WAREHOUSE_MANAGER = 'WAREHOUSE_MANAGER';
const WAREHOUSE_SUPERVISOR = 'WAREHOUSE_SUPERVISOR';
const WAREHOUSE_STAFF = 'WAREHOUSE_STAFF';
const DEPT_APPROVER = 'DEPT_APPROVER';
const RMA_TEAM = 'RMA_TEAM';
const RTV_OFFICER = 'RTV_OFFICER';
const AUDITOR = 'AUDITOR';

const OPERATORS = [SYSTEM_ADMIN, WAREHOUSE_MANAGER, WAREHOUSE_SUPERVISOR, WAREHOUSE_STAFF] as const;
const SUPERVISORS = [SYSTEM_ADMIN, WAREHOUSE_MANAGER, WAREHOUSE_SUPERVISOR] as const;
const APPROVERS = [SYSTEM_ADMIN, WAREHOUSE_MANAGER, DEPT_APPROVER] as const;

/** The subset of the backend ACCESS table the mobile app gates on. */
export const ACCESS = {
  receiving: { permissions: ['receiving.manage'], legacyRoles: OPERATORS },
  putaway: { permissions: ['putaway.manage'], legacyRoles: OPERATORS },
  fulfillment: { permissions: ['fulfillment.manage'], legacyRoles: OPERATORS },
  stockCreate: { permissions: ['inventory.create'], legacyRoles: OPERATORS },
  stockStatus: { permissions: ['inventory.adjust'], legacyRoles: OPERATORS },
  stockRelocate: { permissions: ['inventory.transfer'], legacyRoles: SUPERVISORS },
  transfer: { permissions: ['inventory.transfer'], legacyRoles: OPERATORS },
  adjustment: { permissions: ['inventory.adjust'], legacyRoles: SUPERVISORS },
  cycleCount: { permissions: ['inventory.adjust', 'putaway.manage'], legacyRoles: OPERATORS },
  cycleCountApprove: { permissions: ['inventory.adjust'], legacyRoles: SUPERVISORS },
  doa: { permissions: ['rtv.manage'], legacyRoles: [SYSTEM_ADMIN, WAREHOUSE_MANAGER, RTV_OFFICER, RMA_TEAM] },
  rtv: { permissions: ['rtv.manage'], legacyRoles: [SYSTEM_ADMIN, WAREHOUSE_MANAGER, RTV_OFFICER] },
  approvalDecide: { permissions: ['request.approve'], legacyRoles: APPROVERS },
  relocationRead: {
    permissions: ['relocation.request', 'relocation.approve', 'inventory.read'],
    legacyRoles: [...OPERATORS, AUDITOR],
  },
  relocationRequest: { permissions: ['relocation.request'], legacyRoles: OPERATORS },
} satisfies Record<string, AccessRule>;

export type AccessKey = keyof typeof ACCESS;
