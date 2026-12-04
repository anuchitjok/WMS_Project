import { create } from 'zustand';
import type { AuthPermissions, User } from '../types';

interface AuthState {
  user: User | null;
  /** Live permissions from GET /api/auth/permissions; null until loaded. */
  auth: AuthPermissions | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setSession: (user: User | null, auth?: AuthPermissions | null) => void;
  setLoading: (loading: boolean) => void;
  logout: () => void;
  /**
   * Whether the signed-in user holds a permission. The backend is the only
   * authority — this gates what the UI offers so a user is not walked into a
   * screen whose every call will 403.
   */
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  auth: null,
  isAuthenticated: false,
  isLoading: true,
  setSession: (user, auth = null) =>
    set((s) => ({
      user,
      // An explicit null clears, but omitting the argument keeps what is loaded.
      auth: auth ?? (user ? s.auth : null),
      isAuthenticated: !!user,
      isLoading: false,
    })),
  setLoading: (isLoading) => set({ isLoading }),
  logout: () => set({ user: null, auth: null, isAuthenticated: false, isLoading: false }),
  hasPermission: (permission) => {
    const permissions = get().auth?.permissions;
    if (!permissions) return false;
    return permissions.includes('*') || permissions.includes(permission);
  },
  hasAnyPermission: (permissions) => permissions.some((p) => get().hasPermission(p)),
}));
