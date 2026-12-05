import { AlertOctagon, AlertTriangle, BellOff, Info } from 'lucide-react';
import { ProvenanceTag } from './MetricCard';

/**
 * Capacity & operational alerts.
 *
 * `alerts`: [{
 *   id, severity: 'critical' | 'warning' | 'info',
 *   title, detail, at (ms), category, provenance
 * }]
 *
 * Alerts are shown exactly as supplied by the data source — this component
 * never infers or invents a safety state. When the feed is unavailable it says
 * so rather than showing an empty "all clear" list.
 */

const SEVERITY = {
  critical: { label: 'Critical', icon: AlertOctagon, cls: 'text-[#c0293b]', bar: 'border-l-[#EF4444]' },
  warning: { label: 'Warning', icon: AlertTriangle, cls: 'text-[#8a4f08]', bar: 'border-l-[#F4A340]' },
  info: { label: 'Info', icon: Info, cls: 'text-[#1b5bc0]', bar: 'border-l-[#059669]' },
};

const ORDER = { critical: 0, warning: 1, info: 2 };

function ago(at, now) {
  const min = Math.max(0, Math.round((now - at) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  return `${h} h ${min % 60} min ago`;
}

export default function AlertPanel({
  alerts = [],
  now = Date.now(),
  status = 'ok', // 'ok' | 'stale' | 'unavailable'
  className = '',
}) {
  const sorted = [...alerts].sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || b.at - a.at);
  const unavailable = status === 'unavailable';

  return (
    <section
      className={`rounded-xl border border-[#11261F]/10 bg-white p-4 ${className}`}
      aria-label="Capacity alerts"
    >
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#11261F]">Capacity alerts</h2>
        {!unavailable && (
          <span className="rounded-full bg-[#11261F]/6 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#11261F]/80">
            {sorted.length}
          </span>
        )}
      </header>

      {status === 'stale' && !unavailable && (
        <p className="mt-2 rounded-md bg-[#11261F]/5 px-2.5 py-1.5 text-[11px] text-[#11261F]/70">
          Stale data — alerts may have changed since the last update.
        </p>
      )}

      {unavailable ? (
        <div
          className="mt-3 flex min-h-32 items-center justify-center rounded-lg border border-dashed border-[#11261F]/20 px-4 py-6 text-center text-sm text-[#11261F]/60"
          role="status"
        >
          Alert feed unavailable. Absence of alerts below cannot be assumed — check the source.
        </div>
      ) : sorted.length === 0 ? (
        <div
          className="mt-3 flex min-h-32 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#11261F]/20 px-4 py-6 text-center text-sm text-[#11261F]/60"
          role="status"
        >
          <BellOff className="h-5 w-5 text-[#11261F]/40" aria-hidden="true" />
          No alerts in the latest data.
        </div>
      ) : (
        <ul className={`mt-3 space-y-2 ${status === 'stale' ? 'opacity-60' : ''}`}>
          {sorted.map((a) => {
            const meta = SEVERITY[a.severity] || SEVERITY.info;
            const Icon = meta.icon;
            return (
              <li
                key={a.id}
                className={`rounded-lg border border-[#11261F]/10 border-l-4 bg-white p-3 ${meta.bar}`}
              >
                <div className="flex items-start gap-2">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${meta.cls}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#11261F]">
                      <span className={`mr-1.5 text-[11px] font-bold uppercase tracking-wide ${meta.cls}`}>
                        {meta.label}
                      </span>
                      {a.title}
                    </p>
                    {a.detail && <p className="mt-0.5 text-xs leading-relaxed text-[#11261F]/70">{a.detail}</p>}
                    <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#11261F]/55">
                      <span>{ago(a.at, now)}</span>
                      {a.category && <span className="capitalize">· {a.category}</span>}
                      <ProvenanceTag kind={a.provenance} />
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}