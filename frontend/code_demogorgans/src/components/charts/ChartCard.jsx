/** Titled panel for a chart with an optional legend/notes slot and an accessible data-table fallback. */
export function ChartCard({ title, subtitle, badge, children, footer }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4" aria-label={title}>
      <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[#11261F]">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        {badge && <div className="flex flex-wrap gap-1.5">{badge}</div>}
      </header>
      {children}
      {footer && <div className="mt-3">{footer}</div>}
    </section>
  );
}

/** columns: [{ key, header, format?(value,row) }] — collapsed by default; helps screen-reader and small-screen users. */
export function ChartDataTable({ caption, columns, rows }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer rounded text-xs font-medium text-[#059669] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]">
        View chart data as a table
      </summary>
      <div className="mt-2 max-h-64 overflow-auto rounded border border-slate-200">
        <table className="min-w-full text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-slate-50">
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" className="px-2 py-1.5 text-left font-semibold text-slate-600">
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, i) => (
              <tr key={i}>
                {columns.map((c) => (
                  <td key={c.key} className="whitespace-nowrap px-2 py-1 text-slate-700">
                    {c.format ? c.format(row[c.key], row) : row[c.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export default ChartCard;