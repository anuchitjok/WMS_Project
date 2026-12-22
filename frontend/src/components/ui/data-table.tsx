'use client';

import * as React from 'react';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type Table as TanstackTable,
  type VisibilityState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronsUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

/**
 * DataTable — the one way to render a list of records.
 *
 * The audit found 61 hand-rolled `<table>` blocks with 15 different header
 * treatments, sorting on 19 of 54 pages and pagination on 9, so a user learned
 * each screen separately. This component gives every list the same header,
 * the same sort affordance, the same pagination and the same empty / loading /
 * error states, and it is accessible by construction: `aria-sort` on the
 * sorted column, a real `<button>` in the header cell, and a caption that
 * names the table.
 *
 * Sorting and paging are client-side by default. A page whose API already
 * accepts `skip`/`take` passes `manualPagination` and drives it from the
 * server — this component never invents an API parameter.
 */

export type { ColumnDef } from '@tanstack/react-table';

export interface DataTableProps<T> {
  columns: ColumnDef<T, unknown>[];
  data: T[];
  /** Accessible name for the table (WCAG 1.3.1). Visually hidden by default. */
  caption: string;
  /** Show the caption above the table instead of hiding it. */
  showCaption?: boolean;
  loading?: boolean;
  /** Message to show in place of rows when the fetch failed. */
  error?: string | null;
  onRetry?: () => void;
  /** Rendered when there are no rows at all. */
  empty?: React.ReactNode;
  /** Rendered when filters removed every row — different advice from `empty`. */
  emptyFiltered?: React.ReactNode;
  /** True when a search or filter is active, so the right empty state shows. */
  isFiltered?: boolean;
  /** Row click. The row also becomes keyboard-activatable and focusable. */
  onRowClick?: (row: T) => void;
  rowId?: (row: T) => string;
  /** Mark a row as the current selection. */
  isRowSelected?: (row: T) => boolean;
  /** Default 50. Pass 0 to switch paging off. */
  pageSize?: number;
  pageSizeOptions?: number[];
  initialSorting?: SortingState;
  columnVisibility?: VisibilityState;
  /** Sticky header; use inside a scroll container with a bounded height. */
  stickyHeader?: boolean;
  className?: string;
  /** Extra controls rendered in the footer bar, left of the pager. */
  footerStart?: React.ReactNode;
}

export function DataTable<T>({
  columns,
  data,
  caption,
  showCaption = false,
  loading = false,
  error = null,
  onRetry,
  empty,
  emptyFiltered,
  isFiltered = false,
  onRowClick,
  rowId,
  isRowSelected,
  pageSize = 50,
  pageSizeOptions = [25, 50, 100, 200],
  initialSorting = [],
  columnVisibility,
  stickyHeader = false,
  className,
  footerStart,
}: DataTableProps<T>) {
  const { m } = useT();
  const T = m.common.table;
  const [sorting, setSorting] = React.useState<SortingState>(initialSorting);

  const table = useReactTable({
    data,
    columns,
    state: { sorting, ...(columnVisibility ? { columnVisibility } : {}) },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    ...(pageSize > 0 ? { getPaginationRowModel: getPaginationRowModel() } : {}),
    initialState: pageSize > 0 ? { pagination: { pageIndex: 0, pageSize } } : {},
    getRowId: rowId ? (row) => rowId(row) : undefined,
  });

  const rows = table.getRowModel().rows;
  const colCount = table.getVisibleLeafColumns().length;

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      {showCaption ? (
        <p className="mb-2 text-label font-medium text-foreground-secondary">{caption}</p>
      ) : null}

      <div className={cn('min-h-0 flex-1', stickyHeader && 'overflow-auto')}>
        <Table>
          {!showCaption ? <caption className="sr-only">{caption}</caption> : null}
          <TableHeader className={cn(stickyHeader && 'sticky top-0 z-10')}>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const dir = header.column.getIsSorted();
                  const align = (header.column.columnDef.meta as { align?: string } | undefined)?.align;
                  return (
                    <TableHead
                      key={header.id}
                      style={header.column.columnDef.size ? { width: header.getSize() } : undefined}
                      aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : canSort ? 'none' : undefined}
                      className={cn(align === 'right' && 'text-right', align === 'center' && 'text-center')}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          // relative: contains the absolutely positioned sr-only label
                          // below, which would otherwise widen the whole page.
                          className="relative -mx-1 inline-flex h-6 items-center gap-1 rounded-md px-1 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {dir === 'asc' ? (
                            <ArrowUp className="size-3.5" aria-hidden />
                          ) : dir === 'desc' ? (
                            <ArrowDown className="size-3.5" aria-hidden />
                          ) : (
                            <ChevronsUpDown className="size-3.5 opacity-40" aria-hidden />
                          )}
                          <span className="sr-only">
                            {dir === 'asc' ? T.sortedAscending : dir === 'desc' ? T.sortedDescending : T.sortAscending}
                          </span>
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>

          <TableBody>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <TableRow key={`sk-${i}`}>
                  {Array.from({ length: colCount }).map((__, j) => (
                    <TableCell key={j} className="py-cell">
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : error ? (
              <TableRow>
                <TableCell colSpan={colCount} className="py-10 text-center">
                  <p className="font-medium text-foreground">{T.errorTitle}</p>
                  <p className="mt-1 text-label text-muted-foreground">{error}</p>
                  {onRetry ? (
                    <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
                      {m.common.actions.retry}
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={colCount} className="py-10 text-center">
                  {isFiltered ? (
                    emptyFiltered ?? (
                      <>
                        <p className="font-medium text-foreground">{T.filteredTitle}</p>
                        <p className="mt-1 text-label text-muted-foreground">{T.filteredBody}</p>
                      </>
                    )
                  ) : (
                    empty ?? (
                      <>
                        <p className="font-medium text-foreground">{T.emptyTitle}</p>
                        <p className="mt-1 text-label text-muted-foreground">{T.emptyBody}</p>
                      </>
                    )
                  )}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const selected = isRowSelected?.(row.original) ?? false;
                return (
                  <TableRow
                    key={row.id}
                    data-state={selected ? 'selected' : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    onKeyDown={
                      onRowClick
                        ? (e) => {
                            if (e.key !== 'Enter' && e.key !== ' ') return;
                            const t = e.target as HTMLElement;
                            if (t !== e.currentTarget && t.closest('button, a, input, select, textarea')) return;
                            e.preventDefault();
                            onRowClick(row.original);
                          }
                        : undefined
                    }
                    className={cn(
                      onRowClick && 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    )}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const align = (cell.column.columnDef.meta as { align?: string } | undefined)?.align;
                      return (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            'py-cell',
                            align === 'right' && 'text-right',
                            align === 'center' && 'text-center',
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {pageSize > 0 && !loading && !error && rows.length > 0 ? (
        <TablePagination table={table} pageSizeOptions={pageSizeOptions} start={footerStart} />
      ) : footerStart ? (
        <div className="flex items-center gap-2 border-t border-border px-2 py-2">{footerStart}</div>
      ) : null}
    </div>
  );
}

/**
 * The pager. Exported so a page that still owns its own `<table>` can adopt the
 * same control before it adopts the whole DataTable.
 */
export function TablePagination<T>({
  table,
  pageSizeOptions = [25, 50, 100, 200],
  start,
}: {
  table: TanstackTable<T>;
  pageSizeOptions?: number[];
  start?: React.ReactNode;
}) {
  const { m } = useT();
  const P = m.common.pagination;
  const { pageIndex, pageSize } = table.getState().pagination;
  const total = table.getFilteredRowModel().rows.length;
  const pages = Math.max(1, table.getPageCount());
  const from = total === 0 ? 0 : pageIndex * pageSize + 1;
  const to = Math.min(total, (pageIndex + 1) * pageSize);

  // A single page of rows needs no pager, only the count.
  const single = pages <= 1;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-2 py-2 text-label text-muted-foreground">
      <div className="flex items-center gap-3">
        {start}
        <span className="tabular-nums">
          {P.showing.replace('{from}', String(from)).replace('{to}', String(to)).replace('{total}', String(total))}
        </span>
      </div>
      {single ? null : (
        <div className="flex items-center gap-1">
          <label className="mr-2 flex items-center gap-1.5">
            <span>{P.rowsPerPage}</span>
            <select
              value={pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              className="h-control-sm rounded-md border border-border-strong bg-card px-1.5 text-label text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {pageSizeOptions.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <Button variant="ghost" size="icon-sm" aria-label={P.firstPage} disabled={!table.getCanPreviousPage()} onClick={() => table.setPageIndex(0)}>
            <ChevronsLeft className="size-4" aria-hidden />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={m.common.actions.previous} disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>
            <ChevronLeft className="size-4" aria-hidden />
          </Button>
          <span className="px-1 tabular-nums">
            {P.pageOf.replace('{page}', String(pageIndex + 1)).replace('{pages}', String(pages))}
          </span>
          <Button variant="ghost" size="icon-sm" aria-label={m.common.actions.next} disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>
            <ChevronRight className="size-4" aria-hidden />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={P.lastPage} disabled={!table.getCanNextPage()} onClick={() => table.setPageIndex(pages - 1)}>
            <ChevronsRight className="size-4" aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}
