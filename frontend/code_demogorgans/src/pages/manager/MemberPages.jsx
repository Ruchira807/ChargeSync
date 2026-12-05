import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, IdCard, Search, UserX } from 'lucide-react';

import { useManagerCtx } from '../../layouts/RoleLayouts.jsx';
import {
  BookingStatus,
  ErrorBlock,
  LoadingBlock,
  PageTitle,
  RadialGauge,
  Section,
  SourceTag,
  Stat,
  StatusBadge,
  CHART,
  axisTick,
  tooltipStyle,
  fmtDate,
  fmtDT,
  fmtTime,
  hrs,
  inr,
  kw,
  kwh,
} from '../../components/cs/ui.jsx';
import Tabs from '../../components/common/Tabs.jsx';
import FindingsTable from '../../components/manager/Findings.jsx';
import BookingDetails from '../../components/manager/BookingDetails.jsx';
import { BAND_LABELS, BAND_TONES, STATUS_LABELS, STATUS_TONES } from '../../services/core/validation.js';
import { URGENCY_LABELS, URGENCY_TONES } from '../../services/core/urgency.js';
import { monthlySeries, powerComparison, sessionEnergy, sessionHours, sessionSourceLabel, socTrend } from '../../services/core/memberStats.js';

function Guard({ ctx, children }) {
  if (ctx.error && !ctx.view) return <ErrorBlock error={ctx.error} />;
  if (!ctx.view) return <LoadingBlock text="Loading members…" />;
  return children(ctx.view);
}

/** Prominent Member ID lookup. Exact ID → opens the profile; otherwise filters. */
function MemberSearch({ view, value, onChange, autoFocus }) {
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const submit = (e) => {
    e.preventDefault();
    const id = value.trim().toUpperCase();
    if (!id) return;
    if (view.memberById.has(id)) {
      setError(null);
      navigate(`/manager/members/${id}`);
      return;
    }
    const matches = view.members.filter((m) => `${m.memberId} ${m.account.name} ${m.account.email}`.toLowerCase().includes(value.trim().toLowerCase()));
    if (matches.length === 1) navigate(`/manager/members/${matches[0].memberId}`);
    else setError(matches.length ? null : `No member found for “${value}”.`);
  };
  return (
    <form onSubmit={submit} role="search" className="card p-3 sm:p-4">
      <label htmlFor="member-lookup" className="field-label">Member ID lookup</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <IdCard size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input id="member-lookup" autoFocus={autoFocus} className="input !min-h-12 pl-10 font-mono text-base uppercase" placeholder="CS-2026-00125 or name" value={value} onChange={(e) => { onChange(e.target.value); setError(null); }} aria-describedby={error ? 'member-lookup-error' : undefined} />
        </div>
        <button type="submit" className="btn btn-primary btn-lg"><Search size={18} aria-hidden="true" /> Open profile</button>
      </div>
      {error && <p id="member-lookup-error" className="mt-2 text-sm font-semibold text-critical-ink" role="alert">{error}</p>}
    </form>
  );
}

export function MembersPage() {
  const ctx = useManagerCtx();
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  return (
    <Guard ctx={ctx}>
      {(view) => {
        const needle = q.trim().toLowerCase();
        const rows = view.members.filter((m) => !needle || `${m.memberId} ${m.account.name} ${m.account.email} ${m.vehicles.map((v) => v.model).join(' ')}`.toLowerCase().includes(needle));
        return (
          <div className="space-y-6">
            <PageTitle title="EV users" lede="Registered members with their charging statistics, urgency profile and data-consistency score." />
            <MemberSearch view={view} value={q} onChange={setQ} autoFocus />
            <Section id="list" title={`Members (${rows.length})`} pad>
              <div className="table-scroll rounded-lg border border-line">
                <table className="table">
                  <thead>
                    <tr><th>Member ID</th><th>Name</th><th>Vehicle</th><th className="text-right">Sessions</th><th className="text-right">Energy</th><th>Urgency profile</th><th>Reliability</th><th>Validation</th><th>Registered</th></tr>
                  </thead>
                  <tbody>
                    {rows.map((m) => (
                      <tr key={m.memberId} className="cursor-pointer" onClick={() => navigate(`/manager/members/${m.memberId}`)}>
                        <td className="font-mono font-semibold"><Link to={`/manager/members/${m.memberId}`} onClick={(e) => e.stopPropagation()}>{m.memberId}</Link></td>
                        <td>{m.account.name}{!m.account.verified && <span className="block text-xs text-ink-muted">Unverified demo account</span>}</td>
                        <td>{m.vehicles[0] ? `${m.vehicles[0].model}` : <span className="text-ink-muted">Not registered</span>}</td>
                        <td className="text-right">{m.stats.totalSessions}</td>
                        <td className="text-right">{kwh(m.stats.lifetimeEnergyKwh, 0)}</td>
                        <td><StatusBadge tone={URGENCY_TONES[m.urgency.profileCategory]}>{URGENCY_LABELS[m.urgency.profileCategory]}</StatusBadge></td>
                        <td><span className="mr-2 font-mono font-bold">{m.reliability.overall ?? '—'}</span><StatusBadge tone={BAND_TONES[m.reliability.band]}>{BAND_LABELS[m.reliability.band]}</StatusBadge></td>
                        <td><StatusBadge tone={STATUS_TONES[m.validationStatus]}>{STATUS_LABELS[m.validationStatus]}</StatusBadge></td>
                        <td className="whitespace-nowrap">{fmtDate(m.account.createdAt)}</td>
                      </tr>
                    ))}
                    {!rows.length && <tr><td colSpan={9} className="py-10 text-center text-sm text-ink-muted">No members match.</td></tr>}
                  </tbody>
                </table>
              </div>
            </Section>
          </div>
        );
      }}
    </Guard>
  );
}

/* ------------------------------ profile tabs ------------------------------ */

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'history', label: 'Charging History' },
  { key: 'bookings', label: 'Booking History' },
  { key: 'urgency', label: 'Urgency Analysis' },
  { key: 'reliability', label: 'Vehicle Reliability' },
  { key: 'validation', label: 'Validation Alerts' },
];

function ChartBox({ label, children, height = 'h-64' }) {
  return (
    <div className={`${height} w-full`} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
    </div>
  );
}

function OverviewTab({ m }) {
  const s = m.stats;
  const months = monthlySeries(m.sessions, 6);
  const v = m.vehicles[0];
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <Section id="info" title="Member information">
          <dl className="space-y-2 text-sm">
            {[
              ['Member ID', <span className="font-mono font-semibold">{m.memberId}</span>],
              ['Name', m.account.name],
              ['Email', m.account.email],
              ['Registration date', fmtDate(m.account.createdAt)],
              ['Account', m.account.verified ? 'Verified' : 'Unverified demo account'],
              ['Vehicle', v ? `${v.model} (${v.id})` : 'Not registered'],
              ['Battery capacity', v ? kwh(v.batteryKwh) : '—'],
              ['Maximum charging power', v ? kw(v.maxChargeKw) : '—'],
            ].map(([k, val]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-line pb-2 last:border-0"><dt className="text-ink-muted">{k}</dt><dd className="text-right font-medium">{val}</dd></div>
            ))}
          </dl>
          {v?.specChanges?.length > 0 && <p className="mt-3 rounded-md bg-warning-tint p-2 text-xs text-warning-ink">Vehicle spec changed {v.specChanges.length}× — see Validation Alerts.</p>}
        </Section>
        <Section id="stats" title="Charging statistics" className="lg:col-span-2" actions={s.simulatedShare > 0 ? <SourceTag kind="simulated" /> : null}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Stat label="Lifetime energy" value={kwh(s.lifetimeEnergyKwh, 0)} />
            <Stat label="Total sessions" value={s.totalSessions} />
            <Stat label="Average duration" value={hrs(s.avgHours)} />
            <Stat label="Total duration" value={hrs(s.totalHours)} />
            <Stat label="Average energy / session" value={kwh(s.avgEnergyKwh)} />
            <Stat label="Last session" value={s.lastSession ? fmtDate(s.lastSession.startedAt) : '—'} />
            <Stat label="Completed bookings" value={s.completedBookings} />
            <Stat label="Cancelled bookings" value={s.cancelledBookings} />
            <Stat label="Rejected bookings" value={s.rejectedBookings} />
          </div>
        </Section>
      </div>
      <Section id="behaviour" title="Charging behaviour">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Urgent requests" value={`${m.urgency.counts.high + m.urgency.counts.moderate}`} note={`${m.urgency.counts.high} high · ${m.urgency.counts.moderate} moderate`} />
          <Stat label="Normal requests" value={m.urgency.counts.normal} />
          <Stat label="Avg. time between sessions" value={s.avgDaysBetweenSessions != null ? `${s.avgDaysBetweenSessions} days` : '—'} />
          <Stat label="Average starting SOC" value={s.avgStartSoc != null ? `${s.avgStartSoc}%` : '—'} />
          <Stat label="Average target SOC" value={s.avgTargetSoc != null ? `${s.avgTargetSoc}%` : '—'} />
          <Stat label="Unusually high power requests" value={s.highPowerRequests} note="Above the vehicle’s registered limit" />
          <Stat label="Validation warnings (history)" value={s.validationWarnings} />
          <Stat label="Total spent (estimate)" value={inr(s.totalCostInr)} />
        </div>
      </Section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section id="monthly" title="Monthly energy consumption">
          <ChartBox label="Bar chart of monthly energy consumption">
            <BarChart data={months} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" tick={axisTick} tickLine={false} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} unit=" kWh" width={64} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} kWh`, 'Energy']} />
              <Bar dataKey="energyKwh" fill={CHART.emerald} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ChartBox>
        </Section>
        <Section id="frequency" title="Charging frequency over time">
          <ChartBox label="Line chart of charging sessions per month">
            <LineChart data={months} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
              <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" tick={axisTick} tickLine={false} />
              <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} width={40} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => [v, 'Sessions']} />
              <Line type="monotone" dataKey="sessions" stroke={CHART.forest} strokeWidth={2.5} dot={{ r: 4, fill: CHART.forest }} />
            </LineChart>
          </ChartBox>
        </Section>
      </div>
    </div>
  );
}

function HistoryTab({ m }) {
  const rows = [...m.sessions].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
  const soc = socTrend(m.sessions);
  const power = powerComparison(m.sessions);
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Section id="soc" title="SOC trends" subtitle="Start and end SOC per session (last 20)">
          <ChartBox label="Line chart of start and end SOC per session">
            <LineChart data={soc} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
              <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tick={axisTick} tickLine={false} />
              <YAxis domain={[0, 100]} tick={axisTick} tickLine={false} axisLine={false} unit="%" width={44} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="startSoc" name="Start SOC" stroke={CHART.amber} strokeWidth={2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="endSoc" name="End SOC" stroke={CHART.emerald} strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ChartBox>
        </Section>
        <Section id="power" title="Requested vs actual power" subtitle="Actual = measured average where telemetry exists">
          <ChartBox label="Bar chart comparing requested, allocated and measured power per session">
            <BarChart data={power} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
              <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tick={axisTick} tickLine={false} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} unit=" kW" width={52} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="requestedKw" name="Requested" fill={CHART.mint} radius={[4, 4, 0, 0]} />
              <Bar dataKey="allocatedKw" name="Allocated" fill={CHART.emerald} radius={[4, 4, 0, 0]} />
              <Bar dataKey="measuredKw" name="Measured avg" fill={CHART.forest} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartBox>
        </Section>
      </div>
      <Section id="sessions" title={`Charging sessions (${rows.length})`} pad>
        <div className="table-scroll rounded-lg border border-line">
          <table className="table table-compact">
            <thead><tr><th>Date</th><th>Session</th><th>Port</th><th className="text-right">Energy</th><th className="text-right">Duration</th><th className="text-right">Start SOC</th><th className="text-right">Final SOC</th><th className="text-right">Requested / allocated</th><th className="text-right">Cost</th><th>Data</th></tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td className="whitespace-nowrap">{fmtDT(s.startedAt)}</td>
                  <td className="font-mono text-xs">{s.id}</td>
                  <td>{s.portId}</td>
                  <td className="text-right">{kwh(sessionEnergy(s))}</td>
                  <td className="text-right">{hrs(sessionHours(s))}</td>
                  <td className="text-right">{s.startSoc}%</td>
                  <td className="text-right">{s.endSoc != null ? `${s.endSoc}%` : '—'}</td>
                  <td className="text-right">{kw(s.requestedKw)} / {kw(s.allocatedKw)}</td>
                  <td className="text-right">{inr(s.costInr)}</td>
                  <td>{s.source === 'simulated' ? <SourceTag kind="simulated" /> : <span className="badge badge-neutral">{sessionSourceLabel(s)}</span>}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={10} className="py-8 text-center text-sm text-ink-muted">No charging sessions yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

function BookingsTab({ m, onOpen }) {
  const rows = [...m.bookings].sort((a, b) => new Date(b.slotStart) - new Date(a.slotStart));
  return (
    <Section id="bk" title={`Bookings (${rows.length})`} subtitle="Includes the newest requests alongside previous history" pad>
      <div className="table-scroll rounded-lg border border-line">
        <table className="table table-compact">
          <thead><tr><th>Booking</th><th>Slot</th><th>Port</th><th className="text-right">SOC</th><th className="text-right">Battery</th><th className="text-right">Limit</th><th>Urgency</th><th>Status</th><th><span className="sr-only">Open</span></th></tr></thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <td className="font-mono text-xs font-semibold">{b.id}</td>
                <td className="whitespace-nowrap">{fmtDT(b.slotStart)} – {fmtTime(b.slotEnd)}</td>
                <td>{b.portId}</td>
                <td className="text-right whitespace-nowrap">{b.currentSoc}% → {b.targetSoc}%</td>
                <td className="text-right">{kwh(b.batteryKwh)}</td>
                <td className="text-right">{kw(b.chargerLimitKw)}</td>
                <td>{b.urgency && <StatusBadge tone={URGENCY_TONES[b.urgency.category]}>{URGENCY_LABELS[b.urgency.category]}</StatusBadge>}</td>
                <td><BookingStatus status={b.status} /></td>
                <td><button type="button" className="btn btn-ghost btn-sm" onClick={() => onOpen(b.id)}>Details</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function UrgencyTab({ m, config }) {
  const u = m.urgency;
  const r = config.urgency;
  const urgent = m.bookings.filter((b) => b.urgency && b.urgency.category !== 'normal').sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 12);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Urgent requests, last 7 days" value={u.urgent7} note={`of ${u.total7} requests`} />
        <Stat label="Urgent requests, last 30 days" value={u.urgent30} note={`of ${u.total30} requests`} />
        <Stat label="Share classified urgent" value={`${u.urgentPct}%`} note={`of ${u.total} requests`} />
        <Stat label="Overall pattern" value={<StatusBadge tone={URGENCY_TONES[u.profileCategory]}>{URGENCY_LABELS[u.profileCategory]}</StatusBadge>} />
        <Stat label="Repeated urgent requests" value={u.repeatedUrgent ? 'Yes' : 'No'} note={`≥ ${r.repeatedUrgentCount30d} urgent in 30 days`} />
      </div>
      <Section id="trend" title="Historical urgency trend" subtitle="Requests per week, by category (last 12 weeks)">
        <ChartBox label="Stacked bar chart of weekly request urgency">
          <BarChart data={u.trend} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="week" tick={axisTick} tickLine={false} />
            <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} width={36} />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="normal" name="Normal" stackId="u" fill={CHART.emerald} />
            <Bar dataKey="moderate" name="Moderate" stackId="u" fill={CHART.amber} />
            <Bar dataKey="high" name="High" stackId="u" fill={CHART.red} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartBox>
      </Section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section id="rules" title="Documented urgency rules">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>Starting SOC ≤ {r.veryLowSoc}% → +2; ≤ {r.lowSoc}% → +1</li>
            <li>Time before departure &lt; {r.shortWindowH} h → +2; &lt; {r.mediumWindowH} h → +1</li>
            <li>Energy need ≥ {Math.round(r.highEnergyShare * 100)}% of the battery → +1</li>
            <li>Scheduler urgency ratio ≥ {r.highRatio} → +2; ≥ {r.mediumRatio} → +1</li>
            <li>Target not achievable before departure → +1</li>
            <li><strong>High</strong> ≥ {r.highPoints} pts · <strong>Moderate</strong> ≥ {r.moderatePoints} pts · otherwise <strong>Normal</strong></li>
          </ul>
          <p className="mt-3 rounded-md bg-canvas p-2 text-xs text-ink-soft">This is a behavioural insight for planning (e.g. reserving capacity at peak times). It never penalises a member or changes their scheduler priority.</p>
        </Section>
        <Section id="urgentlist" title="Recent urgent requests">
          <ul className="space-y-2">
            {urgent.map((b) => (
              <li key={b.id} className="rounded-lg border border-line p-2.5 text-sm">
                <div className="flex items-center justify-between gap-2"><span className="font-mono text-xs font-semibold">{b.id} · {fmtDate(b.createdAt)}</span><StatusBadge tone={URGENCY_TONES[b.urgency.category]}>{URGENCY_LABELS[b.urgency.category]} ({b.urgency.points} pts)</StatusBadge></div>
                <p className="mt-1 text-xs text-ink-muted">{b.urgency.factors.map((f) => f.label).join(' · ')}</p>
              </li>
            ))}
            {!urgent.length && <li className="text-sm text-ink-muted">No urgent requests recorded.</li>}
          </ul>
        </Section>
      </div>
    </div>
  );
}

function ReliabilityTab({ m, config }) {
  const rel = m.reliability;
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <Section id="score" title="Vehicle reliability score" subtitle="Charging-data trust, 0–100">
          <div className="flex flex-col items-center">
            <RadialGauge label="Overall score" value={rel.overall} max={100} unit="pts" percent={rel.overall ?? 0} tone={rel.band === 'high' ? 'success' : rel.band === 'moderate' ? 'warning' : rel.band === 'verify' ? 'critical' : 'forest'} statusText={BAND_LABELS[rel.band]} size={160} />
          </div>
          <ul className="mt-4 space-y-1 text-xs text-ink-soft">
            <li><span className="dot dot-available mr-1.5" aria-hidden="true" />{config.reliability.highThreshold}–100: High data consistency</li>
            <li><span className="dot dot-occupied mr-1.5" aria-hidden="true" />{config.reliability.moderateThreshold}–{config.reliability.highThreshold - 1}: Moderate data consistency</li>
            <li><span className="dot dot-fault mr-1.5" aria-hidden="true" />Below {config.reliability.moderateThreshold}: Needs verification</li>
          </ul>
          <p className="mt-3 text-xs text-ink-muted">Thresholds are demonstration values, configurable in Settings.</p>
        </Section>
        <Section id="params" title="Parameter scores" className="lg:col-span-2" subtitle="Each starts at 100. Unreviewed warning −10, flagged −25; “verified correct” reviews remove the deduction. Missing telemetry is not scored.">
          <ul className="space-y-3">
            {rel.params.map((p) => (
              <li key={p.key}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium">{p.label}</span>
                  <span className="font-mono font-bold">{p.score == null ? <span className="text-xs font-normal text-ink-muted">Not scored — insufficient data</span> : p.score}</span>
                </div>
                {p.score != null && <div className="progress mt-1"><span style={{ width: `${p.score}%`, background: p.score >= config.reliability.highThreshold ? undefined : p.score >= config.reliability.moderateThreshold ? 'var(--color-warning)' : 'var(--color-critical)' }} /></div>}
                <p className="mt-0.5 text-xs text-ink-muted">{p.checked} checked{p.insufficient ? ` · ${p.insufficient} without telemetry` : ''}</p>
                {p.deductions.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-critical-ink">
                    {p.deductions.slice(0, 4).map((d, i) => <li key={i}>−{d.points}: {d.reason}</li>)}
                    {p.deductions.length > 4 && <li>…and {p.deductions.length - 4} more</li>}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </Section>
      </div>
      <p className="text-xs text-ink-muted">Simulated history records are labelled “Simulated”. An unusual value is not proof of fraud; use Validation Alerts to inspect and resolve each record.</p>
    </div>
  );
}

export function MemberProfilePage() {
  const ctx = useManagerCtx();
  const { memberId } = useParams();
  const [params, setParams] = useSearchParams();
  const [lookup, setLookup] = useState('');
  const [detail, setDetail] = useState(null);
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'overview';
  const setTab = (t) => setParams({ tab: t }, { replace: true });

  return (
    <Guard ctx={ctx}>
      {(view) => {
        const m = view.memberById.get(String(memberId).toUpperCase());
        if (!m) {
          return (
            <div className="space-y-6">
              <MemberSearch view={view} value={lookup} onChange={setLookup} />
              <div className="card card-pad py-12 text-center">
                <UserX className="mx-auto text-ink-muted" aria-hidden="true" />
                <p className="mt-2 font-semibold">No member with ID {memberId}</p>
                <Link to="/manager/members" className="btn btn-secondary mt-4">Back to EV users</Link>
              </div>
            </div>
          );
        }
        const open = m.bookings.filter((b) => ['pending', 'approved', 'active'].includes(b.status));
        return (
          <div className="space-y-6">
            <Link to="/manager/members" className="inline-flex items-center gap-1 text-sm font-medium no-underline"><ArrowLeft size={16} aria-hidden="true" /> EV users</Link>
            <MemberSearch view={view} value={lookup} onChange={setLookup} />

            <section className="card overflow-hidden" aria-label="Profile summary">
              <div className="flex flex-col gap-4 bg-brand-forest p-5 text-white md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="font-mono text-sm text-white/80">{m.memberId}</p>
                  <h1 className="text-2xl font-bold">{m.account.name}</h1>
                  <p className="text-sm text-white/80">{m.vehicles[0]?.model ?? 'No vehicle registered'} · member since {fmtDate(m.account.createdAt)}</p>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3">
                  <span className="text-4xl font-bold tabular">{m.reliability.overall ?? '—'}</span>
                  <span className="text-sm leading-tight">Reliability score<br /><span className="font-semibold">{BAND_LABELS[m.reliability.band]}</span></span>
                </div>
              </div>
              <dl className="grid grid-cols-2 divide-line p-4 sm:grid-cols-3 lg:grid-cols-6">
                <div className="p-2"><dt className="text-xs text-ink-muted">Total sessions</dt><dd className="text-lg font-bold">{m.stats.totalSessions}</dd></div>
                <div className="p-2"><dt className="text-xs text-ink-muted">Total energy</dt><dd className="text-lg font-bold">{kwh(m.stats.lifetimeEnergyKwh, 0)}</dd></div>
                <div className="p-2"><dt className="text-xs text-ink-muted">Urgency category</dt><dd className="mt-1"><StatusBadge tone={URGENCY_TONES[m.urgency.profileCategory]}>{URGENCY_LABELS[m.urgency.profileCategory]}</StatusBadge></dd></div>
                <div className="p-2"><dt className="text-xs text-ink-muted">Validation status</dt><dd className="mt-1"><StatusBadge tone={STATUS_TONES[m.validationStatus]}>{STATUS_LABELS[m.validationStatus]}</StatusBadge></dd></div>
                <div className="p-2"><dt className="text-xs text-ink-muted">Open bookings</dt><dd className="text-lg font-bold">{open.length}</dd></div>
                <div className="p-2"><dt className="text-xs text-ink-muted">Vehicle</dt><dd className="text-sm font-semibold">{m.vehicles[0]?.id ?? '—'}</dd></div>
              </dl>
              {open.length > 0 && (
                <div className="border-t border-line px-4 py-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Current requests</p>
                  <div className="flex flex-wrap gap-2">
                    {open.map((b) => (
                      <button key={b.id} type="button" className="chip" onClick={() => setDetail(b.id)}>
                        <span className="font-mono text-xs">{b.id}</span> {b.portId} · {fmtDT(b.slotStart)} <BookingStatus status={b.status} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <Tabs id="mp" label="Member profile sections" tabs={TABS.map((t) => (t.key === 'validation' ? { ...t, count: m.findings.filter((f) => (f.status === 'FLAGGED' || f.status === 'WARNING') && !view.resolutions[f.key]).length } : t))} value={tab} onChange={setTab} />
            <div role="tabpanel" id="mp-panel" aria-labelledby={`mp-tab-${tab}`}>
              {tab === 'overview' && <OverviewTab m={m} />}
              {tab === 'history' && <HistoryTab m={m} />}
              {tab === 'bookings' && <BookingsTab m={m} onOpen={setDetail} />}
              {tab === 'urgency' && <UrgencyTab m={m} config={view.config} />}
              {tab === 'reliability' && <ReliabilityTab m={m} config={view.config} />}
              {tab === 'validation' && (
                <Section id="val" title="Validation alerts" subtitle="Inspect and resolve flagged records — every review is written to the audit trail.">
                  <FindingsTable findings={m.findings} resolutions={view.resolutions} user={ctx.user} showMember={false} />
                </Section>
              )}
            </div>
            {detail && <BookingDetails bookingId={detail} view={view} user={ctx.user} onClose={() => setDetail(null)} />}
          </div>
        );
      }}
    </Guard>
  );
}
