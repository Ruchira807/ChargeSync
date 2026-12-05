export default function PageHeader({ title, description, actions }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-lg font-semibold text-[#11261F]">{title}</h2>
        {description && <p className="mt-0.5 max-w-2xl text-sm text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const TONE = {
  default: 'text-[#11261F]',
  success: 'text-[#13805F]',
  warning: 'text-[#B76E12]',
  danger: 'text-[#D63A4C]',
};

/** Compact summary strip (kept small on purpose: no oversized KPI cards). */
export function StatStrip({ items }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="bg-white px-3 py-2">
          <dt className="text-xs text-slate-500">{item.label}</dt>
          <dd className={`text-base font-semibold ${TONE[item.tone] ?? TONE.default}`}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}