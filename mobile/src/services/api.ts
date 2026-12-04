import axios from 'axios';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

const API_PORT = 3001;

/**
 * Where the API lives.
 *
 * `localhost` means the phone itself, not the dev machine, so a hardcoded
 * localhost URL can never work on a real device. Order of preference:
 *
 *  1. EXPO_PUBLIC_API_URL — set this to the Render URL for production builds.
 *  2. The LAN address Expo already used to serve this bundle. In Expo Go that
 *     is the dev machine's IP, so the API is reachable at the same host on
 *     port 3001 with no manual configuration.
 *  3. localhost — only correct in a web build or an emulator with a port
 *     forward.
 *
 * The backend mounts everything under the `api` global prefix (see
 * backend/src/main.ts), and listens on 3001; port 3000 is the Next.js frontend.
 */
function resolveBaseUrl(): { url: string; source: string } {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return { url: fromEnv.replace(/\/+$/, ''), source: 'EXPO_PUBLIC_API_URL' };

  // "192.168.1.5:8081" while developing; undefined in a standalone build.
  const hostUri = Constants.expoConfig?.hostUri;
  const devHost = hostUri?.split(':')[0];
  if (devHost && devHost !== 'localhost' && devHost !== '127.0.0.1') {
    return { url: `http://${devHost}:${API_PORT}/api`, source: 'Expo dev host' };
  }

  return { url: `http://localhost:${API_PORT}/api`, source: 'localhost fallback' };
}

const resolved = resolveBaseUrl();
export const BASE_URL = resolved.url;
/** Which of the three rules above produced BASE_URL — shown in Settings. */
export const BASE_URL_SOURCE = resolved.source;

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync('access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/**
 * One refresh at a time: a screen that fires several queries at once would
 * otherwise send one refresh per 401 and spend the refresh token repeatedly.
 */
let refreshing: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = await SecureStore.getItemAsync('refresh_token');
  if (!refreshToken) return null;
  try {
    // A bare axios call, not `api`: the interceptors must not run on this one.
    const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refreshToken });
    if (!data?.accessToken) return null;
    await SecureStore.setItemAsync('access_token', data.accessToken);
    return data.accessToken as string;
  } catch {
    return null;
  }
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status !== 401 || !original || original._retry) {
      return Promise.reject(error);
    }
    original._retry = true;

    refreshing = refreshing ?? refreshAccessToken().finally(() => { refreshing = null; });
    const token = await refreshing;

    if (!token) {
      await SecureStore.deleteItemAsync('access_token');
      await SecureStore.deleteItemAsync('refresh_token');
      return Promise.reject(error);
    }

    original.headers.Authorization = `Bearer ${token}`;
    return api(original);
  }
);
