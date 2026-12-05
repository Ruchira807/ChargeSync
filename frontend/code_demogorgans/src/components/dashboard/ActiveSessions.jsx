import { AlertOctagon, CheckCircle2, Clock3 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ProvenanceTag } from './MetricCard';

/**
 * Active charging sessions + charging session activity chart.
 *
 * `sessions`: [{
 *   id, charger, plate, unit, powerKw, plannedKw, deliveredKwh, requiredKwh,
 *   departureAt (ms), state: 'charging' | 'waiting',
 *   projectedFinishAt (ms|null), marginMin (number|null),
 *   risk: 'ok' | 'tight' | 'at-risk' | 'unknown'
 * }]
 * `activity`: [{ label, count }]  — sessions active per hour
 *
 * Power values are what the backend reports or has scheduled. This component
 * only displays them; it does not control chargers.
 */

const timeFmt = (ms) =>
  new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

const RISK_META = {
  ok: { label: 'On track', icon: CheckCircle2, cls: 'text-[#13805e] bg-[#10B981]/12' },
  tight: { label: 'Tight', icon: Clock3, cls: 'text-[#8a4f08] bg-[#F4A340]/18' },
  'at-risk': { label: 'At risk', icon: AlertOctagon, cls: 'text-[#c0293b] bg-[#EF4444]/12' },
  unknown: { label: 'Unknown', icon: Clock3, cls: 'text-[#11261F]/65 bg-[#11261F]/6' },
};

export function RiskBadge({ risk }) {
  const meta = RISK_META[risk] || RISK_META.unknown;
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.cls}`}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {meta.label}
    </span>
  );
}

function Progress({ delivered, required }) {
  const pct = required > 0 ? Math.min(100, (delivered / required) * 100) : 0;
  return (
    <div className="min-w-[110px]">
      <div
        className="h-1.5 overflow-hidden rounded-full bg-[#11261F]/8"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-label="Energy delivered"
      >
        <div className="h-full rounded-full bg-[#059669]" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-[11px] tabular-nums text-[#11261F]/65">
        {delivered.toFixed(1)} / {required.toFixed(1)} kWh
      </p>
    </div>
  );
}

const stateLabel = (s) => (s.state === 'charging' ? 'Charging' : 'Waiting');

function ActivityTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-[#11261F]/12 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-[#11261F]">{label}</p>
      <p className="text-[#11261F]/80">
        <span className="font-semibold tabular-nums">{payload[0].value}</span> active sessions
      </p>
    </div>
  );
}

export default function ActiveSessions({
  sessions = [],
  activity = [],
  status = 'ok', // 'ok' | 'stale' | 'unavailable'
  provenance = 'simulated',
  className = '',
}) {
  const unavailable = status === 'unavailable';
  const charging = sessions.filter((s) => s.state === 'charging').length;

  return (
    <section
      className={`rounded-xl border border-[#11261F]/10 bg-white p-4 ${className}`}
      aria-label="Active charging sessions"
    >
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-sm font-semibold text-[#11261F]">Active charging sessions</h2>
        <ProvenanceTag kind={provenance} />
      </header>

      {unavailable ? (
        <div
          className="mt-3 flex h-40 items-center justify-center rounded-lg border border-dashed border-[#11261F]/20 px-4 text-center text-sm text-[#11261F]/60"
          role="status"
        >
          Session data is unavailable. The list will return when data is received again.
        </div>
      ) : (
        <div className={status === 'stale' ? 'opacity-60' : ''}>
          {status === 'stale' && (
            <p className="mt-2 rounded-md bg-[#11261F]/5 px-2.5 py-1.5 text-[11px] text-[#11261F]/70">
              Stale data — sessions shown are the last received.
            </p>
          )}

          {/* Session activity chart */}
          <div className="mt-3 rounded-lg bg-[#F8FAFC] p-3">
            <p className="text-xs font-medium text-[#11261F]/75">
              Charging session activity — sessions per hour
            </p>
            <div
              className="mt-2 h-28 sm:h-32"
              role="img"
              aria-label={`Charging session activity over the last ${activity.length} hours. Peak ${Math.max(0, ...activity.map((a) => a.count))} concurrent sessions.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activity} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="#11261F" strokeOpacity={0.08} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#11261F', fontSize: 10, opacity: 0.65 }}
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                    minTickGap={16}
                  />
                  <YAxis
                    tick={{ fill: '#11261F', fontSize: 10, opacity: 0.65 }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                    width={34}
                  />
                  <Tooltip cursor={{ fill: '#11261F', fillOpacity: 0.05 }} content={<ActivityTooltip />} />
                  <Bar dataKey="count" fill="#059669" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <p className="mt-3 text-[11px] text-[#11261F]/65">
            {charging} charging · {sessions.length - charging} waiting · finish estimates use remaining
            energy ÷ current or planned power
          </p>

          {sessions.length === 0 ? (
            <p className="mt-3 rounded-lg border border-dashed border-[#11261F]/20 px-4 py-8 text-center text-sm text-[#11261F]/60">
              No active or waiting sessions in the latest data.
            </p>
          ) : (
            <>
              {/* Desktop / tablet table */}
              <div className="mt-3 hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Active and waiting charging sessions</caption>
                  <thead>
                    <tr className="border-b border-[#11261F]/10 text-[11px] uppercase tracking-wide text-[#11261F]/60">
                      <th scope="col" className="py-2 pr-3 font-semibold">Charger</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Vehicle</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">State</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">Power</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Energy</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Departure</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Est. finish</th>
                      <th scope="col" className="py-2 font-semibold">Deadline</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((s) => (
                      <tr key={s.id} className="border-b border-[#11261F]/6 last:border-0">
                        <td className="py-2.5 pr-3 font-medium text-[#11261F]">{s.charger}</td>
                        <td className="py-2.5 pr-3">
                          <p className="text-[#11261F]">{s.plate}</p>
                          <p className="text-[11px] text-[#11261F]/60">{s.unit}</p>
                        </td>
                        <td className="py-2.5 pr-3 text-[#11261F]/80">{stateLabel(s)}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-[#11261F]">
                          {s.state === 'charging' ? `${s.powerKw.toFixed(1)} kW` : '—'}
                        </td>
                        <td className="py-2.5 pr-3"><Progress delivered={s.deliveredKwh} required={s.requiredKwh} /></td>
                        <td className="py-2.5 pr-3 tabular-nums text-[#11261F]/80">{timeFmt(s.departureAt)}</td>
                        <td className="py-2.5 pr-3 tabular-nums text-[#11261F]/80">
                          {s.projectedFinishAt ? timeFmt(s.projectedFinishAt) : '—'}
                        </td>
                        <td className="py-2.5"><RiskBadge risk={s.risk} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile list */}
              <ul className="mt-3 space-y-2.5 md:hidden">
                {sessions.map((s) => (
                  <li key={s.id} className="rounded-lg border border-[#11261F]/10 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#11261F]">
                          {s.charger} · {s.plate}
                        </p>
                        <p className="text-[11px] text-[#11261F]/60">
                          {s.unit} · {stateLabel(s)}
                          {s.state === 'charging' ? ` · ${s.powerKw.toFixed(1)} kW` : ''}
                        </p>
                      </div>
                      <RiskBadge risk={s.risk} />
                    </div>
                    <div className="mt-2"><Progress delivered={s.deliveredKwh} required={s.requiredKwh} /></div>
                    <p className="mt-2 text-[11px] text-[#11261F]/70">
                      Departs {timeFmt(s.departureAt)} · est. finish{' '}
                      {s.projectedFinishAt ? timeFmt(s.projectedFinishAt) : '—'}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}