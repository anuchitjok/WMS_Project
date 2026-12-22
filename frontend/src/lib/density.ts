'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';

/**
 * Interface density.
 *
 * A warehouse runs on two very different screens: a supervisor comparing 200
 * rows on a desktop wants every row they can get, and an operator on a tablet
 * with gloves needs 44px targets. One fixed row height cannot serve both, so
 * the control and row measurements are CSS variables (globals.css §Density)
 * and this picks which set is in force.
 *
 * `auto` is the honest default: it leaves no attribute on <html>, which lets
 * the `@media (pointer: coarse)` rule choose comfortable on touch and the
 * `:root` values apply everywhere else.
 */
export type Density = 'auto' | 'compact' | 'standard' | 'comfortable';

export const DENSITIES: Density[] = ['auto', 'compact', 'standard', 'comfortable'];

const KEY = 'wms.density';
const listeners = new Set<() => void>();
let current: Density = 'auto';

function read(): Density {
  try {
    const v = window.localStorage.getItem(KEY);
    return v && (DENSITIES as string[]).includes(v) ? (v as Density) : 'auto';
  } catch {
    return 'auto';
  }
}

/** Writes the attribute <html> is styled by. `auto` removes it on purpose. */
function apply(d: Density) {
  const el = document.documentElement;
  if (d === 'auto') el.removeAttribute('data-density');
  else el.setAttribute('data-density', d);
}

export function setDensity(d: Density) {
  current = d;
  try { window.localStorage.setItem(KEY, d); } catch { /* private mode */ }
  apply(d);
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export function useDensity(): [Density, (d: Density) => void] {
  const value = useSyncExternalStore(subscribe, () => current, () => 'auto' as Density);
  const set = useCallback((d: Density) => setDensity(d), []);
  return [value, set];
}

/**
 * Reads the stored choice once, after hydration, and puts it on <html>.
 * Mounted in the dashboard shell. Reading in an effect rather than during
 * render keeps the server and client markup identical.
 */
export function useApplyStoredDensity() {
  useEffect(() => {
    current = read();
    apply(current);
    listeners.forEach((l) => l());
  }, []);
}
