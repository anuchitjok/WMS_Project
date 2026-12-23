import * as SecureStore from 'expo-secure-store';

const DEVICE_KEY = 'wms_device_id';
let cached: string | null = null;

/** A random id that is not derived from anything about the device or its user. */
function random(prefix: string): string {
  const bytes = globalThis.crypto?.getRandomValues?.(new Uint8Array(12));
  const hex = bytes
    ? Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    : Math.random().toString(16).slice(2) + Date.now().toString(16);
  return `${prefix}-${hex}`;
}

/**
 * A stable id for this install, kept in the secure store.
 *
 * The backend writes it onto every ScanEvent (`deviceId`), which is how a
 * warehouse works out which handheld produced a scan. It is generated, never
 * read off the hardware: no IMEI, no MAC, nothing that identifies the person.
 */
export async function deviceId(): Promise<string> {
  if (cached) return cached;
  const existing = await SecureStore.getItemAsync(DEVICE_KEY);
  if (existing) {
    cached = existing;
    return existing;
  }
  const fresh = random('dev');
  await SecureStore.setItemAsync(DEVICE_KEY, fresh);
  cached = fresh;
  return fresh;
}

/**
 * The idempotency key for one scan.
 *
 * ScanEvent.clientScanId is unique on the server: replaying a scan with the
 * same id returns the original outcome with `duplicate: true` instead of
 * applying it twice. One id per scan the worker makes — never per retry, or
 * the retry would count as a new scan.
 */
export function newClientScanId(): string {
  return random('scan');
}
