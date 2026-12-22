import type { KeyboardEvent } from 'react';

/**
 * Makes a non-button element that carries an onClick operable by keyboard
 * (WCAG 2.1.1). Enter and Space re-dispatch the element's own click, so the
 * existing handler runs unchanged.
 *
 * Prefer a real <button>. This exists for clickable table rows and cards where
 * a button would break the surrounding semantics.
 */
export function keyActivate(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
  // let controls inside the row keep their own keyboard behaviour
  const t = e.target as HTMLElement;
  if (t !== e.currentTarget && t.closest('button, a, input, select, textarea, [role="button"]')) return;
  e.preventDefault();
  e.currentTarget.click();
}
