import { create } from 'zustand';
import { ACCESS, hasAccess, type AccessKey } from '../lib/access';
import type { AuthPermissions, User } from '../types';

interface AuthState {
  user: User | null;
  /** Live authorisation from GET /api/auth/permissions; null until loaded. */
  auth: AuthPermissions | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setSession: (user: User | null, auth?: AuthPermissions | null) => void;
  setLoading: (loading: boolean) => void;
  logout: () => void;
  /**
   * Whether the signed-in user may perform an operation, decided the same way
   * the backend decides it (see src/lib/access.ts). The backend still guards
   * every write — this only keeps the UI from offering what will 403.
   */
  can: (key: AccessKey) => boolean;
  /** Warehouses the user is scoped to; empty means unscoped (all). */
  warehouseIds: () => string[];
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  auth: null,
  isAuthenticated: false,
  isLoading: true,
  setSession: (user, auth = null) =>
    set((s) => ({
      user,
      // An explicit null clears; omitting the argument keeps what is loaded.
      auth: auth ?? (user ? s.auth : null),
      isAuthenticated: !!user,
      isLoading: false,
    })),
  setLoading: (isLoading) => set({ isLoading }),
  logout: () => set({ user: null, auth: null, isAuthenticated: false, isLoading: false }),
  can: (key) => {
    const auth = get().auth;
    // Permissions not loaded yet: offer nothing rather than guess.
    if (!auth) return false;
    return hasAccess(
      {
        role: auth.role,
        roleKey: auth.roleKey,
        permissions: auth.permissions,
        rbacAssigned: auth.rbacAssigned,
      },
      ACCESS[key],
    );
  },
  warehouseIds: () => get().auth?.warehouseIds ?? [],
}));
