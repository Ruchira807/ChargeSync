import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProvenanceTag } from './MetricCard';

/**
 * Power distribution among EVs that are drawing power right now.
 *
 * `data`: [{ id, label, kw }]  — label is typically the vehicle plate.
 * This is a display of power the backend reports/schedules; the interface
 * does not set or control any charger power.
 */

const AXIS_TICK = { fill: '#11261F', fontSize: 11, opacity: 0.7 };

function DistributionTooltip({ active, payload, total }) {
  if (!active || !payload?.length) return null;
  const { label, kw } = payload[0].payload;
  const share = total > 0 ? (kw / total) * 100 : 0;
  return (
    <div className="rounded-lg border border-[#11261F]/12 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-[#11261F]">{label}</p>
      <p className="mt-0.5 text-[#11261F]/80">
        <span className="font-semibold tabular-nums">{kw.toFixed(1)} kW</span> ·{' '}
        {share.toFixed(0)}% of EV load
      </p>
    </div>
  );
}

export default function PowerDistribution({
  data = [],
  status = 'ok', // 'ok' | 'stale' | 'unavailable'
  provenance = 'simulated',
  className = '',
}) {
  const rows = [...data].filter((d) => d.kw > 0).sort((a, b) => b.kw - a.kw);
  const total = rows.reduce((sum, d) => sum + d.kw, 0);
  const unavailable = status === 'unavailable';
  const height = Math.max(170, rows.length * 30 + 36);

  const summary = rows.length
    ? `Power distribution across ${rows.length} vehicles totalling ${total.toFixed(1)} kilowatts. Highest: ${rows[0].label} at ${rows[0].kw.toFixed(1)} kilowatts.`
    : 'No vehicles currently drawing power.';

  return (
    <section
      className={`rounded-xl border border-[#11261F]/10 bg-white p-4 ${className}`}
      aria-label="Power distribution among EVs"
    >
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-sm font-semibold text-[#11261F]">Power distribution among EVs</h2>
        <ProvenanceTag kind={provenance} />
      </header>
      {!unavailable && (
        <p className="mt-1 text-[11px] text-[#11261F]/65">
          {rows.length} vehicle{rows.length === 1 ? '' : 's'} · total{' '}
          <span className="font-semibold tabular-nums">{total.toFixed(1)} kW</span>
        </p>
      )}

      {status === 'stale' && !unavailable && (
        <p className="mt-2 rounded-md bg-[#11261F]/5 px-2.5 py-1.5 text-[11px] text-[#11261F]/70">
          Stale data — last received values.
        </p>
      )}

      {unavailable ? (
        <div
          className="mt-3 flex h-44 items-center justify-center rounded-lg border border-dashed border-[#11261F]/20 px-4 text-center text-sm text-[#11261F]/60"
          role="status"
        >
          Power distribution is unavailable.
        </div>
      ) : rows.length === 0 ? (
        <div
          className="mt-3 flex h-44 items-center justify-center rounded-lg border border-dashed border-[#11261F]/20 px-4 text-center text-sm text-[#11261F]/60"
          role="status"
        >
          No vehicles are drawing power in the latest data.
        </div>
      ) : (
        <div
          className={`mt-3 ${status === 'stale' ? 'opacity-60' : ''}`}
          style={{ height }}
          role="img"
          aria-label={summary}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 40, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#11261F" strokeOpacity={0.08} horizontal={false} />
              <XAxis
                type="number"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                domain={[0, (max) => Math.ceil(max)]}
                allowDecimals={false}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={92}
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                interval={0}
              />
              <Tooltip
                cursor={{ fill: '#11261F', fillOpacity: 0.05 }}
                content={<DistributionTooltip total={total} />}
              />
              <Bar dataKey="kw" fill="#10B981" radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}>
                <LabelList
                  dataKey="kw"
                  position="right"
                  formatter={(v) => v.toFixed(1)}
                  style={{ fill: '#11261F', fontSize: 11 }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}