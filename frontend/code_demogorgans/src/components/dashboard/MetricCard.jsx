import { AlertTriangle, Clock, Minus } from 'lucide-react';

/**
 * Data provenance — every figure on the dashboard carries one of these so a
 * demonstration value can never be mistaken for a real measurement.
 *
 *  measured  – reported by a meter or charger through the backend
 *  simulated – demonstration data generated in the frontend (NOT real)
 *  forecast  – a prediction of a future value
 *  derived   – calculated in the UI from other displayed values
 */
export const PROVENANCE = {
  measured: {
    label: 'Measured',
    title: 'Reported by a meter or charger via the backend',
    cls: 'bg-[#059669]/10 text-[#1b5bc0] ring-[#059669]/30',
  },
  simulated: {
    label: 'Demo',
    title: 'Demonstration value — not a real measurement',
    cls: 'bg-[#F4A340]/15 text-[#8a4f08] ring-[#F4A340]/50',
  },
  forecast: {
    label: 'Forecast',
    title: 'Predicted value, not an observation',
    cls: 'bg-[#10B981]/12 text-[#0b7287] ring-[#10B981]/40',
  },
  derived: {
    label: 'Derived',
    title: 'Calculated in the interface from other values shown',
    cls: 'bg-[#11261F]/6 text-[#11261F]/75 ring-[#11261F]/20',
  },
};

export function ProvenanceTag({ kind }) {
  const meta = PROVENANCE[kind];
  if (!meta) return null;
  return (
    <span
      title={meta.title}
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset ${meta.cls}`}
    >
      {meta.label}
    </span>
  );
}

const STATUS_STYLES = {
  ok: 'border-[#11261F]/10',
  warning: 'border-[#11261F]/10 border-l-4 border-l-[#F4A340]',
  critical: 'border-[#11261F]/10 border-l-4 border-l-[#EF4444]',
  stale: 'border-dashed border-[#11261F]/25',
  unavailable: 'border-dashed border-[#11261F]/25',
};

/**
 * Compact KPI tile.
 *
 * @param {string}  label
 * @param {string|null} value   Pre-formatted value; null/undefined => unavailable
 * @param {string}  [unit]
 * @param {'measured'|'simulated'|'forecast'|'derived'} provenance
 * @param {'ok'|'warning'|'critical'|'stale'|'unavailable'} [status]
 * @param {string}  [hint]      Small supporting line
 * @param {number}  [progress]  0–100, renders a thin bar (e.g. utilisation)
 * @param {React.ComponentType} [icon]
 */
export default function MetricCard({
  label,
  value,
  unit,
  provenance,
  status = 'ok',
  hint,
  progress,
  icon: Icon,
}) {
  const unavailable = status === 'unavailable' || value === null || value === undefined;
  const effectiveStatus = unavailable ? 'unavailable' : status;
  const barColor =
    effectiveStatus === 'critical' ? '#EF4444' : effectiveStatus === 'warning' ? '#F4A340' : '#059669';

  return (
    <article
      className={`rounded-xl border bg-white p-3.5 ${STATUS_STYLES[effectiveStatus]}`}
      aria-label={label}
    >
      <header className="flex items-start justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-medium leading-tight text-[#11261F]/70">
          {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />}
          {label}
        </h3>
        <ProvenanceTag kind={provenance} />
      </header>

      <p
        className={`mt-2 flex items-baseline gap-1 ${
          effectiveStatus === 'stale' ? 'text-[#11261F]/55' : 'text-[#11261F]'
        }`}
      >
        {unavailable ? (
          <>
            <Minus className="h-5 w-5 self-center text-[#11261F]/35" aria-hidden="true" />
            <span className="sr-only">Unavailable</span>
          </>
        ) : (
          <>
            <span className="text-xl font-semibold tabular-nums">{value}</span>
            {unit && <span className="text-xs font-medium text-[#11261F]/60">{unit}</span>}
          </>
        )}
      </p>

      {typeof progress === 'number' && !unavailable && (
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#11261F]/8"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          aria-label={`${label} ${Math.round(progress)} percent`}
        >
          <div
            className="h-full rounded-full"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%`, background: barColor }}
          />
        </div>
      )}

      <p className="mt-1.5 flex items-center gap-1 text-[11px] leading-snug text-[#11261F]/60">
        {unavailable ? (
          <>
            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
            Unavailable — no current data
          </>
        ) : effectiveStatus === 'stale' ? (
          <>
            <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
            Stale — last received value
          </>
        ) : (
          hint
        )}
      </p>
    </article>
  );
}