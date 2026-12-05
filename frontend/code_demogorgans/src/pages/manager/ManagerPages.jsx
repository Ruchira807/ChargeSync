import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Activity,
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  CircleOff,
  ClipboardList,
  Clock,
  Gauge,
  Inbox,
  LayoutGrid,
  List,
  PauseCircle,
  Play,
  PlayCircle,
  Plug,
  PlugZap,
  Plus,
  RotateCcw,
  Save,
  Search,
  StopCircle,
  XCircle,
  Zap,
} from 'lucide-react';

import { useManagerCtx } from '../../layouts/RoleLayouts.jsx';
import {
  BookingStatus,
  ErrorBlock,
  ErrorNotice,
  Feasibility,
  KpiTile,
  LoadingBlock,
  PageTitle,
  Section,
  SourceTag,
  Stat,
  StatusBadge,
  CHART,
  axisTick,
  tooltipStyle,
  fmtDT,
  fmtTime,
  kw,
  kwh,
} from '../../components/cs/ui.jsx';
import { PowerGauges, PowerTable } from '../../components/manager/PowerPanel.jsx';
import { PortGrid, PortTable } from '../../components/manager/Ports.jsx';
import PriorityTable from '../../components/manager/PriorityTable.jsx';
import BookingDetails from '../../components/manager/BookingDetails.jsx';
import { DateNav, Legend, SlotLists, TimelineGrid } from '../../components/manager/ScheduleTimeline.jsx';
import FindingsTable from '../../components/manager/Findings.jsx';
import {
  AddEVRequestModal,
  DepartSessionModal,
  ReviseDeadlineModal,
  ScenarioBenchmarkPanel,
  SiteAndTickBar,
} from '../../components/manager/BackendControls.jsx';
import Tabs from '../../components/common/Tabs.jsx';
import Modal from '../../components/common/Modal.jsx';
import Button from '../../components/common/Button.jsx';
import { chargeSync } from '../../services/chargeSyncService.js';
import { simulatedBuildingLoadKw } from '../../services/hardware/telemetryAdapter.js';
import { useAction } from '../../hooks/useChargeSync.js';
import { EDITABLE_RULES, getPath } from '../../config/rules.js';
import { BAND_LABELS, BAND_TONES } from '../../services/core/validation.js';
import { USE_MOCK } from '../../services/api.js';
import AuditLogs from '../AuditLogs.jsx';
import LegacySettings from '../Settings.jsx';

/** Guard: shows loading / error until the shared data is ready. */
function useView() {
  const ctx = useManagerCtx();
  return ctx;
}
function Guard({ ctx, children }) {
  if (ctx.error && !ctx.view) return <ErrorBlock error={ctx.error} onRetry={() => window.location.reload()} />;
  if (!ctx.view) return <LoadingBlock text="Loading live site data…" />;
  return children(ctx.view);
}

/** Opens BookingDetails from ?booking=ID and marks related notifications read. */
function useBookingParam(view) {
  const [params, setParams] = useSearchParams();
  const id = params.get('booking');
  useEffect(() => {
    if (!id || !view) return;
    const ids = view.notifications.filter((n) => n.bookingId === id && !n.read).map((n) => n.id);
    if (ids.length) chargeSync.markNotificationsRead('manager', ids);
  }, [id, view]);
  const open = (bookingId) => {
    const next = new URLSearchParams(params);
    next.set('booking', bookingId);
    setParams(next, { replace: false });
  };
  const close = () => {
    const next = new URLSearchParams(params);
    next.delete('booking');
    setParams(next, { replace: true });
  };
  return { id, open, close };
}

/* ================================ KPI strip ================================ */

export function KpiStrip({ view }) {
  const k = view.kpis;
  const s = view.scheduler;
  const remainingShare = s.headroomKw > 0 ? s.remainingKw / s.headroomKw : 0;
  return (
    <section aria-label="Key metrics" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
      <KpiTile icon={Plug} label="Total Charging Ports" value={k.totalPorts} tone="forest" status={k.faultPorts ? <StatusBadge tone="critical">{k.faultPorts} unavailable</StatusBadge> : <StatusBadge tone="success">All online</StatusBadge>} to="/manager/ports" />
      <KpiTile icon={CheckCircle2} label="Available Ports" value={k.availablePorts} status={<StatusBadge tone={k.availablePorts ? 'success' : 'warning'}>{k.availablePorts ? 'Ready to charge' : 'None free'}</StatusBadge>} to="/manager/ports" />
      <KpiTile icon={PlugZap} label="Connected / Occupied" value={k.occupiedPorts} tone="warning" status={<StatusBadge tone="warning">Occupied</StatusBadge>} to="/manager/ports" />
      <KpiTile icon={Gauge} label="Remaining Power Capacity" value={k.remainingKw.toFixed(1)} unit="kW" status={<StatusBadge tone={s.feederBreach ? 'critical' : remainingShare <= 0.1 ? 'critical' : remainingShare <= 0.25 ? 'warning' : 'success'}>{s.feederBreach ? 'Feeder overload' : remainingShare <= 0.1 ? 'Almost full' : remainingShare <= 0.25 ? 'Running low' : 'Headroom available'}</StatusBadge>} note={`of ${kw(s.headroomKw)}`} to="/manager/power" />
      <KpiTile icon={Zap} label="Total Allocated EV Load" value={k.evLoadKw.toFixed(1)} unit="kW" tone="forest" status={<StatusBadge tone="info">Scheduler allocation</StatusBadge>} to="/manager/power" />
      <KpiTile icon={Activity} label="Active Charging Sessions" value={k.activeSessions} status={<StatusBadge tone={k.activeSessions ? 'success' : 'neutral'}>{k.activeSessions ? 'In progress' : 'Idle'}</StatusBadge>} to="/manager/sessions" />
      <KpiTile icon={ClipboardList} label={view.isBackend ? 'Queued Sessions' : 'Pending Charging Requests'} value={k.pendingRequests} tone={k.pendingRequests ? 'warning' : 'emerald'} status={<StatusBadge tone={k.pendingRequests ? 'warning' : 'success'}>{k.pendingRequests ? 'Waiting in queue' : 'Queue clear'}</StatusBadge>} to="/manager/requests" />
    </section>
  );
}

/* ================================ Overview ================================= */

export function ManagerOverview() {
  const ctx = useView();
  const navigate = useNavigate();
  const [detail, setDetail] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  return (
    <Guard ctx={ctx}>
      {(view) => {
        const timeline = view.timeline(new Date());
        const hour = new Date().getHours();
        const isBackend = Boolean(view.isBackend);
        return (
          <div className="space-y-6">
            <PageTitle
              eyebrow={isBackend ? `Live FastAPI backend · ${view.siteConfig?.site_name}` : view.reading.source === 'simulated' ? 'Demo site · simulated readings' : 'Live site'}
              title={`${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}, ${ctx.user.name.split(' ')[0]}`}
              lede="Complete overview of charging infrastructure and intelligent power allocation."
              actions={
                <>
                  {isBackend && (
                    <Button leftIcon={Plus} onClick={() => setAddOpen(true)}>Add EV Request</Button>
                  )}
                  <Link to="/manager/requests" className="btn btn-secondary"><ClipboardList size={16} aria-hidden="true" /> {isBackend ? `Sessions (${view.bookings.length})` : `Review requests (${view.kpis.pendingRequests})`}</Link>
                  <Link to="/manager/priority" className="btn btn-secondary"><CalendarClock size={16} aria-hidden="true" /> Priority scheduler</Link>
                </>
              }
            />

            <KpiStrip view={view} />

            {isBackend && (
              <SiteAndTickBar
                view={view}
                onRefresh={ctx.refresh}
                onOpenAddEV={() => setAddOpen(true)}
              />
            )}

            <Section id="power" title="Power load visualization" subtitle={`Site limit ${kw(view.scheduler.siteLimitKw)} · headroom = max(0, limit − reserve − building)`} actions={<SourceTag kind={isBackend ? 'backend' : 'simulated'} />}>
              <PowerGauges view={view} />
              <div className="mt-6"><PowerTable view={view} /></div>
            </Section>

            <div className="grid gap-6 xl:grid-cols-3">
              <Section id="ports" title="Charging port overview" subtitle="Green available · amber occupied · red fault" className="xl:col-span-2" actions={<Link to="/manager/ports" className="btn btn-ghost btn-sm">All ports <ArrowRight size={14} aria-hidden="true" /></Link>}>
                <PortGrid ports={view.ports} user={ctx.user} showActions={!isBackend} gridClass="sm:grid-cols-2" />
              </Section>
              <Section id="incoming" title={isBackend ? 'Live sessions' : 'Incoming bookings'} subtitle={isBackend ? 'Synced with SQLite backend' : 'Live — no refresh needed'} actions={<Link to="/manager/requests" className="btn btn-ghost btn-sm">Open <ArrowRight size={14} aria-hidden="true" /></Link>}>
                {(isBackend ? view.bookings.filter((b) => ['queued', 'charging', 'paused'].includes(b.status)) : view.pending).length ? (
                  <ul className="space-y-2">
                    {(isBackend ? view.bookings.filter((b) => ['queued', 'charging', 'paused'].includes(b.status)) : view.pending).slice(0, 6).map((b) => (
                      <li key={b.id}>
                        <button type="button" onClick={() => isBackend ? navigate('/manager/sessions') : setDetail(b.id)} className="w-full rounded-lg border border-line p-3 text-left transition-colors hover:border-brand-cyan hover:bg-brand-blue-tint/40">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-sm font-semibold">{isBackend ? `${b.evId} (#${b.id})` : b.memberId}</span>
                            <BookingStatus status={b.status} />
                          </div>
                          <p className="mt-1 text-sm">{b.name} · {b.portId} {isBackend ? `· Trust ${Number(b.trustScore).toFixed(2)}` : `· ${b.vehicleId}`}</p>
                          <p className="text-xs text-ink-muted">{Math.round(b.currentSoc)}%→{Math.round(b.targetSoc)}% · {isBackend ? `${kw(b.allocatedKw, 2)} alloc · Rem ${kwh(b.requiredEnergyKwh, 2)}` : `${fmtDT(b.slotStart)} – ${fmtTime(b.slotEnd)}`}</p>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-8 text-center text-sm text-ink-muted"><Inbox className="mx-auto mb-2" aria-hidden="true" />{isBackend ? 'No active or queued sessions.' : 'No pending requests.'}</p>
                )}
              </Section>
            </div>

            <Section id="prio" title="Priority scheduling (top 5)" subtitle="Actual ranking produced by the scheduler — expand a row for details" actions={<Link to="/manager/priority" className="btn btn-ghost btn-sm">Full ranking <ArrowRight size={14} aria-hidden="true" /></Link>}>
              <PriorityTable items={view.priority} config={view.config} limit={5} compact />
            </Section>

            <Section id="today" title="Today's charging schedule" subtitle="Click a booked slot for details" actions={<Link to="/manager/schedule" className="btn btn-ghost btn-sm">Open schedule <ArrowRight size={14} aria-hidden="true" /></Link>}>
              <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Total slots today" value={timeline.totals.total} note={`${view.ports.length} ports × 24 h`} />
                <Stat label="Booked slots" value={timeline.totals.booked} />
                <Stat label="Available slots" value={timeline.totals.available} note={`${timeline.totals.freeFutureSlots} still ahead`} />
                <Stat label="Remaining charging capacity" value={kwh(timeline.totals.remainingKwh, 0)} note="Rest of today, within headroom" />
              </div>
              <Legend />
              <div className="mt-3"><TimelineGrid timeline={timeline} onSelectBooking={setDetail} /></div>
            </Section>

            <div className="grid gap-6 lg:grid-cols-2">
              <Section id="alerts" title={isBackend ? 'Recent scheduling ticks' : 'Alerts & notifications'} actions={<Link to="/manager/notifications" className="btn btn-ghost btn-sm">All <ArrowRight size={14} aria-hidden="true" /></Link>}>
                <ul className="space-y-2">
                  {view.notifications.slice(0, 5).map((n) => (
                    <li key={n.id} className="flex items-start gap-3 rounded-lg border border-line p-3 text-sm">
                      <Bell size={16} className={`mt-0.5 shrink-0 ${n.read ? 'text-ink-muted' : 'text-brand-blue'}`} aria-hidden="true" />
                      <div className="min-w-0 flex-1"><p className="font-semibold">{n.title}{!n.read && <span className="ml-2 badge badge-info !py-0">New</span>}</p><p className="text-ink-soft">{n.body}</p><p className="text-xs text-ink-muted">{fmtDT(n.at)}</p></div>
                      {n.bookingId && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDetail(n.bookingId)}>View</button>}
                    </li>
                  ))}
                  {!view.notifications.length && <li className="text-sm text-ink-muted">No tick logs recorded yet. Run a scheduling tick to view results.</li>}
                </ul>
              </Section>
              <Section id="trust" title={isBackend ? 'Driver trust scores' : 'Member data consistency'} actions={<Link to="/manager/members" className="btn btn-ghost btn-sm">All users <ArrowRight size={14} aria-hidden="true" /></Link>}>
                <ul className="divide-y divide-line">
                  {view.members.map((m) => (
                    <li key={m.memberId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <button type="button" className="text-left" onClick={() => navigate(`/manager/members/${m.memberId}`)}>
                        <span className="font-semibold">{m.account.name}</span> <span className="font-mono text-xs text-ink-muted">{m.memberId}</span>
                      </button>
                      {isBackend ? (
                        <span className="flex items-center gap-2">
                          <span className="font-mono font-bold tabular">{Number(m.userProfile?.trust_score ?? 0.5).toFixed(2)}</span>
                          <StatusBadge tone={m.userProfile?.trust_score >= 0.5 ? 'success' : m.userProfile?.trust_score >= 0.3 ? 'warning' : 'critical'}>
                            {m.userProfile?.late_departures ?? 0} late
                          </StatusBadge>
                        </span>
                      ) : (
                        <span className="flex items-center gap-2"><span className="font-mono font-bold tabular">{m.reliability.overall ?? '—'}</span><StatusBadge tone={BAND_TONES[m.reliability.band]}>{BAND_LABELS[m.reliability.band]}</StatusBadge></span>
                      )}
                    </li>
                  ))}
                  {!view.members.length && <li className="py-4 text-sm text-ink-muted">No registered users yet. Add an EV request to auto-create a driver profile (starts at 0.50 trust).</li>}
                </ul>
              </Section>
            </div>
            {detail && <BookingDetails bookingId={detail} view={view} user={ctx.user} onClose={() => setDetail(null)} />}
            {isBackend && (
              <AddEVRequestModal open={addOpen} onClose={() => setAddOpen(false)} users={view.users} onCreated={() => ctx.refresh?.()} />
            )}
          </div>
        );
      }}
    </Guard>
  );
}

/* ============================= Power monitoring ============================ */

export function PowerMonitoring() {
  const ctx = useView();
  return (
    <Guard ctx={ctx}>
      {(view) => {
        const s = view.scheduler;
        const isBackend = Boolean(view.isBackend);
        const now = Date.now();
        const series = isBackend
          ? [...(view.logs || [])].reverse().map((t) => ({
              t: new Date(t.tick_time).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
              building: Number(t.building_load_kw.toFixed(2)),
              ev: Number(t.total_ev_load_kw.toFixed(2)),
              site: Number(t.total_site_load_kw.toFixed(2)),
            }))
          : Array.from({ length: 37 }, (_, i) => {
              const t = now - (36 - i) * 10 * 60000;
              return { t: new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }), building: simulatedBuildingLoadKw(t) };
            });
        return (
          <div className="space-y-6">
            <PageTitle title="Power monitoring" lede="How much power is being consumed and how much is available. EV allocations come from the priority scheduler and always stay within feeder safety limits." />
            {isBackend && <SiteAndTickBar view={view} onRefresh={ctx.refresh} />}
            <Section id="gauges" title="Live power gauges" actions={<SourceTag kind={isBackend ? 'backend' : 'simulated'} />}>
              <PowerGauges view={view} size={150} />
            </Section>
            <div className="grid gap-6 xl:grid-cols-5">
              <Section id="dist" title="Power distribution" className="xl:col-span-3"><PowerTable view={view} /></Section>
              <Section id="formula" title="How the numbers are calculated" className="xl:col-span-2">
                <dl className="space-y-3 text-sm">
                  <div className="rounded-lg bg-canvas p-3 font-mono text-xs">Effective limit = {s.siteLimitKw} − {s.reserveKw} = <strong>{(s.effectiveLimitKw ?? (s.siteLimitKw - s.reserveKw)).toFixed(2)} kW</strong></div>
                  <div className="rounded-lg bg-canvas p-3 font-mono text-xs">Available EV power = max(0, effective − {s.buildingKw}) = <strong>{s.headroomKw} kW</strong></div>
                  <div className="rounded-lg bg-canvas p-3 font-mono text-xs">Total EV load = Σ allocations = <strong>{s.evLoadKw} kW</strong></div>
                  <div className="rounded-lg bg-canvas p-3 font-mono text-xs">Total site load = {s.buildingKw} + {s.evLoadKw} = <strong>{s.totalLoadKw} kW</strong> ({s.feederBreach ? `OVERLOAD +${s.overloadKw} kW` : 'Feeder Safe'})</div>
                </dl>
                <p className="mt-3 text-xs text-ink-muted">
                  {isBackend
                    ? 'Values are computed by the FastAPI scheduling engine and persisted in SQLite tick logs.'
                    : `Building load comes from the telemetry adapter: ${view.reading.source}.`}
                </p>
              </Section>
            </div>
            <Section id="trend" title={isBackend ? 'Schedule tick load history' : 'Building load trend (last 6 hours)'} subtitle={isBackend ? 'Persisted tick logs · dashed line = site feeder limit' : 'Simulated readings · dashed line = site limit'} actions={<SourceTag kind={isBackend ? 'backend' : 'simulated'} />}>
              {series.length ? (
                <div className="h-72 w-full" role="img" aria-label="Area chart of site load">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
                      <defs>
                        <linearGradient id="bl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={CHART.emerald} stopOpacity={0.35} /><stop offset="1" stopColor={CHART.emerald} stopOpacity={0.02} /></linearGradient>
                      </defs>
                      <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="t" tick={axisTick} tickLine={false} />
                      <YAxis domain={[0, Math.ceil(s.siteLimitKw * 1.15)]} tick={axisTick} tickLine={false} axisLine={false} unit=" kW" width={56} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <ReferenceLine y={s.siteLimitKw} stroke={CHART.red} strokeDasharray="6 4" label={{ value: 'Feeder limit', position: 'insideTopRight', fill: '#B91C1C', fontSize: 11 }} />
                      <Area type="monotone" dataKey="building" name="Building load (kW)" stroke={CHART.emerald} strokeWidth={2} fill="url(#bl)" />
                      {isBackend && <Area type="monotone" dataKey="site" name="Total site load (kW)" stroke={CHART.forest} strokeWidth={2} fillOpacity={0} />}
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="py-10 text-center text-sm text-ink-muted">No scheduling ticks executed yet. Click "Run Scheduling Tick" to record tick telemetry.</p>
              )}
            </Section>
          </div>
        );
      }}
    </Guard>
  );
}

/* ================================== Ports ================================== */

export function ChargingPortsPage() {
  const ctx = useView();
  const [mode, setMode] = useState('grid');
  return (
    <Guard ctx={ctx}>
      {(view) => (
        <div className="space-y-6">
          <PageTitle
            title="Charging port overview"
            lede="Distinguish available ports from connected ones at a glance. Completion times are estimates from allocated power."
            actions={
              <div className="flex rounded-lg border border-line bg-surface p-1" role="group" aria-label="View mode">
                <button type="button" className="chip !min-h-8 border-0 !py-1" aria-pressed={mode === 'grid'} onClick={() => setMode('grid')}><LayoutGrid size={14} aria-hidden="true" /> Grid</button>
                <button type="button" className="chip !min-h-8 border-0 !py-1" aria-pressed={mode === 'table'} onClick={() => setMode('table')}><List size={14} aria-hidden="true" /> Table</button>
              </div>
            }
          />
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Available" value={<span className="flex items-center gap-2"><span className="dot dot-available" aria-hidden="true" />{view.kpis.availablePorts}</span>} />
            <Stat label="Occupied / charging" value={<span className="flex items-center gap-2"><span className="dot dot-occupied" aria-hidden="true" />{view.kpis.occupiedPorts}</span>} />
            <Stat label="Fault / unavailable" value={<span className="flex items-center gap-2"><span className="dot dot-fault" aria-hidden="true" />{view.kpis.faultPorts}</span>} />
          </div>
          {mode === 'grid' ? <PortGrid ports={view.ports} user={ctx.user} /> : <Section pad><PortTable ports={view.ports} user={ctx.user} /></Section>}
        </div>
      )}
    </Guard>
  );
}

/* ============================= Priority scheduling ========================== */

export function PrioritySchedulingPage() {
  const ctx = useView();
  const [addOpen, setAddOpen] = useState(false);
  return (
    <Guard ctx={ctx}>
      {(view) => {
        const isBackend = Boolean(view.isBackend);
        return (
          <div className="space-y-6">
            <PageTitle
              title="Priority-based intelligent scheduling"
              lede={isBackend ? 'Trust-aware, fairness-weighted urgency scheduling with two-tier deadline enforcement and hard feeder capacity protection.' : 'Exactly why one EV is selected before another. This is the ranking the scheduler produces — the same one used to allocate power.'}
              actions={isBackend ? <Button leftIcon={Plus} onClick={() => setAddOpen(true)}>Add EV Request</Button> : null}
            />
            {isBackend && (
              <SiteAndTickBar view={view} onRefresh={ctx.refresh} onOpenAddEV={() => setAddOpen(true)} />
            )}
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="card card-pad lg:col-span-2">
                <p className="text-sm font-semibold">
                  {isBackend ? 'How the FastAPI scheduler ranks EVs (Trust-Aware Fairness Urgency)' : 'How the scheduler ranks requests (existing algorithm)'}
                </p>
                {isBackend ? (
                  <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-soft">
                    <li><strong>Required energy</strong> = battery capacity × (target SOC − current SOC) ÷ 100.</li>
                    <li><strong>Urgency (kW)</strong> = required energy ÷ remaining time before deadline.</li>
                    <li><strong>Trust multiplier</strong> = (0.70 + 0.30 × trust). New users start at 0.50; verified departures &gt; 15 min late deduct 0.10.</li>
                    <li><strong>Priority score</strong> = Urgency × (0.70 + 0.30 × Trust) + α × Waiting Hours.</li>
                    <li><strong>Two-tier deadline enforcement</strong>: Tier 0 (valid deadline) is always scheduled before Tier 1 (expired deadline demoted × 0.05), within {kw(view.scheduler.headroomKw)} available EV power.</li>
                  </ol>
                ) : (
                  <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-soft">
                    <li><strong>Energy required</strong> = battery capacity × (target SOC − current SOC) ÷ 100.</li>
                    <li><strong>Estimated charging time</strong> = energy ÷ (power limit × {Math.round(view.config.efficiency * 100)}% efficiency), using the lower of port, vehicle and requested limit.</li>
                    <li><strong>Priority score (urgency ratio)</strong> = estimated charging time ÷ available charging time before the slot ends. Higher = more urgent.</li>
                    <li><strong>Tie-break</strong>: equal scores are ordered by waiting time (longest first).</li>
                    <li><strong>Allocation</strong>: active sessions receive power in rank order, up to their limit, until headroom ({kw(view.scheduler.headroomKw)}) runs out; below {view.config.minOperatingKw} kW a session is paused.</li>
                  </ol>
                )}
              </div>
              <div className="card card-pad">
                <p className="text-sm font-semibold">Parameter roles</p>
                <ul className="mt-2 space-y-2 text-sm">
                  <li><span className="badge badge-warning">Urgency</span> Required kWh ÷ remaining time</li>
                  <li><span className="badge badge-info">Trust</span> Reliability weight (0.70 + 0.30 × trust)</li>
                  <li><span className="badge badge-neutral">Fairness</span> Waiting hours boost against starvation</li>
                </ul>
                <p className="mt-3 text-xs text-ink-muted">
                  Active strategy: <strong className="font-mono">{view.siteConfig?.active_strategy || 'proposed'}</strong>.
                </p>
              </div>
            </div>
            <Section id="ranking" title={`Ranked queue (${view.priority.length})`} subtitle={`Computed ${fmtTime(view.scheduler.computedAt)} · updates from backend`}>
              <PriorityTable items={view.priority} config={view.config} />
            </Section>
            {isBackend && <ScenarioBenchmarkPanel onLoadedToLive={ctx.refresh} />}
            {isBackend && <AddEVRequestModal open={addOpen} onClose={() => setAddOpen(false)} users={view.users} onCreated={() => ctx.refresh?.()} />}
          </div>
        );
      }}
    </Guard>
  );
}

/* ============================== Charging requests ========================== */

export function ChargingRequestsManager() {
  const ctx = useView();
  const [tab, setTab] = useState(USE_MOCK ? 'pending' : 'all');
  const [q, setQ] = useState('');
  return (
    <Guard ctx={ctx}>
      {(view) => <RequestsInner view={view} user={ctx.user} refresh={ctx.refresh} tab={tab} setTab={setTab} q={q} setQ={setQ} />}
    </Guard>
  );
}

function RequestsInner({ view, user, refresh, tab, setTab, q, setQ }) {
  const { id, open, close } = useBookingParam(view);
  const { run, pending, error } = useAction();
  const [addOpen, setAddOpen] = useState(false);
  const [reviseTarget, setReviseTarget] = useState(null);
  const [departTarget, setDepartTarget] = useState(null);
  const isBackend = Boolean(view.isBackend);
  const now = Date.now();

  if (isBackend) {
    const groups = {
      all: view.bookings,
      queued: view.bookings.filter((b) => b.status === 'queued'),
      charging: view.bookings.filter((b) => b.status === 'charging'),
      paused: view.bookings.filter((b) => b.status === 'paused'),
      completed: view.bookings.filter((b) => b.status === 'completed'),
      departed: view.bookings.filter((b) => b.status === 'departed'),
      cancelled: view.bookings.filter((b) => b.status === 'cancelled'),
    };
    const activeTab = groups[tab] ? tab : 'all';
    const needle = q.trim().toLowerCase();
    const rows = groups[activeTab].filter(
      (b) => !needle || `${b.id} ${b.evId} ${b.memberId} ${b.name} ${b.portId} ${b.status}`.toLowerCase().includes(needle),
    );

    const exec = async (fn) => {
      const r = await run(fn);
      if (r.ok) refresh?.();
    };

    return (
      <div className="space-y-6">
        <PageTitle
          title="EV charging requests & sessions"
          lede="Submit EV requests, run scheduling ticks, and manage the full session lifecycle (queued, charging, paused, completed, departed, cancelled)."
          actions={<Button leftIcon={Plus} onClick={() => setAddOpen(true)}>Add EV Request</Button>}
        />
        <SiteAndTickBar view={view} onRefresh={refresh} onOpenAddEV={() => setAddOpen(true)} />
        <ErrorNotice error={error} />
        <Section pad>
          <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <Tabs
              id="req-be"
              label="Session status"
              value={activeTab}
              onChange={setTab}
              tabs={[
                { key: 'all', label: 'All', count: groups.all.length },
                { key: 'queued', label: 'Queued', count: groups.queued.length },
                { key: 'charging', label: 'Charging', count: groups.charging.length },
                { key: 'paused', label: 'Paused', count: groups.paused.length },
                { key: 'completed', label: 'Completed', count: groups.completed.length },
                { key: 'departed', label: 'Departed', count: groups.departed.length },
                { key: 'cancelled', label: 'Cancelled', count: groups.cancelled.length },
              ]}
            />
            <label className="relative md:w-72">
              <span className="sr-only">Search sessions</span>
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input className="input pl-9" placeholder="EV ID, User ID, Charger, Status…" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
          </div>
          <div className="table-scroll rounded-lg border border-line">
            <table className="table">
              <thead>
                <tr>
                  <th>Session / EV</th>
                  <th>User (Trust)</th>
                  <th>Charger</th>
                  <th className="text-right">SOC</th>
                  <th className="text-right">Energy (Deliv / Rem)</th>
                  <th className="text-right">Allocated</th>
                  <th>Deadline</th>
                  <th>Status</th>
                  <th className="text-right">Lifecycle Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => {
                  const isTerminal = ['departed', 'cancelled'].includes(b.status);
                  return (
                    <tr key={b.id}>
                      <td className="font-mono text-sm font-semibold">
                        #{b.id} · {b.evId}
                        <span className="block font-sans text-xs font-normal text-ink-muted">{b.preference} · {b.progressPct}% done</span>
                      </td>
                      <td>
                        <Link to={`/manager/members/${b.memberId}`} className="font-mono text-xs">{b.memberId}</Link>
                        <span className="block text-xs text-ink-muted">Trust {Number(b.trustScore).toFixed(2)}</span>
                      </td>
                      <td className="font-mono text-sm">{b.portId}<span className="block font-sans text-xs text-ink-muted">max {kw(b.chargerLimitKw, 1)}</span></td>
                      <td className="text-right whitespace-nowrap">{Math.round(b.currentSoc)}% → {Math.round(b.targetSoc)}%</td>
                      <td className="text-right whitespace-nowrap">
                        {kwh(b.deliveredEnergyKwh, 2)} / {kwh(b.requiredEnergyKwh, 2)}
                        <div className="progress mt-1 h-1.5"><span style={{ width: `${b.progressPct}%` }} /></div>
                      </td>
                      <td className="text-right font-semibold">{kw(b.allocatedKw, 2)}</td>
                      <td className="whitespace-nowrap text-xs">
                        {fmtDT(b.deadlineAt)}
                        {b.deadlineExpired && <span className="mt-0.5 block font-semibold text-critical-ink">Expired</span>}
                      </td>
                      <td>
                        <BookingStatus status={b.status} />
                        {b.departureOutcome && <span className="mt-1 block text-xs text-ink-muted">Outcome: {b.departureOutcome}</span>}
                      </td>
                      <td className="whitespace-nowrap text-right">
                        {!isTerminal && (
                          <div className="flex flex-wrap justify-end gap-1">
                            {['queued', 'charging', 'active'].includes(b.status) && (
                              <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => exec(() => chargeSync.backend.pauseSession(b.id))} title="Pause session">
                                <PauseCircle size={14} aria-hidden="true" /> Pause
                              </button>
                            )}
                            {b.status === 'paused' && (
                              <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => exec(() => chargeSync.backend.resumeSession(b.id))} title="Resume to queue">
                                <Play size={14} aria-hidden="true" /> Resume
                              </button>
                            )}
                            <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => setReviseTarget(b)} title="Revise deadline">
                              <Clock size={14} aria-hidden="true" /> Deadline
                            </button>
                            <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={() => setDepartTarget(b)}>
                              Depart
                            </button>
                            <button type="button" className="btn btn-ghost btn-sm text-critical-ink" disabled={pending} onClick={() => exec(() => chargeSync.backend.cancelSession(b.id))}>
                              <XCircle size={14} aria-hidden="true" /> Cancel
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr><td colSpan={9} className="py-10 text-center text-sm text-ink-muted"><Inbox className="mx-auto mb-2" aria-hidden="true" />No charging sessions in this view.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Section>
        <AddEVRequestModal open={addOpen} onClose={() => setAddOpen(false)} users={view.users} onCreated={() => refresh?.()} />
        <ReviseDeadlineModal session={reviseTarget} onClose={() => setReviseTarget(null)} onDone={() => refresh?.()} />
        <DepartSessionModal session={departTarget} onClose={() => setDepartTarget(null)} onDone={() => refresh?.()} />
      </div>
    );
  }

  const groups = {
    pending: view.bookings.filter((b) => b.status === 'pending'),
    upcoming: view.bookings.filter((b) => b.status === 'approved'),
    active: view.bookings.filter((b) => b.status === 'active'),
    closed: view.bookings.filter((b) => ['completed', 'rejected', 'cancelled', 'expired'].includes(b.status)),
  };
  const needle = q.trim().toLowerCase();
  const rows = (groups[tab] || groups.pending)
    .filter((b) => !needle || `${b.id} ${b.memberId} ${b.name} ${b.vehicleId} ${b.portId}`.toLowerCase().includes(needle))
    .sort((a, b) => (tab === 'closed' ? new Date(b.slotStart) - new Date(a.slotStart) : new Date(a.slotStart) - new Date(b.slotStart)))
    .slice(0, tab === 'closed' ? 60 : 200);

  return (
    <div className="space-y-6">
      <PageTitle title="Charging requests" lede="Review incoming bookings. Approving confirms the slot; power is allocated by the scheduler while charging runs." />
      <ErrorNotice error={error} />
      <Section pad>
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <Tabs id="req" label="Request status" value={tab} onChange={setTab} tabs={[
            { key: 'pending', label: 'Pending', count: groups.pending.length },
            { key: 'upcoming', label: 'Approved', count: groups.upcoming.length },
            { key: 'active', label: 'Active', count: groups.active.length },
            { key: 'closed', label: 'Closed', count: groups.closed.length },
          ]} />
          <label className="relative md:w-72">
            <span className="sr-only">Search requests</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
            <input className="input pl-9" placeholder="Member ID, name, booking, vehicle…" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        <div role="tabpanel" id="req-panel" aria-labelledby={`req-tab-${tab}`} className="table-scroll rounded-lg border border-line">
          <table className="table">
            <caption className="sr-only">Charging requests</caption>
            <thead>
              <tr>
                <th scope="col">Booking</th>
                <th scope="col">Member</th>
                <th scope="col">Vehicle</th>
                <th scope="col" className="text-right">SOC</th>
                <th scope="col">Slot</th>
                <th scope="col">Urgency / feasibility</th>
                <th scope="col">Status</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => {
                const prio = view.priority.find((p) => p.bookingId === b.id);
                return (
                  <tr key={b.id}>
                    <td className="font-mono text-sm font-semibold">{b.id}<span className="block font-sans text-xs font-normal text-ink-muted">{fmtDT(b.createdAt)}</span></td>
                    <td><Link to={`/manager/members/${b.memberId}`} className="font-mono text-xs">{b.memberId}</Link><span className="block text-sm">{b.name}</span></td>
                    <td>{b.vehicleId}<span className="block text-xs text-ink-muted">{kwh(b.batteryKwh)} · {kw(b.chargerLimitKw)}</span></td>
                    <td className="text-right whitespace-nowrap">{b.currentSoc}% → {b.targetSoc}%</td>
                    <td className="whitespace-nowrap">{b.portId}<span className="block text-xs text-ink-muted">{fmtDT(b.slotStart)} – {fmtTime(b.slotEnd)}</span></td>
                    <td>
                      <div className="flex flex-col items-start gap-1">
                        {b.urgency && <StatusBadge tone={b.urgency.category === 'high' ? 'critical' : b.urgency.category === 'moderate' ? 'warning' : 'success'}>{b.urgency.category === 'normal' ? 'Normal' : b.urgency.category === 'moderate' ? 'Moderate' : 'High'}</StatusBadge>}
                        {prio && <Feasibility value={prio.assessment.feasibility} />}
                      </div>
                    </td>
                    <td><BookingStatus status={b.status} />{prio?.rank != null && <span className="mt-1 block text-xs text-ink-muted">Rank {prio.rank}</span>}</td>
                    <td className="whitespace-nowrap text-right">
                      <div className="flex justify-end gap-1">
                        {b.status === 'pending' && <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={() => run(() => chargeSync.reviewBooking(user.id, b.id, { decision: 'approved' }))}>Approve</button>}
                        {b.status === 'approved' && new Date(b.slotStart).getTime() - now <= 3600000 && <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => run(() => chargeSync.startSession(user.id, b.id))}>Start</button>}
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => open(b.id)}>{b.status === 'pending' ? 'Review' : 'Details'}</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!rows.length && (
                <tr><td colSpan={8} className="py-10 text-center text-sm text-ink-muted"><Inbox className="mx-auto mb-2" aria-hidden="true" />{needle ? 'No requests match your search.' : 'Nothing here right now.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>
      {id && <BookingDetails bookingId={id} view={view} user={user} onClose={close} />}
    </div>
  );
}

/* ============================== Today's schedule =========================== */

export function TodaySchedulePage() {
  const ctx = useView();
  const [day, setDay] = useState(() => new Date());
  const [detail, setDetail] = useState(null);
  return (
    <Guard ctx={ctx}>
      {(view) => {
        const timeline = view.timeline(day);
        const label = new Date(timeline.dayStart).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
        return (
          <div className="space-y-6">
            <PageTitle title="Today's Charging Schedule" lede={`${label}. A port can hold only one booking per time interval — double booking is blocked.`} actions={<DateNav day={day} onChange={setDay} />} />
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Stat label="Total slots" value={timeline.totals.total} note="Port-hours this day" />
              <Stat label="Booked slots" value={timeline.totals.booked} />
              <Stat label="Available slots" value={timeline.totals.available} />
              <Stat label="Unavailable slots" value={timeline.totals.unavailable} note="Faulty ports" />
              <Stat label="Remaining charging capacity" value={kwh(timeline.totals.remainingKwh, 0)} note="Free port-hours within headroom" />
            </div>
            <Section id="grid" title="Timeline" subtitle="Green available · blue booked · red unavailable" actions={<Legend />}>
              <TimelineGrid timeline={timeline} onSelectBooking={setDetail} />
            </Section>
            <SlotLists timeline={timeline} view={view} onSelectBooking={setDetail} />
            {detail && <BookingDetails bookingId={detail} view={view} user={ctx.user} onClose={() => setDetail(null)} />}
          </div>
        );
      }}
    </Guard>
  );
}

/* =============================== Active sessions =========================== */

export function ActiveSessionsPage() {
  const ctx = useView();
  const { run, pending, error } = useAction();
  const [detail, setDetail] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [reviseTarget, setReviseTarget] = useState(null);
  const [departTarget, setDepartTarget] = useState(null);

  return (
    <Guard ctx={ctx}>
      {(view) => {
        const isBackend = Boolean(view.isBackend);
        if (isBackend) {
          const live = view.bookings.filter((b) => ['queued', 'charging', 'paused', 'completed', 'active'].includes(b.status));
          const history = view.bookings.filter((b) => ['departed', 'cancelled'].includes(b.status));
          const exec = async (fn) => {
            const r = await run(fn);
            if (r.ok) ctx.refresh?.();
          };
          return (
            <div className="space-y-6">
              <PageTitle
                title="Charging sessions & lifecycle"
                lede="Live session status (queued, charging, paused, completed, departed, cancelled), progress, remaining energy and updated SOC."
                actions={<Button leftIcon={Plus} onClick={() => setAddOpen(true)}>Add EV Request</Button>}
              />
              <SiteAndTickBar view={view} onRefresh={ctx.refresh} onOpenAddEV={() => setAddOpen(true)} />
              <ErrorNotice error={error} />
              <Section id="active" title={`Plugged-in sessions (${live.length})`}>
                <div className="table-scroll rounded-lg border border-line">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Session / Charger</th>
                        <th>Driver (Trust)</th>
                        <th className="text-right">SOC Progress</th>
                        <th className="text-right">Delivered / Remaining</th>
                        <th className="text-right">Allocated</th>
                        <th>Status</th>
                        <th>Reason / Deadline</th>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {live.map((b) => (
                        <tr key={b.id}>
                          <td className="font-mono font-semibold">#{b.id} · {b.evId}<span className="block font-sans text-xs font-normal text-ink-muted">{b.portId} · max {kw(b.chargerLimitKw)}</span></td>
                          <td><Link to={`/manager/members/${b.memberId}`} className="font-mono text-xs">{b.memberId}</Link><span className="block text-xs text-ink-muted">Trust {Number(b.trustScore).toFixed(2)}</span></td>
                          <td className="text-right whitespace-nowrap">
                            {Math.round(b.currentSoc)}% / {Math.round(b.targetSoc)}%
                            <div className="progress mt-1 h-1.5"><span style={{ width: `${b.progressPct}%` }} /></div>
                          </td>
                          <td className="text-right whitespace-nowrap">{kwh(b.deliveredEnergyKwh, 2)} / {kwh(b.requiredEnergyKwh, 2)}</td>
                          <td className="text-right font-semibold">{kw(b.allocatedKw, 2)}</td>
                          <td><BookingStatus status={b.status} /></td>
                          <td className="min-w-[12rem] text-xs text-ink-soft">
                            {b.backendAlloc?.reason || (b.manualPause ? 'Manually paused' : 'Queued')}
                            <span className="block text-ink-muted">Due {fmtDT(b.deadlineAt)}</span>
                          </td>
                          <td className="whitespace-nowrap text-right">
                            <div className="flex flex-wrap justify-end gap-1">
                              {['queued', 'charging', 'active'].includes(b.status) && (
                                <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => exec(() => chargeSync.backend.pauseSession(b.id))}><PauseCircle size={14} /> Pause</button>
                              )}
                              {b.status === 'paused' && (
                                <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => exec(() => chargeSync.backend.resumeSession(b.id))}><Play size={14} /> Resume</button>
                              )}
                              <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => setReviseTarget(b)}>Deadline</button>
                              <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={() => setDepartTarget(b)}>Depart</button>
                              <button type="button" className="btn btn-ghost btn-sm text-critical-ink" disabled={pending} onClick={() => exec(() => chargeSync.backend.cancelSession(b.id))}>Cancel</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {!live.length && <tr><td colSpan={8} className="py-8 text-center text-sm text-ink-muted">No plugged-in sessions right now.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </Section>
              <Section id="recent" title={`Departed & cancelled history (${history.length})`}>
                <div className="table-scroll rounded-lg border border-line">
                  <table className="table table-compact">
                    <thead><tr><th>Session</th><th>User</th><th>Charger</th><th className="text-right">Delivered</th><th>Status</th><th>Departure Outcome</th><th>Updated</th></tr></thead>
                    <tbody>
                      {history.map((b) => (
                        <tr key={b.id}>
                          <td className="font-mono text-xs">#{b.id} · {b.evId}</td>
                          <td className="font-mono text-xs"><Link to={`/manager/members/${b.memberId}`}>{b.memberId}</Link> (trust {Number(b.trustScore).toFixed(2)})</td>
                          <td>{b.portId}</td>
                          <td className="text-right">{kwh(b.deliveredEnergyKwh, 2)}</td>
                          <td><BookingStatus status={b.status} /></td>
                          <td>{b.departureOutcome ? <StatusBadge tone={b.departureOutcome === 'late' ? 'critical' : b.departureOutcome === 'reliable' ? 'success' : 'neutral'}>{b.departureOutcome}</StatusBadge> : '—'}</td>
                          <td className="text-xs text-ink-muted">{fmtDT(b.departedAt || b.updatedAt)}</td>
                        </tr>
                      ))}
                      {!history.length && <tr><td colSpan={7} className="py-6 text-center text-sm text-ink-muted">No departed or cancelled sessions yet.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </Section>
              <AddEVRequestModal open={addOpen} onClose={() => setAddOpen(false)} users={view.users} onCreated={() => ctx.refresh?.()} />
              <ReviseDeadlineModal session={reviseTarget} onClose={() => setReviseTarget(null)} onDone={() => ctx.refresh?.()} />
              <DepartSessionModal session={departTarget} onClose={() => setDepartTarget(null)} onDone={() => ctx.refresh?.()} />
            </div>
          );
        }

        const active = view.ports.filter((p) => p.booking);
        const starting = view.bookings.filter((b) => b.status === 'approved' && new Date(b.slotStart).getTime() - Date.now() <= 3600000 && new Date(b.slotEnd).getTime() > Date.now());
        const recent = [...view.sessions].sort((a, b) => new Date(b.endedAt) - new Date(a.endedAt)).slice(0, 8);
        return (
          <div className="space-y-6">
            <PageTitle title="Active charging sessions" lede="Allocated power changes automatically as headroom and priorities change. SOC progress is an estimate — no meter telemetry is connected." />
            <ErrorNotice error={error} />
            <Section id="active" title={`Charging now (${active.length})`}>
              <div className="table-scroll rounded-lg border border-line">
                <table className="table">
                  <thead><tr><th>Port</th><th>Member</th><th>Vehicle</th><th>Started</th><th className="text-right">Est. SOC</th><th className="text-right">Allocated</th><th>Allocation reason</th><th>Est. completion</th><th><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>
                    {active.map((p) => (
                      <tr key={p.id}>
                        <td className="font-mono font-semibold">{p.id}</td>
                        <td><Link to={`/manager/members/${p.booking.memberId}`} className="font-mono text-xs">{p.booking.memberId}</Link><span className="block text-sm">{p.memberName}</span></td>
                        <td>{p.booking.vehicleId}<span className="block text-xs text-ink-muted">{p.vehicle?.model}</span></td>
                        <td className="whitespace-nowrap">{fmtTime(p.booking.startedAt || p.booking.slotStart)}</td>
                        <td className="text-right">{Math.round(p.estimatedSoc)}% <span className="text-xs text-ink-muted">/ {p.booking.targetSoc}%</span></td>
                        <td className="text-right font-semibold">{kw(p.allocatedKw)}</td>
                        <td className="min-w-[14rem] text-sm text-ink-soft">{p.allocationReason}</td>
                        <td className="whitespace-nowrap">{p.completionAt ? fmtTime(p.completionAt) : '—'}</td>
                        <td className="whitespace-nowrap text-right">
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDetail(p.booking.id)}>Details</button>
                          <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => run(() => chargeSync.completeSession(ctx.user.id, p.booking.id))}><StopCircle size={14} aria-hidden="true" /> Complete</button>
                        </td>
                      </tr>
                    ))}
                    {!active.length && <tr><td colSpan={9} className="py-8 text-center text-sm text-ink-muted">No sessions are charging right now.</td></tr>}
                  </tbody>
                </table>
              </div>
            </Section>
            <Section id="starting" title={`Approved and starting within 1 hour (${starting.length})`} subtitle="Start early if the vehicle is already plugged in">
              {starting.length ? (
                <ul className="space-y-2">
                  {starting.map((b) => (
                    <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm">
                      <span><span className="font-mono font-semibold">{b.id}</span> · {b.memberId} · {b.portId} · {fmtTime(b.slotStart)} – {fmtTime(b.slotEnd)}</span>
                      <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={() => run(() => chargeSync.startSession(ctx.user.id, b.id))}><PlayCircle size={14} aria-hidden="true" /> Start charging</button>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-ink-muted">No approved bookings start in the next hour.</p>}
            </Section>
            <Section id="recent" title="Recently completed">
              <div className="table-scroll rounded-lg border border-line">
                <table className="table table-compact">
                  <thead><tr><th>Session</th><th>Member</th><th>Port</th><th>Ended</th><th className="text-right">Energy</th><th>Source</th></tr></thead>
                  <tbody>
                    {recent.map((s) => (
                      <tr key={s.id}>
                        <td className="font-mono text-xs">{s.id}</td>
                        <td className="font-mono text-xs"><Link to={`/manager/members/${s.memberId}`}>{s.memberId}</Link></td>
                        <td>{s.portId}</td>
                        <td>{fmtDT(s.endedAt)}</td>
                        <td className="text-right">{kwh(s.measuredEnergyKwh ?? s.estimatedEnergyKwh)}</td>
                        <td>{s.source === 'simulated' ? <SourceTag kind="simulated" /> : <span className="badge badge-neutral">Estimated — no telemetry</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
            {detail && <BookingDetails bookingId={detail} view={view} user={ctx.user} onClose={() => setDetail(null)} />}
          </div>
        );
      }}
    </Guard>
  );
}

/* ================================ Notifications ============================ */

export function ManagerNotifications() {
  const ctx = useView();
  const [filter, setFilter] = useState('all');
  const navigate = useNavigate();
  return (
    <Guard ctx={ctx}>
      {(view) => {
        const items = view.notifications.filter((n) => filter === 'all' || !n.read);
        return (
          <div className="space-y-6">
            <PageTitle
              title="Notifications"
              lede="New bookings appear here instantly, without refreshing."
              actions={<button type="button" className="btn btn-secondary" disabled={!view.kpis.unreadNotifications} onClick={() => chargeSync.markNotificationsRead('manager')}><CheckCircle2 size={16} aria-hidden="true" /> Mark all read</button>}
            />
            <div className="flex gap-2" role="group" aria-label="Filter notifications">
              <button type="button" className="chip !min-h-8 !py-1" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All ({view.notifications.length})</button>
              <button type="button" className="chip !min-h-8 !py-1" aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}>Unread ({view.kpis.unreadNotifications})</button>
            </div>
            <ul className="space-y-2">
              {items.map((n) => (
                <li key={n.id} className={`card flex flex-wrap items-start gap-3 p-4 ${n.read ? '' : 'border-brand-cyan/60 bg-brand-blue-tint/30'}`}>
                  <span className={`icon-chip ${n.type?.includes('fault') || n.type === 'port_status' ? 'icon-chip-critical' : n.type === 'new_booking' ? '' : 'icon-chip-booked'}`} aria-hidden="true">{n.type === 'new_booking' ? <ClipboardList size={18} /> : n.type?.includes('port') ? <CircleOff size={18} /> : <Bell size={18} />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{n.title} {!n.read && <span className="badge badge-info ml-1 !py-0">New</span>}</p>
                    <p className="text-sm text-ink-soft">{n.body}</p>
                    <p className="text-xs text-ink-muted">{fmtDT(n.at)}</p>
                  </div>
                  <div className="flex gap-2">
                    {n.bookingId && <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/manager/requests?booking=${n.bookingId}`)}>View details</button>}
                    {n.memberId && !n.bookingId && <Link className="btn btn-secondary btn-sm" to={`/manager/members/${n.memberId}`}>Open member</Link>}
                    {!n.read && <button type="button" className="btn btn-ghost btn-sm" onClick={() => chargeSync.markNotificationsRead('manager', [n.id])}>Mark read</button>}
                  </div>
                </li>
              ))}
              {!items.length && <li className="card card-pad py-10 text-center text-sm text-ink-muted">You're all caught up.</li>}
            </ul>
          </div>
        );
      }}
    </Guard>
  );
}

/* ============================== Validation alerts ========================== */

export function ValidationAlertsPage() {
  const ctx = useView();
  return (
    <Guard ctx={ctx}>
      {(view) => {
        const all = view.members.flatMap((m) => m.findings);
        const open = all.filter((f) => (f.status === 'FLAGGED' || f.status === 'WARNING') && !view.resolutions[f.key]);
        return (
          <div className="space-y-6">
            <PageTitle title="Validation & anomaly detection" lede="Checks whether submitted values are technically reasonable. An unusual value is not proof of misuse — review, then record the outcome." />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Needs review" value={open.length} />
              <Stat label="Flagged" value={all.filter((f) => f.status === 'FLAGGED').length} note="Technical inconsistency" />
              <Stat label="Warnings" value={all.filter((f) => f.status === 'WARNING').length} note="Unusual value" />
              <Stat label="Insufficient data" value={all.filter((f) => f.status === 'INSUFFICIENT_DATA').length} note="No measured telemetry — not counted against anyone" />
            </div>
            <Section id="rel" title="Vehicle reliability scores" subtitle={`Bands: ≥${view.config.reliability.highThreshold} high · ≥${view.config.reliability.moderateThreshold} moderate · below = needs verification (configurable in Settings)`}>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {view.members.map((m) => (
                  <li key={m.memberId}>
                    <Link to={`/manager/members/${m.memberId}?tab=reliability`} className="card card-hover flex items-center justify-between gap-3 p-3 text-inherit no-underline">
                      <span><span className="block font-semibold">{m.account.name}</span><span className="font-mono text-xs text-ink-muted">{m.memberId} · {m.vehicles[0]?.model ?? 'No vehicle'}</span></span>
                      <span className="text-right"><span className="block text-2xl font-bold tabular">{m.reliability.overall ?? '—'}</span><StatusBadge tone={BAND_TONES[m.reliability.band]}>{BAND_LABELS[m.reliability.band]}</StatusBadge></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
            <Section id="findings" title="All findings" subtitle="Hard safety limits block unsafe requests at booking time; everything here is advisory.">
              <FindingsTable findings={all} resolutions={view.resolutions} user={ctx.user} />
            </Section>
          </div>
        );
      }}
    </Guard>
  );
}

/* ================================== Settings =============================== */

function BackendSiteSettingsPanel({ view, refresh }) {
  const site = view.siteConfig;
  const [form, setForm] = useState({
    site_name: site?.site_name ?? '',
    feeder_limit_kw: site?.feeder_limit_kw ?? 100,
    safety_margin_kw: site?.safety_margin_kw ?? 0,
    default_building_load_kw: site?.default_building_load_kw ?? 45,
    tick_interval_minutes: site?.tick_interval_minutes ?? 15,
    active_strategy: site?.active_strategy ?? 'proposed',
  });
  const [saved, setSaved] = useState(false);
  const { run, pending, error, setError } = useAction();

  useEffect(() => {
    if (site) {
      setForm({
        site_name: site.site_name,
        feeder_limit_kw: site.feeder_limit_kw,
        safety_margin_kw: site.safety_margin_kw,
        default_building_load_kw: site.default_building_load_kw,
        tick_interval_minutes: site.tick_interval_minutes,
        active_strategy: site.active_strategy,
      });
    }
  }, [site]);

  const save = async (e) => {
    e.preventDefault();
    setSaved(false);
    const f = Number(form.feeder_limit_kw);
    const s = Number(form.safety_margin_kw);
    const b = Number(form.default_building_load_kw);
    const dt = Number(form.tick_interval_minutes);
    if (!Number.isFinite(f) || f <= 0 || f > 5000) return setError({ message: 'Feeder limit must be between 0.1 and 5000 kW.' });
    if (!Number.isFinite(s) || s < 0 || s >= f) return setError({ message: 'Safety reserve must be >= 0 and lower than feeder limit.' });
    if (!Number.isFinite(b) || b < 0 || b > 5000) return setError({ message: 'Default building load must be between 0 and 5000 kW.' });
    if (!Number.isInteger(dt) || dt < 1 || dt > 120) return setError({ message: 'Tick interval must be an integer from 1 to 120 minutes.' });
    const res = await run(() =>
      chargeSync.backend.updateSiteConfig({
        site_name: form.site_name.trim(),
        feeder_limit_kw: f,
        safety_margin_kw: s,
        default_building_load_kw: b,
        tick_interval_minutes: dt,
        active_strategy: form.active_strategy,
      }),
    );
    if (res.ok) {
      setSaved(true);
      refresh?.();
    }
  };

  return (
    <Section id="rules" title="Site electrical & scheduler configuration" subtitle="Persisted in SQLite via PUT /api/v1/site/config. Used directly by the FastAPI scheduling engine.">
      <form onSubmit={save} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Field id="cfg-name" label="Site Name">
            <input id="cfg-name" className="input" value={form.site_name} onChange={(e) => setForm({ ...form, site_name: e.target.value })} />
          </Field>
          <Field id="cfg-feeder" label="Transformer / Feeder Limit (kW)">
            <input id="cfg-feeder" type="number" step="0.5" min="1" max="5000" className="input" value={form.feeder_limit_kw} onChange={(e) => setForm({ ...form, feeder_limit_kw: e.target.value })} />
          </Field>
          <Field id="cfg-building" label="Default Building Load (kW)">
            <input id="cfg-building" type="number" step="0.5" min="0" max="5000" className="input" value={form.default_building_load_kw} onChange={(e) => setForm({ ...form, default_building_load_kw: e.target.value })} />
          </Field>
          <Field id="cfg-reserve" label="Safety Reserve (kW)">
            <input id="cfg-reserve" type="number" step="0.5" min="0" max="1000" className="input" value={form.safety_margin_kw} onChange={(e) => setForm({ ...form, safety_margin_kw: e.target.value })} />
          </Field>
          <Field id="cfg-dt" label="Scheduling Interval (minutes)">
            <input id="cfg-dt" type="number" step="1" min="1" max="120" className="input" value={form.tick_interval_minutes} onChange={(e) => setForm({ ...form, tick_interval_minutes: e.target.value })} />
          </Field>
          <Field id="cfg-strat" label="Active Scheduling Strategy">
            <select id="cfg-strat" className="input" value={form.active_strategy} onChange={(e) => setForm({ ...form, active_strategy: e.target.value })}>
              {(view.strategies?.length ? view.strategies : [{ name: 'proposed' }, { name: 'edf' }, { name: 'basic_urgency' }, { name: 'uncoordinated' }]).map((st) => (
                <option key={st.name} value={st.name}>{st.name}</option>
              ))}
            </select>
          </Field>
        </div>
        <ErrorNotice error={error} />
        {saved && <p className="text-sm font-semibold text-success-ink" role="status">Site configuration saved to backend.</p>}
        <Button type="submit" leftIcon={Save} loading={pending}>Save Site Configuration</Button>
      </form>
    </Section>
  );
}

function RulesPanel({ view, user }) {
  const initial = useMemo(() => Object.fromEntries(EDITABLE_RULES.map((r) => [r.path, getPath(view.config, r.path)])), [view.config]);
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const { run, pending, error } = useAction();
  useEffect(() => setValues(initial), [initial]);
  const dirty = EDITABLE_RULES.some((r) => Number(values[r.path]) !== initial[r.path]);
  const invalid = EDITABLE_RULES.filter((r) => !(Number(values[r.path]) >= r.min && Number(values[r.path]) <= r.max));

  const save = async (e) => {
    e.preventDefault();
    setSaved(false);
    const patch = {};
    EDITABLE_RULES.forEach((r) => {
      if (Number(values[r.path]) !== initial[r.path]) patch[r.path] = Number(values[r.path]);
    });
    const res = await run(() => chargeSync.updateConfig(user.id, patch));
    if (res.ok) setSaved(true);
  };

  return (
    <Section id="rules" title="ChargeSync rules & thresholds" subtitle="Used by the scheduler, urgency analysis, validation engine and reliability score. Changes apply immediately to both dashboards and are audited.">
      <form onSubmit={save} noValidate>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {EDITABLE_RULES.map((r) => {
            const bad = invalid.includes(r);
            return (
              <label key={r.path} className="block">
                <span className="field-label">{r.label} <span className="font-normal text-ink-muted">({r.unit})</span></span>
                <input type="number" className="input" min={r.min} max={r.max} step={r.step} value={values[r.path]} aria-invalid={bad || undefined} onChange={(e) => setValues({ ...values, [r.path]: e.target.value })} />
                {bad && <span className="mt-1 block text-xs font-semibold text-critical-ink">Enter {r.min}–{r.max}.</span>}
              </label>
            );
          })}
        </div>
        <div className="mt-4 space-y-2"><ErrorNotice error={error} />{saved && <p className="text-sm text-success-ink" role="status">Rules saved and applied.</p>}</div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="submit" leftIcon={Save} loading={pending} disabled={!dirty || invalid.length > 0}>Save rules</Button>
          <Button variant="secondary" leftIcon={RotateCcw} disabled={!dirty} onClick={() => setValues(initial)}>Discard changes</Button>
          {USE_MOCK && <Button variant="ghost" className="ml-auto text-critical-ink" onClick={() => setResetOpen(true)}>Reset demo data…</Button>}
        </div>
      </form>
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        size="sm"
        title="Reset all demo data?"
        description="Every booking, registered account, review and setting returns to the original demo seed, in all open tabs."
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={async () => { await chargeSync.resetDemoData(); setResetOpen(false); window.location.assign('/'); }}>Reset demo data</Button>
          </>
        }
      />
    </Section>
  );
}

export function ManagerSettingsPage() {
  const ctx = useView();
  return (
    <Guard ctx={ctx}>
      {(view) => (
        <div className="space-y-8">
          {view.isBackend ? (
            <BackendSiteSettingsPanel view={view} refresh={ctx.refresh} />
          ) : (
            <>
              <RulesPanel view={view} user={ctx.user} />
              <div className="border-t border-line pt-6">
                <p className="eyebrow mb-3">Facility settings (existing page)</p>
                <LegacySettings />
              </div>
            </>
          )}
        </div>
      )}
    </Guard>
  );
}

/* ================================== Audit ================================== */

export function ManagerAuditPage() {
  const ctx = useView();
  return (
    <Guard ctx={ctx}>
      {(view) => (
        <AuditLogs
          liveSource
          entries={view.audit.map((a) => ({ id: a.id, at: a.at, source: a.actor, type: a.action, target: a.target, outcome: a.outcome || 'success', before: a.before, after: a.after }))}
        />
      )}
    </Guard>
  );
}

