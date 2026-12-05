import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import Button from '../common/Button';
import EmptyState from '../common/EmptyState';

/**
 * Reusable, responsive data table.
 *
 * columns: [{
 *   key, header, render?(row), sortable?, sortValue?(row), align?: 'left'|'right',
 *   mobilePrimary?  // shown as the card heading on small screens
 *   isActions?      // action buttons; shown at the bottom of the card on small screens
 *   hideOnMobile?, mobileLabel?
 * }]
 * Props: rows, columns, getRowId, caption, loading, error, onRetry,
 *        isFiltered, emptyState: { icon, title, description, action },
 *        defaultSort: { key, direction }, pageSize
 * Tables are shown from md up; below that each row becomes a labelled card.
 */
const PAGE_SIZES = [10, 25, 50];

function sortValueOf(column, row) {
  const value = column.sortValue ? column.sortValue(row) : row[column.key];
  return value === undefined || value === '' ? null : value;
}

function compareValues(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a < b ? -1 : a > b ? 1 : 0;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

export default function DataTable({
  rows,
  columns,
  getRowId,
  caption,
  loading = false,
  error = null,
  onRetry,
  isFiltered = false,
  emptyState = {},
  defaultSort = null,
  pageSize: initialPageSize = 10,
}) {
  const [sort, setSort] = useState(defaultSort ?? { key: null, direction: 'asc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const sorted = useMemo(() => {
    const column = columns.find((c) => c.key === sort.key);
    if (!column) return rows;
    const dir = sort.direction === 'desc' ? -1 : 1;
    return [...rows].sort((r1, r2) => {
      const a = sortValueOf(column, r1);
      const b = sortValueOf(column, r2);
      if (a === null && b === null) return 0;
      if (a === null) return 1; // empty values always last
      if (b === null) return -1;
      return compareValues(a, b) * dir;
    });
  }, [rows, columns, sort]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const pageRows = sorted.slice(start, start + pageSize);

  const toggleSort = (key) =>
    setSort((s) => (s.key === key ? { key, direction: s.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' }));

  const hasData = rows.length > 0;
  const refreshing = loading && hasData;

  if (error && !hasData) {
    return (
      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-6 text-center">
        <AlertTriangle className="mx-auto h-6 w-6 text-[#EF4444]" aria-hidden="true" />
        <p className="mt-2 text-sm font-semibold text-red-900">Could not load data</p>
        <p className="mt-1 text-sm text-red-800">{error.message || 'The service did not respond. Try again.'}</p>
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry} className="mt-3">
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Retry
          </Button>
        )}
      </div>
    );
  }

  if (loading && !hasData) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4" role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Loading records…</span>
        <div className="space-y-3" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
          ))}
        </div>
      </div>
    );
  }

  if (!hasData) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white">
        <EmptyState
          icon={emptyState.icon}
          title={isFiltered ? 'No matching records' : emptyState.title ?? 'Nothing here yet'}
          description={
            isFiltered ? 'Try changing or resetting the search and filters.' : emptyState.description ?? 'Records will appear here once they exist.'
          }
          action={isFiltered ? undefined : emptyState.action}
        />
      </div>
    );
  }

  const primaryCols = columns.filter((c) => c.mobilePrimary);
  const actionCols = columns.filter((c) => c.isActions);
  const detailCols = columns.filter((c) => !c.mobilePrimary && !c.isActions && !c.hideOnMobile);

  return (
    <div className="rounded-lg border border-slate-200 bg-white" aria-busy={refreshing}>
      {error && (
        <div role="alert" className="flex items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-900">
          <span>Could not refresh data. Showing the last loaded records.</span>
          {onRetry && (
            <button type="button" onClick={onRetry} className="font-medium underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]">
              Retry
            </button>
          )}
        </div>
      )}
      {refreshing && (
        <p role="status" className="border-b border-slate-100 px-4 py-1.5 text-xs text-slate-500">
          Refreshing…
        </p>
      )}

      {/* Desktop / tablet table */}
      <div className={`hidden overflow-x-auto md:block ${refreshing ? 'opacity-70' : ''}`}>
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-slate-50">
            <tr>
              {columns.map((column) => {
                const active = sort.key === column.key;
                const ariaSort = active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : column.sortable ? 'none' : undefined;
                const SortIcon = !active ? ArrowUpDown : sort.direction === 'asc' ? ArrowUp : ArrowDown;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={ariaSort}
                    className={`whitespace-nowrap px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-600 ${
                      column.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    {column.sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column.key)}
                        className="inline-flex items-center gap-1 rounded uppercase tracking-wide hover:text-[#11261F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]"
                      >
                        {column.header}
                        <SortIcon className={`h-3.5 w-3.5 ${active ? 'text-[#059669]' : 'text-slate-400'}`} aria-hidden="true" />
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageRows.map((row) => (
              <tr key={getRowId(row)} className="align-top hover:bg-slate-50/70">
                {columns.map((column) => (
                  <td key={column.key} className={`px-3 py-3 text-slate-700 ${column.align === 'right' ? 'text-right' : ''}`}>
                    {column.render ? column.render(row) : row[column.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <ul className={`divide-y divide-slate-100 md:hidden ${refreshing ? 'opacity-70' : ''}`}>
        {pageRows.map((row) => (
          <li key={getRowId(row)} className="space-y-3 p-4">
            {primaryCols.length > 0 && (
              <div className="space-y-1">{primaryCols.map((c) => <div key={c.key}>{c.render ? c.render(row) : row[c.key]}</div>)}</div>
            )}
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
              {detailCols.map((c) => (
                <div key={c.key} className="min-w-0">
                  <dt className="text-xs text-slate-500">{c.mobileLabel ?? c.header}</dt>
                  <dd className="mt-0.5 text-sm text-slate-700">{c.render ? c.render(row) : row[c.key] ?? '—'}</dd>
                </div>
              ))}
            </dl>
            {actionCols.length > 0 && (
              <div className="flex flex-wrap gap-2">{actionCols.map((c) => <div key={c.key}>{c.render(row)}</div>)}</div>
            )}
          </li>
        ))}
      </ul>

      {/* Pagination */}
      <div className="flex flex-col gap-2 border-t border-slate-200 px-4 py-2.5 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
        <p aria-live="polite">
          Showing {start + 1}–{Math.min(start + pageSize, sorted.length)} of {sorted.length}
        </p>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs">
            Rows
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded border border-slate-300 bg-white px-1.5 py-1 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]"
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <nav aria-label="Table pagination" className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage(currentPage - 1)}
              disabled={currentPage <= 1}
              aria-label="Previous page"
              className="rounded p-1.5 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="px-1 text-xs">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage(currentPage + 1)}
              disabled={currentPage >= totalPages}
              aria-label="Next page"
              className="rounded p-1.5 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </nav>
        </div>
      </div>
    </div>
  );
}