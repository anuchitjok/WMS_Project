import * as SecureStore from 'expo-secure-store';
import { api } from './api';
import type { AuthPermissions, User } from '../types';

export interface LoginResult {
  user: User;
  permissions: AuthPermissions;
  forcePasswordChange: boolean;
}

async function clearTokens() {
  await SecureStore.deleteItemAsync('access_token');
  await SecureStore.deleteItemAsync('refresh_token');
}

export const authService = {
  async login(username: string, password: string): Promise<LoginResult> {
    const { data } = await api.post('/auth/login', { username, password });
    await SecureStore.setItemAsync('access_token', data.accessToken);
    await SecureStore.setItemAsync('refresh_token', data.refreshToken);
    // Login returns a trimmed user; /auth/me and /auth/permissions give the
    // full profile and the effective permissions the UI gates on.
    const [user, permissions] = await Promise.all([
      this.getProfile(),
      this.getPermissions(),
    ]);
    return { user, permissions, forcePasswordChange: !!data.forcePasswordChange };
  },

  async logout(): Promise<void> {
    try {
      // The backend revokes the bearer token of this very call.
      await api.post('/auth/logout', {});
    } catch {
      // A failed revoke must not strand the user in a signed-in UI.
    } finally {
      await clearTokens();
    }
  },

  async getProfile(): Promise<User> {
    const { data } = await api.get('/auth/me');
    return data;
  },

  async getPermissions(): Promise<AuthPermissions> {
    const { data } = await api.get('/auth/permissions');
    return data;
  },

  /** Restore a session on app start, or return null if there is none. */
  async restore(): Promise<{ user: User; permissions: AuthPermissions } | null> {
    const token = await SecureStore.getItemAsync('access_token');
    if (!token) return null;
    try {
      const [user, permissions] = await Promise.all([
        this.getProfile(),
        this.getPermissions(),
      ]);
      return { user, permissions };
    } catch {
      // The refresh interceptor already had its turn; the session is gone.
      await clearTokens();
      return null;
    }
  },

  async getStoredToken(): Promise<string | null> {
    return SecureStore.getItemAsync('access_token');
  },
};
