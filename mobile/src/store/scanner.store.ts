import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';

export interface ScanRecord {
  rawValue: string;
  symbology: string;
  /** Null while a lookup is in flight or when the scan was not sent. */
  result: string | null;
  at: number;
}

/**
 * Scanner preferences.
 *
 * `cooldownMs` is the only one that changes behaviour rather than feedback: a
 * ring-mounted or imager scanner fires several times while the trigger is held,
 * so the same code inside the cooldown is dropped. 0 turns suppression off,
 * which is what someone counting identical units one by one wants.
 */
export interface ScannerPrefs {
  haptics: boolean;
  /** Keep the wedge field focused so a hardware scanner always lands in it. */
  keepFocus: boolean;
  cooldownMs: number;
}

const PREFS_KEY = 'wms_scanner_prefs';
const DEFAULTS: ScannerPrefs = { haptics: true, keepFocus: true, cooldownMs: 1200 };

interface ScannerState {
  prefs: ScannerPrefs;
  prefsLoaded: boolean;
  history: ScanRecord[];
  loadPrefs: () => Promise<void>;
  setPref: <K extends keyof ScannerPrefs>(key: K, value: ScannerPrefs[K]) => void;
  record: (r: ScanRecord) => void;
  /** Update the newest record once the server has answered. */
  settleLast: (result: string) => void;
  clearHistory: () => void;
}

export const useScannerStore = create<ScannerState>((set, get) => ({
  prefs: DEFAULTS,
  prefsLoaded: false,
  history: [],
  loadPrefs: async () => {
    try {
      const raw = await SecureStore.getItemAsync(PREFS_KEY);
      const saved = raw ? (JSON.parse(raw) as Partial<ScannerPrefs>) : {};
      set({ prefs: { ...DEFAULTS, ...saved }, prefsLoaded: true });
    } catch {
      // A corrupt or unreadable store must not keep the scanner from working.
      set({ prefs: DEFAULTS, prefsLoaded: true });
    }
  },
  setPref: (key, value) => {
    const prefs = { ...get().prefs, [key]: value };
    set({ prefs });
    // Fire and forget: the setting is already live in memory.
    void SecureStore.setItemAsync(PREFS_KEY, JSON.stringify(prefs)).catch(() => {});
  },
  record: (r) => set((s) => ({ history: [r, ...s.history].slice(0, 100) })),
  settleLast: (result) =>
    set((s) => (s.history.length ? { history: [{ ...s.history[0], result }, ...s.history.slice(1)] } : s)),
  clearHistory: () => set({ history: [] }),
}));
