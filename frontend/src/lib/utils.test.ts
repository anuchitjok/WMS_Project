import { describe, expect, test } from 'vitest';
import { cn, hasUnsavedChanges } from './utils';

/**
 * These are regression tests for a bug that shipped.
 *
 * tailwind-merge decides which of two classes wins by looking up the group each
 * belongs to. It does not know about utilities this project defines in
 * globals.css, and its fallback for an unrecognised `text-*` is "this is a
 * colour". So `text-label` — a font size — was treated as a colour, displaced
 * the real colour next to it, and the dashboard's "Try again" button rendered
 * slate text on green at 3.56:1 instead of white at 5.02:1.
 *
 * The fix is the extendTailwindMerge config in utils.ts. Delete it and the
 * first test here fails.
 */
describe('cn: project utilities tailwind-merge has to be taught', () => {
  test('a custom font size does not eat the colour beside it', () => {
    const out = cn('text-primary-foreground', 'text-label');
    expect(out).toContain('text-primary-foreground');
    expect(out).toContain('text-label');
  });

  test('order does not matter either way round', () => {
    const out = cn('text-label', 'text-primary-foreground');
    expect(out).toContain('text-primary-foreground');
    expect(out).toContain('text-label');
  });

  test('two font sizes still collapse to the last one', () => {
    expect(cn('text-label', 'text-body')).toBe('text-body');
    expect(cn('text-body', 'text-label')).toBe('text-label');
  });

  test('a density height displaces a plain height, and vice versa', () => {
    expect(cn('h-10', 'h-control')).toBe('h-control');
    expect(cn('h-control', 'h-10')).toBe('h-10');
    expect(cn('h-control', 'h-control-sm')).toBe('h-control-sm');
  });

  test('the density cell padding displaces a plain py', () => {
    expect(cn('py-2', 'py-cell')).toBe('py-cell');
    expect(cn('py-cell', 'py-2')).toBe('py-2');
  });

  test('ordinary tailwind merging is left intact', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4');
    expect(cn('text-red-500', 'text-blue-500')).toBe('text-blue-500');
    expect(cn('bg-white', 'px-2')).toBe('bg-white px-2');
  });

  test('conditional and falsy inputs behave like clsx', () => {
    expect(cn('a', false && 'b', null, undefined, 'c')).toBe('a c');
    expect(cn(['a', 'b'], { c: true, d: false })).toBe('a b c');
    expect(cn()).toBe('');
  });
});

describe('hasUnsavedChanges', () => {
  test('equal shapes are not dirty', () => {
    expect(hasUnsavedChanges({ a: 1, b: 'x' }, { a: 1, b: 'x' })).toBe(false);
  });

  test('a changed value is dirty', () => {
    expect(hasUnsavedChanges({ a: 1 }, { a: 2 })).toBe(true);
  });

  test('a blank string and undefined are different, which is what forms need', () => {
    expect(hasUnsavedChanges({ a: '' }, { a: undefined })).toBe(true);
  });

  test('nested objects are compared by value', () => {
    expect(hasUnsavedChanges({ a: { b: [1, 2] } }, { a: { b: [1, 2] } })).toBe(false);
    expect(hasUnsavedChanges({ a: { b: [1, 2] } }, { a: { b: [2, 1] } })).toBe(true);
  });
});
