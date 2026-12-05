import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Battery,
  Building2,
  CheckCircle2,
  Cpu,
  Gauge,
  Hourglass,
  Info,
  RefreshCw,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import MetricCard, { ProvenanceTag } from '../components/dashboard/MetricCard';
import LoadChart from '../components/dashboard/LoadChart';
import PowerDistribution from '../components/dashboard/PowerDistribution';
import ActiveSessions, { RiskBadge } from '../components/dashboard/ActiveSessions';
import AlertPanel from '../components/dashboard/AlertPanel';

/* =============================================================================
 * DATA LAYER
 * -----------------------------------------------------------------------------
 * Everything below `buildDemoSnapshot` is DEMONSTRATION DATA generated in the
 * browser. None of it is measured. Every value is tagged "simulated" (Demo),
 * "forecast" or "derived" so it cannot be mistaken for a real reading.
 *
 * To integrate the backend, replace `buildDemoSnapshot` with a fetch that
 * returns the same shape (see the typedef below), set `provenance` to
 * 'measured' where the backend reports meter/charger readings, and pass
 * `lastUpdatedAt` from the backend response. Nothing else in this file needs
 * to change. Suggested endpoint: GET /api/dashboard/snapshot
 *
 * This page only DISPLAYS information. It does not send commands to, or
 * physically control, any charger.
 * ========================================================================== */

/**
 * @typedef {Object} DashboardSnapshot
 * @property {number} generatedAt          ms epoch the data refers to
 * @property {number} safeLimitKw          configured safe site power limit
 * @property {number} buildingLoadKw       latest building load
 * @property {Array}  sessions             see ActiveSessions
 * @property {Array}  series               time series rows, see LoadChart
 * @property {Array}  activity             hourly session counts
 * @property {Array}  alerts               see AlertPanel
 * @property {Array}  requests             recent charging requests
 * @property {Object} scheduler            scheduler status as reported
 */

const MIN = 60000;
const HOUR = 60 * MIN;
const SITE_LIMIT_KW = 250;
const ADVISORY_UTILISATION_PCT = 80; // demo advisory level, not a safety setting
const FORECAST_HEADROOM_ALERT_KW = 25; // demo alert level, not a safety setting

const FRESH_MAX_MIN = 2;
const DELAYED_MAX_MIN = 10;

const timeFmt = (ms) =>
  new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dateTimeFmt = (ms) =>
  new Date(ms).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
const round1 = (n) => Math.round(n * 10) / 10;

/** Energy needed ÷ power vs departure. Estimate only: ignores taper and later re-planning. */
function assessDeadline(session, at) {
  const power = session.powerKw > 0 ? session.powerKw : session.plannedKw;
  const remaining = Math.max(0, session.requiredKwh - session.deliveredKwh);
  if (remaining === 0) {
    return { projectedFinishAt: at, marginMin: (session.departureAt - at) / MIN, risk: 'ok' };
  }
  if (!power) return { projectedFinishAt: null, marginMin: null, risk: 'unknown' };
  const projectedFinishAt = at + (remaining / power) * HOUR;
  const marginMin = (session.departureAt - projectedFinishAt) / MIN;
  const risk = marginMin < 0 ? 'at-risk' : marginMin < 30 ? 'tight' : 'ok';
  return { projectedFinishAt, marginMin, risk };
}

function buildDemoSnapshot(now) {
  const rawSessions = [
    { id: 's1', charger: 'CP-01', plate: 'TN09 AB 1234', unit: 'Tower A · A-101', powerKw: 7.4, plannedKw: 7.4, deliveredKwh: 12.0, requiredKwh: 28.0, depMin: 180, state: 'charging' },
    { id: 's2', charger: 'CP-02', plate: 'KA05 MN 4421', unit: 'Tower A · A-204', powerKw: 7.4, plannedKw: 7.4, deliveredKwh: 20.1, requiredKwh: 30.0, depMin: 150, state: 'charging' },
    { id: 's3', charger: 'CP-03', plate: 'MH12 XY 9087', unit: 'Tower B · B-310', powerKw: 5.5, plannedKw: 5.5, deliveredKwh: 8.0, requiredKwh: 24.0, depMin: 95, state: 'charging' },
    { id: 's4', charger: 'CP-04', plate: 'TN22 CD 7710', unit: 'Tower B · B-112', powerKw: 7.4, plannedKw: 7.4, deliveredKwh: 25.0, requiredKwh: 32.0, depMin: 240, state: 'charging' },
    { id: 's5', charger: 'CP-05', plate: 'DL3C PQ 2210', unit: 'Tower C · C-405', powerKw: 7.4, plannedKw: 7.4, deliveredKwh: 5.0, requiredKwh: 20.0, depMin: 135, state: 'charging' },
    { id: 's6', charger: 'CP-06', plate: 'TN10 EF 3345', unit: 'Tower C · C-201', powerKw: 7.4, plannedKw: 7.4, deliveredKwh: 18.0, requiredKwh: 22.0, depMin: 75, state: 'charging' },
    { id: 's7', charger: 'CP-08', plate: 'KA01 GH 5566', unit: 'Tower A · A-309', powerKw: 7.4, plannedKw: 7.4, deliveredKwh: 9.0, requiredKwh: 26.0, depMin: 200, state: 'charging' },
    { id: 's8', charger: 'CP-09', plate: 'TN07 JK 8812', unit: 'Tower D · D-102', powerKw: 5.5, plannedKw: 5.5, deliveredKwh: 14.0, requiredKwh: 20.0, depMin: 100, state: 'charging' },
    { id: 's9', charger: 'CP-10', plate: 'TN38 LM 1029', unit: 'Tower D · D-210', powerKw: 7.4, plannedKw: 7.4, deliveredKwh: 3.0, requiredKwh: 18.0, depMin: 220, state: 'charging' },
    { id: 's10', charger: 'CP-07', plate: 'MH14 RS 6403', unit: 'Tower B · B-205', powerKw: 0, plannedKw: 7.4, deliveredKwh: 0, requiredKwh: 16.0, depMin: 300, state: 'waiting' },
    { id: 's11', charger: 'CP-11', plate: 'KA03 TU 7781', unit: 'Tower C · C-102', powerKw: 0, plannedKw: 7.4, deliveredKwh: 2.0, requiredKwh: 12.0, depMin: 45, state: 'waiting' },
  ];

  const sessions = rawSessions.map(({ depMin, ...s }) => {
    const withDeparture = { ...s, departureAt: now + depMin * MIN };
    return { ...withDeparture, ...assessDeadline(withDeparture, now) };
  });

  const evNow = round1(sessions.filter((s) => s.state === 'charging').reduce((sum, s) => sum + s.powerKw, 0));
  const buildingNow = 148.0;

  // Time series: 6 h of history (simulated) and 3 h of forecast, 30-minute steps.
  const buildingRaw = (i) => 150 + 16 * Math.sin((i + 2) * 0.5);
  const evRaw = (i) => 48 + 30 * Math.exp(-((i - 4) ** 2) / 10);
  const buildingShift = buildingNow - buildingRaw(0);
  const evShift = evNow - evRaw(0);

  const series = [];
  for (let i = -12; i <= 6; i += 1) {
    const building = round1(buildingRaw(i) + buildingShift);
    const ev = round1(Math.max(0, evRaw(i) + evShift));
    const headroom = round1(SITE_LIMIT_KW - building - ev);
    const row = {
      label: timeFmt(now + i * 30 * MIN),
      building: null, ev: null, headroom: null,
      buildingF: null, evF: null, headroomF: null,
    };
    if (i <= 0) Object.assign(row, { building, ev, headroom });
    if (i >= 0) Object.assign(row, { buildingF: building, evF: ev, headroomF: headroom });
    series.push(row);
  }

  const activeCount = sessions.filter((s) => s.state === 'charging').length;
  const profile = [3, 2, 2, 3, 4, 5, 6, 7, 6, 8, 9];
  const activity = [...profile, activeCount].map((count, idx, arr) => ({
    label: timeFmt(now - (arr.length - 1 - idx) * HOUR),
    count,
  }));

  const forecastRows = series.filter((r) => r.headroomF != null && r.label !== timeFmt(now));
  const minForecast = forecastRows.reduce((m, r) => (r.headroomF < m.headroomF ? r : m), forecastRows[0]);
  const utilisationPct = ((buildingNow + evNow) / SITE_LIMIT_KW) * 100;

  const alerts = [];
  if (minForecast && minForecast.headroomF < FORECAST_HEADROOM_ALERT_KW) {
    alerts.push({
      id: 'a-forecast',
      severity: 'warning',
      category: 'capacity',
      title: `Forecast EV headroom falls to ${minForecast.headroomF.toFixed(1)} kW around ${minForecast.label}`,
      detail: `Predicted, not measured. Demo alert level: below ${FORECAST_HEADROOM_ALERT_KW} kW.`,
      at: now - 2 * MIN,
      provenance: 'forecast',
    });
  }
  if (utilisationPct >= ADVISORY_UTILISATION_PCT) {
    alerts.push({
      id: 'a-util',
      severity: 'info',
      category: 'capacity',
      title: `Feeder utilisation ${utilisationPct.toFixed(1)}% of the safe site limit`,
      detail: `Calculated from demo values. Demo advisory level: ${ADVISORY_UTILISATION_PCT}%.`,
      at: now - 6 * MIN,
      provenance: 'derived',
    });
  }
  alerts.push({
    id: 'a-equip',
    severity: 'info',
    category: 'equipment',
    title: 'Charger CP-12 has not reported recently',
    detail: 'Demonstration alert.',
    at: now - 18 * MIN,
    provenance: 'simulated',
  });

  const requests = [
    { id: 'R-2041', unit: 'Tower B · B-205', plate: 'MH14 RS 6403', energyKwh: 16, departureAt: now + 300 * MIN, priority: 'Normal', status: 'Scheduled', submittedAt: now - 52 * MIN },
    { id: 'R-2042', unit: 'Tower C · C-102', plate: 'KA03 TU 7781', energyKwh: 12, departureAt: now + 45 * MIN, priority: 'High', status: 'Scheduled', submittedAt: now - 41 * MIN },
    { id: 'R-2043', unit: 'Tower A · A-402', plate: 'TN11 VW 1180', energyKwh: 22, departureAt: now + 420 * MIN, priority: 'Normal', status: 'Pending', submittedAt: now - 17 * MIN },
    { id: 'R-2044', unit: 'Tower D · D-305', plate: 'TN09 XX 4096', energyKwh: 30, departureAt: now + 600 * MIN, priority: 'Low', status: 'Pending', submittedAt: now - 9 * MIN },
    { id: 'R-2045', unit: 'Tower B · B-118', plate: 'KA51 YZ 2208', energyKwh: 14, departureAt: now + 240 * MIN, priority: 'High', status: 'Pending', submittedAt: now - 4 * MIN },
    { id: 'R-2040', unit: 'Tower A · A-110', plate: 'DL8C AB 5521', energyKwh: 18, departureAt: now + 120 * MIN, priority: 'Normal', status: 'Rejected', submittedAt: now - 95 * MIN },
  ];

  return {
    generatedAt: now,
    safeLimitKw: SITE_LIMIT_KW,
    buildingLoadKw: buildingNow,
    evLoadKw: evNow,
    sessions,
    series,
    activity,
    alerts,
    requests,
    scheduler: {
      strategy: 'Priority-based',
      lastRunAt: now - 3 * MIN,
      lastRunResult: 'Completed',
      milpStatus: 'Completed',
      milpFallbackUsed: false,
      sessionsInLastPlan: sessions.length,
    },
  };
}

/* ------------------------------ Feed status ------------------------------ */

function feedStatusFor(lastUpdatedAt, now, forceUnavailable) {
  if (forceUnavailable || lastUpdatedAt == null) return { key: 'unavailable', ageMin: null };
  const ageMin = Math.max(0, (now - lastUpdatedAt) / MIN);
  if (ageMin <= FRESH_MAX_MIN) return { key: 'fresh', ageMin };
  if (ageMin <= DELAYED_MAX_MIN) return { key: 'delayed', ageMin };
  return { key: 'stale', ageMin };
}

const FRESHNESS_META = {
  fresh: { label: 'Fresh', dot: 'bg-[#10B981]', text: 'text-[#13805e]' },
  delayed: { label: 'Delayed', dot: 'bg-[#F4A340]', text: 'text-[#8a4f08]' },
  stale: { label: 'Stale', dot: 'bg-[#EF4444]', text: 'text-[#c0293b]' },
  unavailable: { label: 'Unavailable', dot: 'bg-[#11261F]/40', text: 'text-[#11261F]/70' },
};

function formatAge(ageMin) {
  if (ageMin == null) return '';
  if (ageMin < 1) return 'less than a minute ago';
  if (ageMin < 60) return `${Math.floor(ageMin)} min ago`;
  return `${Math.floor(ageMin / 60)} h ${Math.floor(ageMin % 60)} min ago`;
}

/* ------------------------------ Local panels ----------------------------- */

const panelCls = 'rounded-xl border border-[#11261F]/10 bg-white p-4';

function FreshnessBar({ lastUpdatedAt, feed }) {
  const meta = FRESHNESS_META[feed.key];
  return (
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#11261F]/75"
      role="status"
      aria-live="polite"
    >
      <span className="inline-flex items-center gap-1.5">
        <span className={`h-2 w-2 rounded-full ${meta.dot}`} aria-hidden="true" />
        <span className="font-semibold text-[#11261F]">Data:</span>
        <span className={`font-semibold ${meta.text}`}>{meta.label}</span>
      </span>
      <span>
        <span className="font-semibold text-[#11261F]">Last updated:</span>{' '}
        {lastUpdatedAt != null ? (
          <>
            <time dateTime={new Date(lastUpdatedAt).toISOString()}>{dateTimeFmt(lastUpdatedAt)}</time>
            {feed.ageMin != null && <span className="text-[#11261F]/60"> ({formatAge(feed.ageMin)})</span>}
          </>
        ) : (
          'never received'
        )}
      </span>
    </div>
  );
}

function DemoBanner({ preview, onPreview, onReload }) {
  return (
    <div
      className="flex flex-col gap-3 rounded-xl border border-[#F4A340]/50 bg-[#F4A340]/10 p-3 text-xs text-[#11261F] lg:flex-row lg:items-center lg:justify-between"
      role="note"
    >
      <p className="flex items-start gap-2 leading-relaxed">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#b86e0a]" aria-hidden="true" />
        <span>
          <strong>Demonstration data — not connected to the backend.</strong> Nothing on this page is a real
          measurement. Values are generated in your browser until the API is integrated. ChargeSync&apos;s
          interface displays information only and does not control chargers.
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5">
          <span className="font-semibold">Preview state</span>
          <select
            value={preview}
            onChange={(e) => onPreview(e.target.value)}
            className="rounded-md border border-[#11261F]/20 bg-white px-2 py-1 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#10B981]"
          >
            <option value="normal">Normal</option>
            <option value="stale">Stale feed (15 min old)</option>
            <option value="unavailable">Feed unavailable</option>
          </select>
        </label>
        <button
          type="button"
          onClick={onReload}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#11261F]/20 bg-white px-2.5 py-1 font-semibold hover:border-[#059669] hover:text-[#059669] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#10B981]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Reload demo snapshot
        </button>
      </div>
    </div>
  );
}

function ProvenanceLegend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#11261F]/65" aria-label="Data type legend">
      <li className="font-semibold text-[#11261F]/80">Data types:</li>
      <li className="flex items-center gap-1"><ProvenanceTag kind="measured" /> from meters/chargers</li>
      <li className="flex items-center gap-1"><ProvenanceTag kind="simulated" /> demonstration</li>
      <li className="flex items-center gap-1"><ProvenanceTag kind="forecast" /> predicted</li>
      <li className="flex items-center gap-1"><ProvenanceTag kind="derived" /> calculated here</li>
    </ul>
  );
}

const REQUEST_STATUS_CLS = {
  Pending: 'bg-[#F4A340]/18 text-[#8a4f08]',
  Scheduled: 'bg-[#059669]/12 text-[#1b5bc0]',
  Rejected: 'bg-[#EF4444]/12 text-[#c0293b]',
  Approved: 'bg-[#10B981]/12 text-[#13805e]',
};

function RecentRequests({ requests, status, provenance }) {
  const unavailable = status === 'unavailable';
  return (
    <section className={panelCls} aria-label="Recent charging requests">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#11261F]">Recent requests</h2>
        <ProvenanceTag kind={provenance} />
      </header>
      {unavailable ? (
        <p className="mt-3 rounded-lg border border-dashed border-[#11261F]/20 px-4 py-8 text-center text-sm text-[#11261F]/60" role="status">
          Request data is unavailable.
        </p>
      ) : requests.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-[#11261F]/20 px-4 py-8 text-center text-sm text-[#11261F]/60" role="status">
          No recent requests.
        </p>
      ) : (
        <ul className={`mt-3 divide-y divide-[#11261F]/8 ${status === 'stale' ? 'opacity-60' : ''}`}>
          {requests.map((r) => (
            <li key={r.id} className="py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-[#11261F]">
                  {r.plate} <span className="text-[11px] font-normal text-[#11261F]/55">· {r.id}</span>
                </p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${REQUEST_STATUS_CLS[r.status] || ''}`}>
                  {r.status}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#11261F]/65">
                {r.unit} · {r.energyKwh} kWh · departs {timeFmt(r.departureAt)} · {r.priority} priority
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DeadlineRisks({ sessions, status, provenance }) {
  const unavailable = status === 'unavailable';
  const flagged = sessions
    .filter((s) => s.risk === 'at-risk' || s.risk === 'tight' || s.risk === 'unknown')
    .sort((a, b) => (a.marginMin ?? Infinity) - (b.marginMin ?? Infinity));

  return (
    <section className={panelCls} aria-label="Departure deadline risks">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#11261F]">Departure deadline risks</h2>
        <ProvenanceTag kind={provenance} />
      </header>
      <p className="mt-1 text-[11px] leading-snug text-[#11261F]/60">
        Estimate: remaining energy ÷ current or planned power. “Tight” means under 30 min of margin (demo rule).
      </p>
      {unavailable ? (
        <p className="mt-3 rounded-lg border border-dashed border-[#11261F]/20 px-4 py-8 text-center text-sm text-[#11261F]/60" role="status">
          Risk cannot be assessed while session data is unavailable.
        </p>
      ) : flagged.length === 0 ? (
        <p className="mt-3 flex items-center justify-center gap-2 rounded-lg border border-dashed border-[#11261F]/20 px-4 py-8 text-center text-sm text-[#11261F]/60" role="status">
          <CheckCircle2 className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
          No sessions flagged by this estimate.
        </p>
      ) : (
        <ul className={`mt-3 space-y-2 ${status === 'stale' ? 'opacity-60' : ''}`}>
          {flagged.map((s) => (
            <li key={s.id} className="rounded-lg border border-[#11261F]/10 p-2.5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-[#11261F]">
                  {s.plate} <span className="text-[11px] font-normal text-[#11261F]/55">· {s.charger}</span>
                </p>
                <RiskBadge risk={s.risk} />
              </div>
              <p className="mt-1 text-[11px] text-[#11261F]/70">
                Departs {timeFmt(s.departureAt)} · est. finish {s.projectedFinishAt ? timeFmt(s.projectedFinishAt) : '—'}
                {s.marginMin != null &&
                  (s.marginMin < 0
                    ? ` · short by ${Math.round(-s.marginMin)} min`
                    : ` · ${Math.round(s.marginMin)} min margin`)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SchedulerStatus({ scheduler, status, provenance }) {
  const unavailable = status === 'unavailable';
  const rows = unavailable
    ? []
    : [
        ['Active strategy', scheduler.strategy],
        ['Last scheduler run', `${timeFmt(scheduler.lastRunAt)} · ${scheduler.lastRunResult}`],
        ['MILP optimisation', scheduler.milpStatus],
        ['Fallback to priority rules', scheduler.milpFallbackUsed ? 'Used in last run' : 'Not used in last run'],
        ['Sessions in last plan', String(scheduler.sessionsInLastPlan)],
      ];
  return (
    <section className={panelCls} aria-label="Scheduler status">
      <header className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[#11261F]">
          <Cpu className="h-4 w-4 text-[#059669]" aria-hidden="true" />
          Scheduler status
        </h2>
        <ProvenanceTag kind={provenance} />
      </header>
      {unavailable ? (
        <p className="mt-3 rounded-lg border border-dashed border-[#11261F]/20 px-4 py-8 text-center text-sm text-[#11261F]/60" role="status">
          Scheduler status is unavailable.
        </p>
      ) : (
        <dl className={`mt-3 divide-y divide-[#11261F]/8 text-sm ${status === 'stale' ? 'opacity-60' : ''}`}>
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <dt className="text-xs text-[#11261F]/65">{k}</dt>
              <dd className="text-right font-medium text-[#11261F]">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-3 text-[11px] leading-snug text-[#11261F]/55">
        Reports the backend scheduler. Schedules are produced and applied by the backend; this page does not
        control chargers.
      </p>
    </section>
  );
}

/* --------------------------------- Page ---------------------------------- */

export default function Dashboard() {
  const [snapshot, setSnapshot] = useState(() => buildDemoSnapshot(Date.now()));
  const [preview, setPreview] = useState('normal'); // 'normal' | 'stale' | 'unavailable'
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    document.title = 'Dashboard · ChargeSync';
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const lastUpdatedAt =
    preview === 'stale' ? snapshot.generatedAt - 15 * MIN : snapshot.generatedAt;
  const feed = feedStatusFor(lastUpdatedAt, now, preview === 'unavailable');
  const dataStatus = feed.key === 'unavailable' ? 'unavailable' : feed.key === 'stale' ? 'stale' : 'ok';

  const m = useMemo(() => {
    const charging = snapshot.sessions.filter((s) => s.state === 'charging');
    const evLoad = snapshot.evLoadKw;
    const headroom = snapshot.safeLimitKw - snapshot.buildingLoadKw - evLoad;
    const utilisation = ((snapshot.buildingLoadKw + evLoad) / snapshot.safeLimitKw) * 100;
    return {
      evLoad,
      headroom,
      utilisation,
      activeSessions: charging.length,
      pending: snapshot.requests.filter((r) => r.status === 'Pending').length,
      capacityAlerts: snapshot.alerts.filter((a) => a.category === 'capacity').length,
      distribution: charging.map((s) => ({ id: s.id, label: s.plate, kw: s.powerKw })),
    };
  }, [snapshot]);

  const unavailable = dataStatus === 'unavailable';
  const value = (v, digits = 1) => (unavailable ? null : v.toFixed(digits));
  const withStatus = (override) => (dataStatus === 'ok' ? override || 'ok' : dataStatus);

  const handleReload = () => {
    setSnapshot(buildDemoSnapshot(Date.now()));
    setNow(Date.now());
  };

  return (
    <div className="space-y-4 pb-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-[#11261F]">Operations overview</h1>
          <p className="text-xs text-[#11261F]/65">
            Site power, EV charging load and scheduling at a glance.
          </p>
        </div>
        <FreshnessBar lastUpdatedAt={lastUpdatedAt} feed={feed} />
      </header>

      <DemoBanner preview={preview} onPreview={setPreview} onReload={handleReload} />
      <ProvenanceLegend />

      {/* Key metrics */}
      <section aria-label="Key metrics">
        <h2 className="sr-only">Key metrics</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricCard
            label="Safe site power limit"
            icon={ShieldAlert}
            value={value(snapshot.safeLimitKw, 0)}
            unit="kW"
            provenance="simulated"
            status={withStatus()}
            hint="Configured limit"
          />
          <MetricCard
            label="Current building load"
            icon={Building2}
            value={value(snapshot.buildingLoadKw)}
            unit="kW"
            provenance="simulated"
            status={withStatus()}
            hint="Excludes EV charging"
          />
          <MetricCard
            label="Total EV load"
            icon={Zap}
            value={value(m.evLoad)}
            unit="kW"
            provenance="simulated"
            status={withStatus()}
            hint={`${m.activeSessions} vehicles drawing power`}
          />
          <MetricCard
            label="EV charging headroom"
            icon={Battery}
            value={value(m.headroom)}
            unit="kW"
            provenance="derived"
            status={withStatus(m.headroom <= 0 ? 'critical' : 'ok')}
            hint="Limit − building − EV (demo inputs)"
          />
          <MetricCard
            label="Feeder utilization"
            icon={Gauge}
            value={value(m.utilisation)}
            unit="%"
            progress={unavailable ? undefined : m.utilisation}
            provenance="derived"
            status={withStatus(m.utilisation >= 100 ? 'critical' : 'ok')}
            hint="(Building + EV) ÷ limit"
          />
          <MetricCard
            label="Active charging sessions"
            icon={Activity}
            value={value(m.activeSessions, 0)}
            provenance="simulated"
            status={withStatus()}
            hint={`${snapshot.sessions.length - m.activeSessions} more waiting`}
          />
          <MetricCard
            label="Pending charging requests"
            icon={Hourglass}
            value={value(m.pending, 0)}
            provenance="simulated"
            status={withStatus()}
            hint="Awaiting scheduling"
          />
          <MetricCard
            label="Capacity alerts"
            icon={AlertTriangle}
            value={value(m.capacityAlerts, 0)}
            provenance="simulated"
            status={withStatus(m.capacityAlerts > 0 ? 'warning' : 'ok')}
            hint="Open capacity-related alerts"
          />
        </div>
      </section>

      {/* Charts + alerts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <LoadChart
          variant="load"
          className="lg:col-span-2"
          data={unavailable ? [] : snapshot.series}
          limitKw={snapshot.safeLimitKw}
          nowLabel={timeFmt(snapshot.generatedAt)}
          status={dataStatus}
        />
        <PowerDistribution data={unavailable ? [] : m.distribution} status={dataStatus} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <LoadChart
          variant="headroom"
          className="lg:col-span-2"
          data={unavailable ? [] : snapshot.series}
          nowLabel={timeFmt(snapshot.generatedAt)}
          historyProvenance="derived"
          status={dataStatus}
        />
        <AlertPanel alerts={snapshot.alerts} now={now} status={dataStatus} />
      </div>

      <ActiveSessions sessions={snapshot.sessions} activity={snapshot.activity} status={dataStatus} />

      <div className="grid gap-4 lg:grid-cols-3">
        <RecentRequests requests={snapshot.requests} status={dataStatus} provenance="simulated" />
        <DeadlineRisks sessions={snapshot.sessions} status={dataStatus} provenance="derived" />
        <SchedulerStatus scheduler={snapshot.scheduler} status={dataStatus} provenance="simulated" />
      </div>
    </div>
  );
}