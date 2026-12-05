import { RadialGauge, StatusBadge, SourceTag, kw, pct } from '../cs/ui.jsx';

const statusFor = (p) => (p >= 100 ? { tone: 'critical', text: 'Over limit' } : p >= 85 ? { tone: 'warning', text: 'Near limit' } : { tone: 'success', text: 'Normal' });
const remainingStatus = (remaining, headroom) => {
  const share = headroom > 0 ? remaining / headroom : 0;
  if (share <= 0.1) return { tone: 'critical', text: 'Almost none left' };
  if (share <= 0.25) return { tone: 'warning', text: 'Running low' };
  return { tone: 'success', text: 'Capacity available' };
};

/** Five radial gauges describing the site power picture. All values come from the scheduler run. */
export function PowerGauges({ view, size = 132 }) {
  const s = view.scheduler;
  const limit = s.siteLimitKw;
  const building = s.buildingKw;
  const total = s.totalLoadKw;
  const util = s.utilizationPct;
  const head = s.headroomKw;
  const remain = remainingStatus(s.remainingKw, head);
  const unavailable = building == null;

  if (unavailable) {
    return (
      <p className="rounded-lg bg-warning-tint p-3 text-sm text-warning-ink" role="status">
        Building-load readings are unavailable from the telemetry adapter. EV headroom is treated as 0 kW until readings return; no values are invented.
      </p>
    );
  }

  const isBackend = Boolean(view.isBackend);
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-5">
      <RadialGauge label="Total Site Power Capacity" value={total} max={limit} statusText={s.feederBreach ? `Overload +${s.overloadKw?.toFixed(1)} kW` : statusFor((total / limit) * 100).text} tone={s.feederBreach ? 'critical' : statusFor((total / limit) * 100).tone} caption="Building + EV load vs site limit" size={size} />
      <RadialGauge label="Current Building Load" value={building} max={limit} statusText={isBackend ? 'Backend site config / tick' : 'Simulated reading'} tone="forest" caption="Non-EV load of the site" size={size} />
      <RadialGauge label="Current EV Charging Load" value={s.evLoadKw} max={head || limit} statusText={statusFor(head ? (s.evLoadKw / head) * 100 : 0).text} tone={statusFor(head ? (s.evLoadKw / head) * 100 : 0).tone} caption={`Of ${kw(head)} EV capacity`} size={size} />
      <RadialGauge label="Remaining Available Power" value={s.remainingKw} max={head || limit} statusText={remain.text} tone={remain.tone} caption="Headroom not yet allocated" size={size} />
      <RadialGauge label="Power Utilization" value={util} max={100} unit="%" percent={util} statusText={statusFor(util).text} caption="(Building + EV) ÷ site limit" size={size} />
    </div>
  );
}

/** Structured power distribution table. */
export function PowerTable({ view }) {
  const s = view.scheduler;
  const limit = s.siteLimitKw;
  const isBackend = Boolean(view.isBackend);
  const rows = [
    { p: 'Site Feeder Limit', v: kw(limit), m: `${kw(s.effectiveLimitKw ?? (limit - s.reserveKw))} effective`, status: { tone: 'info', text: `Reserve ${kw(s.reserveKw)}` } },
    { p: 'Building Load', v: kw(s.buildingKw), m: kw(limit), status: statusFor((s.buildingKw / limit) * 100), source: true },
    { p: 'Available EV Power (headroom)', v: kw(s.headroomKw), m: kw(s.effectiveLimitKw ?? limit), status: s.headroomKw > 0 ? { tone: 'success', text: 'Available for EVs' } : { tone: 'critical', text: 'Zero EV power' }, note: 'max(0, limit − reserve − building)' },
    { p: 'Total EV Charging Load', v: kw(s.evLoadKw), m: kw(s.headroomKw), status: statusFor(s.headroomKw ? (s.evLoadKw / s.headroomKw) * 100 : 0), note: 'Sum of scheduler allocations' },
    { p: 'Remaining EV Headroom', v: kw(s.remainingKw), m: kw(s.headroomKw), status: remainingStatus(s.remainingKw, s.headroomKw) },
    { p: 'Total Site Load & Safety', v: kw(s.totalLoadKw), m: kw(s.effectiveLimitKw ?? limit), status: s.feederBreach ? { tone: 'critical', text: `Overload +${s.overloadKw?.toFixed(2)} kW` } : { tone: 'success', text: 'Feeder Safe' }, note: `${pct(s.utilizationPct)} of feeder limit` },
  ];
  return (
    <div className="table-scroll">
      <table className="table">
        <caption className="sr-only">Power distribution</caption>
        <thead>
          <tr>
            <th scope="col">Parameter</th>
            <th scope="col" className="text-right">Current value</th>
            <th scope="col" className="text-right">Maximum / limit</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.p}>
              <th scope="row" className="!border-b !bg-transparent !text-sm !font-semibold !normal-case !tracking-normal !text-ink">
                {r.p}
                {r.note && <span className="block text-xs font-normal text-ink-muted">{r.note}</span>}
              </th>
              <td className="text-right font-semibold">
                {r.v} {r.source && <span className="ml-1 align-middle"><SourceTag kind={isBackend ? 'backend' : 'simulated'} /></span>}
              </td>
              <td className="text-right text-ink-soft">{r.m}</td>
              <td><StatusBadge tone={r.status.tone}>{r.status.text}</StatusBadge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
