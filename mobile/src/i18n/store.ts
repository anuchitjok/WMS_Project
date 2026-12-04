import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { DEFAULT_LOCALE, isLocale, type Locale } from './config';

// Language preference, stored on the device.
//
// `locale` is the language on screen. It survives logout, so the login screen
// opens in the language last used on this handset — which matters when a device
// is shared across a shift. `byUser` remembers each user's own choice, so it
// comes back on their next login even if the previous shift used another one.
//
// SecureStore rather than AsyncStorage only because the app already depends on
// it; nothing here is secret. Reads and writes are async, so `loadLocale()` runs
// once at boot and the rest of the app reads the value synchronously.

const KEY = 'wms_locale';

interface Persisted {
  locale: Locale;
  byUser: Record<string, Locale>;
}

interface LocaleState extends Persisted {
  loaded: boolean;
  /** True when someone picked a language on the login screen this session. */
  pickedBeforeLogin: boolean;
  loadLocale: () => Promise<void>;
  setLocale: (locale: Locale, userId?: string | null) => void;
  /** Call right after a successful login. */
  applyForUser: (userId: string) => void;
}

export const useLocaleStore = create<LocaleState>((set, get) => ({
  locale: DEFAULT_LOCALE,
  byUser: {},
  loaded: false,
  pickedBeforeLogin: false,

  loadLocale: async () => {
    try {
      const raw = await SecureStore.getItemAsync(KEY);
      const p = raw ? (JSON.parse(raw) as Partial<Persisted>) : {};
      const byUser: Record<string, Locale> = {};
      for (const [k, v] of Object.entries(p.byUser ?? {})) if (isLocale(v)) byUser[k] = v;
      set({ locale: isLocale(p.locale) ? p.locale : DEFAULT_LOCALE, byUser, loaded: true });
    } catch {
      // A corrupt store must never keep the app from starting: fall back to English.
      set({ locale: DEFAULT_LOCALE, byUser: {}, loaded: true });
    }
  },

  setLocale: (locale, userId) => {
    if (!isLocale(locale)) return;
    const byUser = userId ? { ...get().byUser, [userId]: locale } : get().byUser;
    set({ locale, byUser, pickedBeforeLogin: userId ? get().pickedBeforeLogin : true });
    void persist({ locale, byUser });
  },

  applyForUser: (userId) => {
    const { byUser, locale, pickedBeforeLogin } = get();
    const saved = byUser[userId];
    // A choice made on the login screen wins and becomes that user's preference.
    const next = pickedBeforeLogin || !isLocale(saved) ? locale : saved;
    const nextByUser = { ...byUser, [userId]: next };
    set({ locale: next, byUser: nextByUser, pickedBeforeLogin: false });
    void persist({ locale: next, byUser: nextByUser });
  },
}));

async function persist(p: Persisted) {
  try {
    await SecureStore.setItemAsync(KEY, JSON.stringify(p));
  } catch {
    // The language is already live in memory; losing the preference is not fatal.
  }
}

/** Current locale outside React (services, event handlers). */
export function currentLocale(): Locale {
  return useLocaleStore.getState().locale;
}
