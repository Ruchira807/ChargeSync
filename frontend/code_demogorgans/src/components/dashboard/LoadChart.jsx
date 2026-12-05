import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProvenanceTag } from './MetricCard';

/**
 * Time-series chart used twice on the dashboard:
 *   variant="load"      Building load vs EV load against the safe site limit
 *   variant="headroom"  Available EV charging headroom over time
 *
 * `data` rows: { label, building, ev, headroom, buildingF, evF, headroomF }
 * Keys without the "F" suffix are history; keys with it are forecast. Values
 * are null where they do not apply. The two share one point at "now" so the
 * lines join.
 */

const VARIANTS = {
  load: {
    title: 'Building load vs EV load',
    series: [
      { key: 'building', name: 'Building load', color: '#059669' },
      { key: 'ev', name: 'EV load', color: '#10B981' },
    ],
  },
  headroom: {
    title: 'Available EV charging headroom',
    series: [{ key: 'headroom', name: 'EV headroom', color: '#10B981' }],
  },
};

const AXIS_TICK = { fill: '#11261F', fontSize: 11, opacity: 0.65 };

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const seen = new Set();
  const items = payload.filter((p) => {
    if (p.value === null || p.value === undefined) return false;
    // At the "now" point history and forecast overlap — show history only.
    if (p.dataKey.endsWith('F') && row[p.dataKey.slice(0, -1)] != null) return false;
    if (seen.has(p.name)) return false;
    seen.add(p.name);
    return true;
  });
  if (!items.length) return null;
  return (
    <div className="rounded-lg border border-[#11261F]/12 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold text-[#11261F]">{label}</p>
      <ul className="space-y-0.5">
        {items.map((p) => (
          <li key={p.dataKey} className="flex items-center gap-2 text-[#11261F]/80">
            <span className="h-2 w-2 rounded-full" style={{ background: p.color }} aria-hidden="true" />
            <span>{p.name}</span>
            <span className="ml-auto pl-3 font-semibold tabular-nums text-[#11261F]">
              {Number(p.value).toFixed(1)} kW
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LegendItem({ color, label, dashed }) {
  return (
    <li className="flex items-center gap-1.5">
      <svg width="18" height="6" aria-hidden="true">
        <line
          x1="0"
          y1="3"
          x2="18"
          y2="3"
          stroke={color}
          strokeWidth="2.5"
          strokeDasharray={dashed ? '4 3' : undefined}
        />
      </svg>
      {label}
    </li>
  );
}

export default function LoadChart({
  variant = 'load',
  data = [],
  limitKw,
  nowLabel,
  status = 'ok', // 'ok' | 'stale' | 'unavailable'
  historyProvenance = 'simulated',
  className = '',
}) {
  const config = VARIANTS[variant];
  const unavailable = status === 'unavailable' || data.length === 0;
  const isLoad = variant === 'load';

  const last = [...data].reverse().find((d) => d[config.series[0].key] != null);
  const summary = last
    ? `${config.title}. Latest ${config.series
        .map((s) => `${s.name} ${Number(last[s.key]).toFixed(1)} kilowatts`)
        .join(', ')}.${isLoad && limitKw ? ` Safe site limit ${limitKw} kilowatts.` : ''}`
    : config.title;

  return (
    <section
      className={`rounded-xl border border-[#11261F]/10 bg-white p-4 ${className}`}
      aria-label={config.title}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-sm font-semibold text-[#11261F]">{config.title}</h2>
        <div className="flex items-center gap-1.5">
          <ProvenanceTag kind={historyProvenance} />
          <ProvenanceTag kind="forecast" />
        </div>
      </header>

      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#11261F]/70">
        {config.series.map((s) => (
          <LegendItem key={s.key} color={s.color} label={s.name} />
        ))}
        {config.series.map((s) => (
          <LegendItem key={`${s.key}F`} color={s.color} label={`${s.name} (forecast)`} dashed />
        ))}
        {isLoad && limitKw != null && <LegendItem color="#EF4444" label={`Safe site limit (${limitKw} kW)`} dashed />}
      </ul>

      {status === 'stale' && !unavailable && (
        <p className="mt-2 rounded-md bg-[#11261F]/5 px-2.5 py-1.5 text-[11px] text-[#11261F]/70">
          Stale data — the chart shows the last values received.
        </p>
      )}

      {unavailable ? (
        <div
          className="mt-3 flex h-56 items-center justify-center rounded-lg border border-dashed border-[#11261F]/20 px-4 text-center text-sm text-[#11261F]/60 sm:h-64"
          role="status"
        >
          Load data is unavailable. No time series is currently being received.
        </div>
      ) : (
        <div
          className={`mt-3 h-56 sm:h-64 ${status === 'stale' ? 'opacity-60' : ''}`}
          role="img"
          aria-label={summary}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#11261F" strokeOpacity={0.08} vertical={false} />
              <XAxis
                dataKey="label"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: '#11261F', strokeOpacity: 0.15 }}
                interval="preserveStartEnd"
                minTickGap={28}
              />
              <YAxis
                width={38}
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                domain={
                  isLoad
                    ? [0, Math.ceil(((limitKw || 0) * 1.1) / 10) * 10 || 'auto']
                    : [(min) => Math.min(0, Math.floor(min)), (max) => Math.ceil(max / 10) * 10]
                }
                unit=""
              />
              <Tooltip content={<ChartTooltip />} />

              {isLoad && limitKw != null && (
                <ReferenceLine y={limitKw} stroke="#EF4444" strokeDasharray="6 4" strokeWidth={1.5} />
              )}
              {!isLoad && <ReferenceLine y={0} stroke="#EF4444" strokeWidth={1} />}
              {nowLabel && (
                <ReferenceLine
                  x={nowLabel}
                  stroke="#11261F"
                  strokeOpacity={0.4}
                  strokeDasharray="2 3"
                  label={{ value: 'Last update', position: 'insideTopLeft', fill: '#11261F', fontSize: 10, opacity: 0.6 }}
                />
              )}

              {isLoad
                ? config.series.map((s) => (
                    <Line
                      key={s.key}
                      type="monotone"
                      dataKey={s.key}
                      name={s.name}
                      stroke={s.color}
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  ))
                : config.series.map((s) => (
                    <Area
                      key={s.key}
                      type="monotone"
                      dataKey={s.key}
                      name={s.name}
                      stroke={s.color}
                      strokeWidth={2}
                      fill={s.color}
                      fillOpacity={0.14}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  ))}

              {config.series.map((s) => (
                <Line
                  key={`${s.key}F`}
                  type="monotone"
                  dataKey={`${s.key}F`}
                  name={`${s.name} (forecast)`}
                  stroke={s.color}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}