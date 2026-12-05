import { useCallback, useRef, useState } from 'react';
import { RotateCcw, Search, X } from 'lucide-react';

/** Shared filter state so every operations page behaves the same way. */
export function useTableFilters(initialFilters = {}) {
  const initialRef = useRef(initialFilters);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(initialFilters);

  const setFilter = useCallback((key, value) => setFilters((f) => ({ ...f, [key]: value })), []);
  const reset = useCallback(() => {
    setSearch('');
    setFilters(initialRef.current);
  }, []);
  const isFiltered =
    search.trim() !== '' || Object.keys(initialRef.current).some((key) => filters[key] !== initialRef.current[key]);

  return { search, setSearch, filters, setFilter, reset, isFiltered };
}

export function matchesSearch(values, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return values.some((v) => v != null && String(v).toLowerCase().includes(q));
}

/**
 * Props:
 *  search: { value, onChange(value), placeholder, label }
 *  filters: [{ key, label, value, onChange(value), options: [{ value, label }] }]
 *  onReset, isFiltered, resultLabel (e.g. "8 of 11 requests"), children (extra controls)
 */
export default function TableFilters({ search, filters = [], onReset, isFiltered, resultLabel, children }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3" role="search">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        {search && (
          <div className="min-w-0 flex-1">
            <label htmlFor="table-search" className="mb-1 block text-xs font-medium text-slate-600">
              {search.label ?? 'Search'}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                id="table-search"
                type="search"
                value={search.value}
                onChange={(e) => search.onChange(e.target.value)}
                placeholder={search.placeholder ?? 'Search…'}
                autoComplete="off"
                className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-9 text-sm text-[#11261F] placeholder:text-slate-400 focus:outline-none focus-visible:border-[#059669] focus-visible:ring-2 focus-visible:ring-[#059669]/40"
              />
              {search.value && (
                <button
                  type="button"
                  onClick={() => search.onChange('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {filters.map((filter) => (
          <div key={filter.key} className="sm:w-48">
            <label htmlFor={`filter-${filter.key}`} className="mb-1 block text-xs font-medium text-slate-600">
              {filter.label}
            </label>
            <select
              id={`filter-${filter.key}`}
              value={filter.value}
              onChange={(e) => filter.onChange(e.target.value)}
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#11261F] focus:outline-none focus-visible:border-[#059669] focus-visible:ring-2 focus-visible:ring-[#059669]/40"
            >
              {filter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        ))}

        {children}

        {onReset && (
          <button
            type="button"
            onClick={onReset}
            disabled={!isFiltered}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-[#059669] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset
          </button>
        )}
      </div>
      {resultLabel && (
        <p className="mt-2 text-xs text-slate-500" aria-live="polite">
          {resultLabel}
        </p>
      )}
    </div>
  );
}
