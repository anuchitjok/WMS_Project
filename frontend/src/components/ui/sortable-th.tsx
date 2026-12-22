'use client';

import * as React from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n';

export type SortDir = 'asc' | 'desc';
export interface SortState<K extends string = string> {
  key: K | null;
  dir: SortDir;
}

/**
 * Client-side sorting for a hand-rolled `<table>`.
 *
 * Only 2 of the 61 tables in the audit could be sorted at all, and neither
 * showed which column was sorted. This hook plus <SortableTh> gives any table
 * the same affordance and the same `aria-sort` behaviour as <DataTable>,
 * without the table having to be rewritten first.
 *
 * `accessors` maps a column key to the value to compare. A column with no
 * accessor is not sortable.
 */
export function useTableSort<T, K extends string>(
  rows: T[],
  accessors: Partial<Record<K, (row: T) => string | number | null | undefined>>,
  initial: SortState<K> = { key: null, dir: 'asc' },
) {
  const [sort, setSort] = React.useState<SortState<K>>(initial);

  const toggle = React.useCallback((key: K) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
  }, []);

  const sorted = React.useMemo(() => {
    const get = sort.key ? accessors[sort.key] : undefined;
    if (!get) return rows;
    const factor = sort.dir === 'asc' ? 1 : -1;
    // A stable sort on a copy: the caller's array is never mutated.
    return [...rows].sort((a, b) => {
      const av = get(a);
      const bv = get(b);
      // Blanks always sort last, whichever direction the column is in — an
      // empty cell is not "smallest", it is missing.
      if (av == null || av === '') return bv == null || bv === '' ? 0 : 1;
      if (bv == null || bv === '') return -1;
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * factor;
      return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' }) * factor;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort.key, sort.dir]);

  return { sort, toggle, sorted };
}

/**
 * A sortable header cell. Renders a real button, so it is reachable by keyboard
 * and announced as a control, and sets `aria-sort` on the cell itself.
 */
export function SortableTh<K extends string>({
  sortKey,
  sort,
  onSort,
  children,
  align = 'left',
  className,
  ...rest
}: {
  sortKey: K;
  sort: SortState<K>;
  onSort: (key: K) => void;
  align?: 'left' | 'center' | 'right';
} & Omit<React.ComponentProps<'th'>, 'onToggle'>) {
  const { m } = useT();
  const T = m.common.table;
  const active = sort.key === sortKey;
  const dir = active ? sort.dir : null;
  return (
    <th
      aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}
      className={cn(
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        align === 'left' && 'text-left',
        className,
      )}
      {...rest}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          // relative: the sr-only label below is absolutely positioned. Without a
          // positioned ancestor it escapes the table's scroller and widens the page.
          'relative -mx-1 inline-flex h-6 max-w-full items-center gap-1 rounded-md px-1 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          align === 'right' && 'flex-row-reverse',
        )}
      >
        <span className="truncate">{children}</span>
        {dir === 'asc' ? (
          <ArrowUp className="size-3.5 shrink-0 text-primary" aria-hidden />
        ) : dir === 'desc' ? (
          <ArrowDown className="size-3.5 shrink-0 text-primary" aria-hidden />
        ) : (
          <ChevronsUpDown className="size-3.5 shrink-0 opacity-40" aria-hidden />
        )}
        <span className="sr-only">
          {dir === 'asc' ? T.sortedAscending : dir === 'desc' ? T.sortedDescending : T.sortAscending}
        </span>
      </button>
    </th>
  );
}
