import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  ArrowRight,
  BatteryCharging,
  Bell,
  CalendarCheck2,
  CalendarPlus,
  Car,
  CheckCircle2,
  Clock,
  Gauge,
  History,
  IdCard,
  Info,
  KeyRound,
  LogOut,
  Plug,
  Save,
  Timer,
  Wallet,
  XCircle,
  Zap,
} from 'lucide-react';

import { useMemberCtx } from '../../layouts/RoleLayouts.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  BookingStatus,
  CopyButton,
  ErrorBlock,
  ErrorNotice,
  Field,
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
  fmtDate,
  fmtDT,
  fmtTime,
  hrs,
  inr,
  kw,
  kwh,
} from '../../components/cs/ui.jsx';
import Tabs from '../../components/common/Tabs.jsx';
import Modal from '../../components/common/Modal.jsx';
import Button from '../../components/common/Button.jsx';
import { chargeSync } from '../../services/chargeSyncService.js';
import { useAction } from '../../hooks/useChargeSync.js';
import { assessCharge } from '../../utils/chargingCalculations.js';
import { estimateCost } from '../../services/core/tariff.js';
import { monthlySeries, sessionEnergy, sessionHours, sessionSourceLabel } from '../../services/core/memberStats.js';

function Guard({ ctx, children }) {
  if (ctx.error && !ctx.view) return <ErrorBlock error={ctx.error} onRetry={() => window.location.reload()} />;
  if (!ctx.view) return <LoadingBlock text="Loading your charging data…" />;
  return children(ctx.view);
}

const toLocalInput = (ms) => {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const ceil30 = (ms) => Math.ceil(ms / 1800000) * 1800000;
const CHARGER_LIMITS = [3.3, 7.2, 7.4, 11, 22];

function NoVehicleBanner() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-brand-cyan/50 bg-brand-cyan-tint/50 p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2 text-sm"><Car size={18} className="mt-0.5 shrink-0 text-brand-blue-ink" aria-hidden="true" /> Register your vehicle to start booking charging slots. Its battery size and charging limit keep your bookings safe and accurate.</p>
      <Link to="/member/vehicle" className="btn btn-primary btn-sm shrink-0">Add my vehicle</Link>
    </div>
  );
}

/* ================================ Dashboard ================================ */

export function MemberDashboard() {
  const ctx = useMemberCtx();
  return (
    <Guard ctx={ctx}>
      {(view) => {
        const isBackend = Boolean(view.isBackend);
        const s = view.stats;
        const active = view.bookings.find((b) => ['charging', 'queued', 'paused', 'active'].includes(b.status));
        const next = view.bookings.filter((b) => ['pending', 'approved'].includes(b.status)).sort((a, b) => new Date(a.slotStart) - new Date(b.slotStart))[0];
        const hasSimulated = view.sessions.some((x) => x.source === 'simulated');
        const months = monthlySeries(view.sessions, 6);
        const updates = view.notifications.slice(0, 4);
        const trust = view.userProfile?.trust_score;
        return (
          <div className="space-y-6">
            <PageTitle
              eyebrow={isBackend ? `User ID ${view.account.memberId} · Trust ${Number(trust ?? 0.5).toFixed(2)}` : `Member ID ${view.account.memberId}`}
              title={`Welcome back, ${view.account.name}!`}
              lede={isBackend ? 'Live EV charging status and trust profile synced from the FastAPI backend.' : 'Here is how your EV charging is going.'}
              actions={<Link to="/member/book" className="btn btn-primary"><CalendarPlus size={16} aria-hidden="true" /> {isBackend ? 'New Charging Request' : 'Book a slot'}</Link>}
            />
            {!isBackend && !view.vehicles.length && <NoVehicleBanner />}
            {hasSimulated && (
              <p className="flex items-center gap-2 text-xs text-ink-muted"><SourceTag kind="simulated" /> Your earlier history in this demo is simulated sample data. New sessions use schedule-based estimates (no meter is connected).</p>
            )}

            <section aria-label="Your charging summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <KpiTile icon={Zap} label="Total Energy Consumed" value={s.lifetimeEnergyKwh.toFixed(1)} unit="kWh" />
              <KpiTile icon={BatteryCharging} label="Total Charging Sessions" value={s.totalSessions} tone="forest" />
              {isBackend ? (
                <KpiTile
                  icon={CheckCircle2}
                  label="Driver Trust Score"
                  value={Number(trust ?? 0.5).toFixed(2)}
                  note={`${view.userProfile?.reliable_departures ?? 0} on-time · ${view.userProfile?.late_departures ?? 0} late`}
                />
              ) : (
                <KpiTile icon={Timer} label="Total Charging Time" value={hrs(s.totalHours)} />
              )}
              {!isBackend && <KpiTile icon={Wallet} label="Total Amount Spent" value={inr(s.totalCostInr)} note="Estimate from time-of-use tariff" tone="booked" />}
              <KpiTile icon={History} label="Last Charging Session" value={s.lastSession ? fmtDate(s.lastSession.startedAt) : '—'} note={s.lastSession ? `${kwh(sessionEnergy(s.lastSession))} · ${isBackend ? 'Backend session' : hrs(sessionHours(s.lastSession))}` : 'No sessions yet'} />
              <KpiTile
                icon={Plug}
                label="Current Charging Status"
                tone={active ? 'emerald' : next ? 'warning' : 'forest'}
                value={active ? (active.status === 'charging' ? 'Charging' : active.status === 'paused' ? 'Paused' : 'Queued') : next ? 'Booked' : 'Idle'}
                status={active ? <StatusBadge tone={active.status === 'charging' ? 'success' : active.status === 'paused' ? 'warning' : 'info'}>{active.portId} · {kw(active.allocatedKw, 2)} allocated</StatusBadge> : next ? <BookingStatus status={next.status} /> : null}
                note={active ? `${Math.round(isBackend ? active.currentSoc : active.estimatedSoc)}% of ${active.targetSoc}% target` : next ? `${next.portId} · ${fmtDT(next.slotStart)}` : 'No active session'}
                to="/member/bookings"
              />
            </section>

            <div className="grid gap-6 lg:grid-cols-3">
              <Section id="next" title={active ? 'Current session' : 'Your next booking'} className="lg:col-span-1">
                {active || next ? (
                  (() => {
                    const b = active || next;
                    const progress = active
                      ? (isBackend ? b.progressPct : Math.max(0, Math.min(100, ((active.estimatedSoc - active.currentSoc) / Math.max(1, active.targetSoc - active.currentSoc)) * 100)))
                      : 0;
                    return (
                      <div className="space-y-3 text-sm">
                        <div className="flex items-center justify-between"><span className="font-mono font-semibold">{isBackend ? `#${b.id} · ${b.evId}` : b.id}</span><BookingStatus status={b.status} /></div>
                        <p><span className="text-ink-muted">Charger</span> <strong>{b.portId}</strong></p>
                        <p><span className="text-ink-muted">{isBackend ? 'Deadline' : 'Slot'}</span> <strong>{isBackend ? fmtDT(b.deadlineAt) : `${fmtDT(b.slotStart)} – ${fmtTime(b.slotEnd)}`}</strong></p>
                        <p><span className="text-ink-muted">SOC</span> <strong>{Math.round(b.currentSoc)}% → {Math.round(b.targetSoc)}%</strong></p>
                        {isBackend && <p><span className="text-ink-muted">Delivered / Remaining</span> <strong>{kwh(b.deliveredEnergyKwh, 2)} / {kwh(b.requiredEnergyKwh, 2)}</strong></p>}
                        {active && (
                          <div>
                            <div className="progress" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label="Charging progress"><span style={{ width: `${progress}%` }} /></div>
                            <p className="mt-1 text-xs text-ink-muted">{isBackend ? `Allocated ${kw(b.allocatedKw, 2)} by FastAPI scheduler` : 'Estimated progress from allocated power — actual SOC may differ.'}</p>
                          </div>
                        )}
                        {b.status === 'pending' && <p className="rounded-md bg-warning-tint p-2 text-xs text-warning-ink">Waiting for manager approval. You’ll see the update here automatically.</p>}
                      </div>
                    );
                  })()
                ) : (
                  <div className="py-6 text-center text-sm text-ink-muted">
                    <CalendarPlus className="mx-auto mb-2" aria-hidden="true" />
                    No active sessions yet.
                    <div className="mt-3"><Link to="/member/book" className="btn btn-primary btn-sm">Submit charging request</Link></div>
                  </div>
                )}
              </Section>
              <Section id="monthly" title="Monthly energy" className="lg:col-span-2" actions={hasSimulated ? <SourceTag kind="simulated" /> : null}>
                <div className="h-56 w-full" role="img" aria-label="Bar chart of your monthly energy use">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={months} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                      <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month" tick={axisTick} tickLine={false} />
                      <YAxis tick={axisTick} tickLine={false} axisLine={false} unit=" kWh" width={60} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} kWh`, 'Energy']} />
                      <Bar dataKey="energyKwh" fill={CHART.emerald} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Section>
            </div>

            <Section id="updates" title="Latest updates" actions={<Link to="/member/bookings#updates" className="btn btn-ghost btn-sm">All updates <ArrowRight size={14} aria-hidden="true" /></Link>}>
              {updates.length ? (
                <ul className="space-y-2">
                  {updates.map((n) => (
                    <li key={n.id} className="flex items-start gap-3 rounded-lg border border-line p-3 text-sm">
                      <Bell size={16} className={`mt-0.5 shrink-0 ${n.read ? 'text-ink-muted' : 'text-brand-blue'}`} aria-hidden="true" />
                      <div><p className="font-semibold">{n.title}{!n.read && <span className="badge badge-info ml-2 !py-0">New</span>}</p><p className="text-ink-soft">{n.body}</p><p className="text-xs text-ink-muted">{fmtDT(n.at)}</p></div>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-ink-muted">No updates yet. Booking approvals and charging updates appear here.</p>}
            </Section>
          </div>
        );
      }}
    </Guard>
  );
}

/* ================================= Vehicle ================================= */

function VehicleForm({ view, vehicle, onSaved }) {
  const [values, setValues] = useState(() => ({
    id: vehicle?.id,
    name: vehicle?.name ?? '',
    registration: vehicle?.registration ?? '',
    batteryKwh: vehicle?.batteryKwh ?? '',
    maxChargeKw: vehicle?.maxChargeKw ?? 7.2,
    currentSoc: vehicle?.currentSoc ?? '',
  }));
  const { run, pending, error } = useAction();
  const [saved, setSaved] = useState(false);
  const fieldErrors = error?.details || {};
  const submit = async (e) => {
    e.preventDefault();
    setSaved(false);
    const res = await run(() => chargeSync.saveVehicle(view.account.memberId, values));
    if (res.ok) {
      setSaved(true);
      setValues((v) => ({ ...v, id: res.result.id }));
      onSaved?.(res.result);
    }
  };
  const changesBattery = vehicle && Number(values.batteryKwh) !== vehicle.batteryKwh;
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="v-name" label="Vehicle name / model" error={fieldErrors.name} required>
          <input id="v-name" className="input" value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} placeholder="e.g. Tata Nexon EV" />
        </Field>
        <Field id="v-reg" label="Registration number" hint="Optional">
          <input id="v-reg" className="input uppercase" value={values.registration} onChange={(e) => setValues({ ...values, registration: e.target.value.toUpperCase() })} placeholder="e.g. BR01AB1234" />
        </Field>
        <Field id="v-bat" label="Battery capacity (kWh)" error={fieldErrors.batteryKwh} required hint="Usable capacity from your vehicle manual">
          <input id="v-bat" type="number" inputMode="decimal" min="5" max="200" step="0.1" className="input" value={values.batteryKwh} onChange={(e) => setValues({ ...values, batteryKwh: e.target.value })} />
        </Field>
        <Field id="v-max" label="Maximum charging limit (kW)" error={fieldErrors.maxChargeKw} required hint="Your on-board AC charger rating">
          <input id="v-max" type="number" inputMode="decimal" min="1" max="22" step="0.1" className="input" value={values.maxChargeKw} onChange={(e) => setValues({ ...values, maxChargeKw: e.target.value })} />
        </Field>
        <Field id="v-soc" label="Current SOC (%)" error={fieldErrors.currentSoc} hint="Optional — used to pre-fill bookings">
          <input id="v-soc" type="number" inputMode="numeric" min="0" max="100" className="input" value={values.currentSoc ?? ''} onChange={(e) => setValues({ ...values, currentSoc: e.target.value })} />
        </Field>
      </div>
      {changesBattery && <p className="rounded-lg bg-warning-tint p-3 text-sm text-warning-ink">Changing the registered battery capacity is recorded and may be reviewed by the site manager for consistency.</p>}
      <ErrorNotice error={error} />
      {saved && <p className="text-sm font-semibold text-success-ink" role="status">Vehicle saved.</p>}
      <Button type="submit" leftIcon={Save} loading={pending}>{vehicle ? 'Save changes' : 'Register vehicle'}</Button>
    </form>
  );
}

export function MemberVehicle() {
  const ctx = useMemberCtx();
  return (
    <Guard ctx={ctx}>
      {(view) => {
        const v = view.vehicles[0];
        return (
          <div className="space-y-6">
            <PageTitle title="My vehicle" lede="Your vehicle details are used to calculate energy, charging time and safe power limits." />
            {v && (
              <section className="card overflow-hidden">
                <div className="flex flex-col gap-4 bg-brand-forest p-5 text-white sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/10"><Car size={28} aria-hidden="true" /></span>
                    <div><p className="text-xl font-bold">{v.model}</p><p className="text-sm text-white/80">{v.registration || 'No registration number'}</p></div>
                  </div>
                  <span className="rounded-lg bg-white/10 px-3 py-2 font-mono text-sm">Vehicle ID {v.id}</span>
                </div>
                <dl className="grid grid-cols-2 gap-4 p-5 md:grid-cols-5">
                  <div><dt className="text-xs text-ink-muted">Vehicle ID</dt><dd className="font-mono font-semibold">{v.id}</dd></div>
                  <div><dt className="text-xs text-ink-muted">Battery capacity</dt><dd className="font-semibold">{kwh(v.batteryKwh)}</dd></div>
                  <div><dt className="text-xs text-ink-muted">Maximum charging limit</dt><dd className="font-semibold">{kw(v.maxChargeKw)}</dd></div>
                  <div><dt className="text-xs text-ink-muted">Registered Member ID</dt><dd className="font-mono font-semibold">{v.memberId}</dd></div>
                  <div><dt className="text-xs text-ink-muted">Current SOC</dt><dd className="font-semibold">{v.currentSoc != null ? `${v.currentSoc}%` : 'Not available'}</dd></div>
                </dl>
              </section>
            )}
            <Section id="edit" title={v ? 'Update vehicle details' : 'Register your vehicle'}>
              <VehicleForm key="vehicle-form" view={view} vehicle={v} />
            </Section>
          </div>
        );
      }}
    </Guard>
  );
}

/* ================================ Book a slot ============================== */

export function BookSlot() {
  const ctx = useMemberCtx();
  return <Guard ctx={ctx}>{(view) => (view.isBackend ? <BackendBookSlot view={view} refresh={ctx.refresh} /> : <BookSlotInner view={view} />)}</Guard>;
}

function BackendBookSlot({ view, refresh }) {
  const navigate = useNavigate();
  const freePort = view.ports?.find((p) => !p.occupied)?.id || 'CH-01';
  const [form, setForm] = useState({
    ev_id: `EV-${view.account.memberId}`,
    charger_id: freePort,
    battery_capacity_kwh: '50',
    current_soc: '25',
    target_soc: '80',
    max_power_kw: '7.4',
    deadline_at: toLocalInput(Date.now() + 3 * 3600000),
    preference: 'FLEX',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [confirmation, setConfirmation] = useState(null);
  const { run, pending, error } = useAction();

  const reqEnergy = useMemo(() => {
    const cap = Number(form.battery_capacity_kwh);
    const cur = Number(form.current_soc);
    const tgt = Number(form.target_soc);
    if (!Number.isFinite(cap) || !Number.isFinite(cur) || !Number.isFinite(tgt) || cap <= 0 || tgt < cur) return 0;
    return Math.round(((tgt - cur) / 100) * cap * 100) / 100;
  }, [form.battery_capacity_kwh, form.current_soc, form.target_soc]);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    const cap = Number(form.battery_capacity_kwh);
    const cur = Number(form.current_soc);
    const tgt = Number(form.target_soc);
    const pwr = Number(form.max_power_kw);
    if (!form.charger_id.trim()) errs.charger_id = 'Select or enter a Charger ID.';
    if (!Number.isFinite(cap) || cap <= 0 || cap > 300) errs.battery_capacity_kwh = 'Battery capacity must be > 0 and <= 300 kWh.';
    if (!Number.isFinite(cur) || cur < 0 || cur > 100) errs.current_soc = 'Current SOC must be 0–100%.';
    if (!Number.isFinite(tgt) || tgt <= 0 || tgt > 100) errs.target_soc = 'Target SOC must be 1–100%.';
    else if (tgt < cur) errs.target_soc = 'Target SOC must be >= Current SOC.';
    if (!Number.isFinite(pwr) || pwr <= 0 || pwr > 350) errs.max_power_kw = 'Max power must be > 0 and <= 350 kW.';
    const dlMs = new Date(form.deadline_at).getTime();
    if (!Number.isFinite(dlMs) || dlMs <= Date.now()) errs.deadline_at = 'Departure deadline must be in the future.';
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;

    const res = await run(() =>
      chargeSync.createBooking(view.account.memberId, {
        user_code: view.account.memberId,
        user_name: view.account.name,
        ev_id: form.ev_id.trim() || null,
        charger_id: form.charger_id.trim(),
        battery_capacity_kwh: cap,
        current_soc: cur,
        target_soc: tgt,
        max_power_kw: pwr,
        arrival_at: new Date().toISOString(),
        deadline_at: new Date(form.deadline_at).toISOString(),
        preference: form.preference,
        data_source: 'user_input',
      }),
    );
    if (res.ok) {
      setConfirmation(res.result);
      refresh?.();
    }
  };

  if (confirmation) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <section className="card overflow-hidden text-center">
          <div className="bg-brand-forest px-6 py-8 text-white">
            <CheckCircle2 size={44} className="mx-auto" aria-hidden="true" />
            <h1 className="mt-3 text-2xl font-bold text-white">Charging session queued</h1>
            <p className="mt-1 text-white/80">Your EV request is stored in the backend and ready for the scheduler.</p>
          </div>
          <div className="space-y-4 p-6">
            <p className="font-mono text-2xl font-bold text-brand-forest">Session #{confirmation.id}</p>
            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-line p-4 text-left text-sm">
              <div><dt className="text-xs text-ink-muted">Charger</dt><dd className="font-semibold">{confirmation.charger_id}</dd></div>
              <div><dt className="text-xs text-ink-muted">Required Energy</dt><dd className="font-semibold">{kwh(confirmation.required_energy_kwh, 2)}</dd></div>
              <div><dt className="text-xs text-ink-muted">SOC Target</dt><dd className="font-semibold">{confirmation.current_soc}% → {confirmation.target_soc}%</dd></div>
              <div><dt className="text-xs text-ink-muted">Status</dt><dd><BookingStatus status={confirmation.status} /></dd></div>
            </dl>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" className="btn btn-primary" onClick={() => navigate('/member/bookings')}>View my sessions</button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmation(null)}>Submit another</button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageTitle title="Submit EV Charging Request" lede="Submit your EV parameters directly to the FastAPI scheduling engine." />
      <form onSubmit={submit} noValidate className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Section id="be-req" title="Charging session parameters">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="mb-ev" label="EV ID">
              <input id="mb-ev" className="input font-mono" value={form.ev_id} onChange={(e) => setForm({ ...form, ev_id: e.target.value })} />
            </Field>
            <Field id="mb-ch" label="Charger ID" error={fieldErrors.charger_id} required>
              <select id="mb-ch" className="input font-mono" value={form.charger_id} onChange={(e) => setForm({ ...form, charger_id: e.target.value })}>
                {(view.ports || []).map((p) => (
                  <option key={p.id} value={p.id}>{p.id} {p.occupied ? '(occupied)' : '(available)'}</option>
                ))}
              </select>
            </Field>
            <Field id="mb-bat" label="Battery Capacity (kWh)" error={fieldErrors.battery_capacity_kwh} required>
              <input id="mb-bat" type="number" step="0.5" min="1" max="300" className="input" value={form.battery_capacity_kwh} onChange={(e) => setForm({ ...form, battery_capacity_kwh: e.target.value })} />
            </Field>
            <Field id="mb-pwr" label="Max Charging Power (kW)" error={fieldErrors.max_power_kw} required>
              <input id="mb-pwr" type="number" step="0.1" min="0.5" max="350" className="input" value={form.max_power_kw} onChange={(e) => setForm({ ...form, max_power_kw: e.target.value })} />
            </Field>
            <Field id="mb-cur" label="Current SOC (%)" error={fieldErrors.current_soc} required>
              <input id="mb-cur" type="number" step="1" min="0" max="100" className="input" value={form.current_soc} onChange={(e) => setForm({ ...form, current_soc: e.target.value })} />
            </Field>
            <Field id="mb-tgt" label="Target SOC (%)" error={fieldErrors.target_soc} required>
              <input id="mb-tgt" type="number" step="1" min="1" max="100" className="input" value={form.target_soc} onChange={(e) => setForm({ ...form, target_soc: e.target.value })} />
            </Field>
            <Field id="mb-dl" label="Departure Deadline" error={fieldErrors.deadline_at} required>
              <input id="mb-dl" type="datetime-local" className="input" value={form.deadline_at} onChange={(e) => setForm({ ...form, deadline_at: e.target.value })} />
            </Field>
            <Field id="mb-pref" label="Preference">
              <select id="mb-pref" className="input" value={form.preference} onChange={(e) => setForm({ ...form, preference: e.target.value })}>
                <option value="FLEX">FLEX</option>
                <option value="PRIORITY">PRIORITY</option>
              </select>
            </Field>
          </div>
        </Section>
        <aside className="space-y-4">
          <Section id="be-est" title="Calculated Request Summary">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-ink-muted">User ID</dt><dd className="font-mono font-semibold">{view.account.memberId}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-muted">Trust Score</dt><dd className="font-mono font-semibold">{Number(view.userProfile?.trust_score ?? 0.5).toFixed(2)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-muted">Required Energy</dt><dd className="font-semibold">{kwh(reqEnergy, 2)}</dd></div>
            </dl>
          </Section>
          <ErrorNotice error={error} />
          <Button type="submit" size="lg" fullWidth leftIcon={CalendarCheck2} loading={pending}>Submit Request to Backend</Button>
        </aside>
      </form>
    </div>
  );
}

function BookSlotInner({ view }) {
  const navigate = useNavigate();
  const vehicle0 = view.vehicles[0];
  const [form, setForm] = useState(() => {
    const arrival = ceil30(Date.now() + 10 * 60000);
    return {
      vehicleId: vehicle0?.id ?? '',
      batteryKwh: vehicle0?.batteryKwh ?? '',
      currentSoc: vehicle0?.currentSoc ?? '',
      targetSoc: 80,
      arrivalAt: toLocalInput(arrival),
      departureAt: toLocalInput(arrival + 8 * 3600000),
      chargerLimitKw: vehicle0 ? Math.min(vehicle0.maxChargeKw, 7.4) : '',
    };
  });
  const [slotKey, setSlotKey] = useState(null);
  const [touched, setTouched] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const { run, pending, error } = useAction();

  const vehicle = view.vehicles.find((v) => v.id === form.vehicleId) || null;
  const maxPortKw = Math.max(...view.ports.filter((p) => p.status !== 'fault').map((p) => p.maxPowerKw));
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (['arrivalAt', 'departureAt', 'chargerLimitKw', 'batteryKwh', 'currentSoc', 'targetSoc'].includes(k)) setSlotKey(null);
  };

  const input = { ...form, arrivalAt: form.arrivalAt ? new Date(form.arrivalAt).toISOString() : '', departureAt: form.departureAt ? new Date(form.departureAt).toISOString() : '' };
  const check = useMemo(() => chargeSync.checkBooking(view.account.memberId, input), [view.rev, form]); // eslint-disable-line react-hooks/exhaustive-deps
  const errors = check.errors;

  const energy = Number(form.batteryKwh) > 0 && Number(form.targetSoc) > Number(form.currentSoc) ? (Number(form.batteryKwh) * (Number(form.targetSoc) - Number(form.currentSoc))) / 100 : 0;
  const canSearch = !errors.arrivalAt && !errors.departureAt && !errors.chargerLimitKw && !errors.batteryKwh && !errors.currentSoc && !errors.targetSoc && energy > 0 && vehicle;
  const slots = useMemo(
    () => (canSearch ? view.findSlots({ arrivalAt: input.arrivalAt, departureAt: input.departureAt, chargerLimitKw: Number(form.chargerLimitKw), energyKwh: energy }) : []),
    [canSearch, view.rev, form.arrivalAt, form.departureAt, form.chargerLimitKw, energy], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const slot = slots.find((s) => `${s.portId}|${s.start}` === slotKey) || null;
  useEffect(() => {
    if (slotKey && !slot) setSlotKey(null); // a slot taken by someone else disappears live
  }, [slotKey, slot]);

  const powerKw = slot ? slot.maxKw : Number(form.chargerLimitKw) || 0;
  const assessment = energy > 0 && powerKw > 0 && input.departureAt
    ? assessCharge({ capacityKwh: Number(form.batteryKwh), currentSoc: Number(form.currentSoc), targetSoc: Number(form.targetSoc), departureTime: slot ? slot.end : input.departureAt, stationPowerKw: powerKw, efficiency: view.config.efficiency, now: slot ? new Date(slot.start).getTime() : Math.max(Date.now(), new Date(input.arrivalAt).getTime() || Date.now()) })
    : null;
  const startMs = slot ? new Date(slot.start).getTime() : new Date(input.arrivalAt).getTime();
  const completionAt = assessment?.estimatedHours ? new Date(Math.min(startMs + assessment.estimatedHours * 3600000, slot ? new Date(slot.end).getTime() : Infinity)) : null;
  const cost = assessment ? estimateCost(view.config.tariff, new Date(startMs || Date.now()).toISOString(), Math.min(assessment.estimatedHours || 0, slot ? (new Date(slot.end) - new Date(slot.start)) / 3600000 : Infinity), assessment.feasibility === 'infeasible' && slot ? Math.max(0, assessment.requiredGridKwh - assessment.shortfallKwh / view.config.efficiency) : assessment.requiredGridKwh) : null;

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length || !slot) return;
    const res = await run(() => chargeSync.createBooking(view.account.memberId, { ...input, portId: slot.portId, slotStart: slot.start, slotEnd: slot.end }));
    if (res.ok) setConfirmation(res.result);
  };

  if (!view.vehicles.length) {
    return (
      <div className="space-y-6">
        <PageTitle title="Book Your EV Charging Slot" />
        <NoVehicleBanner />
      </div>
    );
  }

  if (confirmation) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <section className="card overflow-hidden text-center" aria-labelledby="bk-ok">
          <div className="bg-brand-forest px-6 py-8 text-white">
            <CheckCircle2 size={44} className="mx-auto" aria-hidden="true" />
            <h1 id="bk-ok" className="mt-3 text-2xl font-bold text-white">Booking submitted</h1>
            <p className="mt-1 text-white/80">Your slot is reserved and waiting for manager approval.</p>
          </div>
          <div className="space-y-4 p-6">
            <div>
              <p className="eyebrow">Booking ID</p>
              <p className="mt-1 font-mono text-3xl font-bold text-brand-forest" data-testid="booking-id">{confirmation.id}</p>
              <CopyButton text={confirmation.id} label="Copy Booking ID" className="mt-2" />
            </div>
            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-line p-4 text-left text-sm">
              <div><dt className="text-xs text-ink-muted">Booked slot</dt><dd className="font-semibold">{fmtDT(confirmation.slotStart)} – {fmtTime(confirmation.slotEnd)}</dd></div>
              <div><dt className="text-xs text-ink-muted">Charging port</dt><dd className="font-semibold">{confirmation.portId}</dd></div>
              <div><dt className="text-xs text-ink-muted">Charge</dt><dd className="font-semibold">{confirmation.currentSoc}% → {confirmation.targetSoc}%</dd></div>
              <div><dt className="text-xs text-ink-muted">Status</dt><dd><BookingStatus status={confirmation.status} /></dd></div>
            </dl>
            <p className="flex items-start gap-2 rounded-lg bg-canvas p-3 text-left text-xs text-ink-soft"><Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" /> Booking confirmation and power allocation are separate: once approved, the site’s priority scheduler assigns power while your slot runs, within the site’s capacity. Your booking now appears on the manager’s schedule.</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button type="button" className="btn btn-primary" onClick={() => navigate('/member/bookings')}>View my bookings</button>
              <button type="button" className="btn btn-secondary" onClick={() => { setConfirmation(null); setSlotKey(null); }}>Book another slot</button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const showErr = (k) => (touched || form[k] !== '' ? errors[k] : null);

  return (
    <div className="space-y-6">
      <PageTitle title="Book Your EV Charging Slot" lede="Tell us when you arrive and leave — we’ll show compatible free slots and estimate your charge." />
      <form onSubmit={submit} noValidate className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Section id="details" title="1. Your details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="b-name" label="Name" hint="From your account — change it in My Profile">
                <input id="b-name" className="input bg-canvas" value={view.account.name} readOnly aria-readonly="true" />
              </Field>
              <Field id="b-vehicle" label="Registered vehicle" error={showErr('vehicleId')}>
                <select id="b-vehicle" className="input" value={form.vehicleId} onChange={(e) => {
                  const v = view.vehicles.find((x) => x.id === e.target.value);
                  setForm((f) => ({ ...f, vehicleId: e.target.value, batteryKwh: v?.batteryKwh ?? f.batteryKwh, chargerLimitKw: v ? Math.min(v.maxChargeKw, Number(f.chargerLimitKw) || v.maxChargeKw) : f.chargerLimitKw }));
                  setSlotKey(null);
                }}>
                  {view.vehicles.map((v) => <option key={v.id} value={v.id}>{v.id} · {v.model}</option>)}
                </select>
              </Field>
              <Field id="b-bat" label="Battery capacity (kWh)" error={showErr('batteryKwh')} required>
                <input id="b-bat" type="number" inputMode="decimal" step="0.1" min="0" className="input" value={form.batteryKwh} onChange={set('batteryKwh')} aria-invalid={showErr('batteryKwh') ? 'true' : undefined} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field id="b-cur" label="Current SOC (%)" error={showErr('currentSoc')} required>
                  <input id="b-cur" type="number" inputMode="numeric" min="0" max="100" className="input" value={form.currentSoc} onChange={set('currentSoc')} aria-invalid={showErr('currentSoc') ? 'true' : undefined} />
                </Field>
                <Field id="b-tgt" label="Target SOC (%)" error={showErr('targetSoc')} required>
                  <input id="b-tgt" type="number" inputMode="numeric" min="0" max="100" className="input" value={form.targetSoc} onChange={set('targetSoc')} aria-invalid={showErr('targetSoc') ? 'true' : undefined} />
                </Field>
              </div>
            </div>
            {check.warnings.map((w) => <p key={w} className="mt-3 rounded-lg bg-warning-tint p-3 text-sm text-warning-ink" role="status">{w}</p>)}
          </Section>

          <Section id="timing" title="2. Arrival, departure and charger">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="b-arr" label="Arrival time" error={showErr('arrivalAt')} required>
                <input id="b-arr" type="datetime-local" className="input" value={form.arrivalAt} onChange={set('arrivalAt')} aria-invalid={showErr('arrivalAt') ? 'true' : undefined} />
              </Field>
              <Field id="b-dep" label="Departure time" error={showErr('departureAt')} required>
                <input id="b-dep" type="datetime-local" className="input" value={form.departureAt} onChange={set('departureAt')} aria-invalid={showErr('departureAt') ? 'true' : undefined} />
              </Field>
            </div>
            <fieldset className="mt-4">
              <legend className="field-label">Charger limit (kW)</legend>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Charger limit">
                {CHARGER_LIMITS.map((l) => {
                  const disabled = (vehicle && l > vehicle.maxChargeKw) || l > maxPortKw;
                  return (
                    <button key={l} type="button" role="radio" aria-checked={Number(form.chargerLimitKw) === l} disabled={disabled} className="chip" onClick={() => { setForm((f) => ({ ...f, chargerLimitKw: l })); setSlotKey(null); }} title={disabled ? `Above your vehicle (${vehicle?.maxChargeKw} kW) or port capability` : undefined}>
                      <Zap size={14} aria-hidden="true" /> {l} kW
                    </button>
                  );
                })}
              </div>
              <p className="field-hint">Limited to your vehicle’s {kw(vehicle?.maxChargeKw)} and the highest port rating ({kw(maxPortKw)}).</p>
              {showErr('chargerLimitKw') && <p className="mt-1 text-xs font-semibold text-critical-ink" role="alert">{errors.chargerLimitKw}</p>}
            </fieldset>
          </Section>

          <Section id="slots" title="3. Preferred charging slot" subtitle={canSearch ? `${slots.length} compatible slot${slots.length === 1 ? '' : 's'} between your arrival and departure` : 'Fill in the details above to see available slots'}>
            {canSearch ? (
              slots.length ? (
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Available charging slots">
                  {slots.map((s) => {
                    const key = `${s.portId}|${s.start}`;
                    const sel = key === slotKey;
                    return (
                      <button key={key} type="button" role="radio" aria-checked={sel} onClick={() => setSlotKey(key)} className={`chip !h-auto flex-col !items-start !gap-1 !p-3 text-left ${sel ? '' : 'hover:bg-brand-blue-tint/40'}`}>
                        <span className="flex w-full items-center justify-between gap-2">
                          <span className="font-mono text-sm font-bold">{s.portId}</span>
                          <span className="badge badge-success !py-0">up to {kw(s.maxKw)}</span>
                        </span>
                        <span className="text-sm font-semibold">{fmtDT(s.start)} – {fmtTime(s.end)}</span>
                        <span className="text-xs text-ink-muted">{s.portLabel} · {s.connector}{s.partial ? ' · shorter than a full charge' : ''}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-lg bg-warning-tint p-3 text-sm text-warning-ink">No port is free for long enough in this window. Try a later departure, a different arrival time or a lower target SOC.</p>
              )
            ) : (
              <p className="text-sm text-ink-muted">Slots appear here once arrival, departure, SOC and charger limit are valid.</p>
            )}
            {touched && !slot && canSearch && <p className="mt-2 text-xs font-semibold text-critical-ink" role="alert">Select a charging slot.</p>}
          </Section>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start" aria-label="Booking estimate">
          <Section id="calc" title="Charging estimate">
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-ink-muted">Energy required</dt><dd className="font-semibold">{energy ? kwh(energy) : '—'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-muted">Charging power</dt><dd className="font-semibold">{powerKw ? `${kw(powerKw)} × ${Math.round(view.config.efficiency * 100)}% eff.` : '—'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-muted">Estimated duration</dt><dd className="font-semibold">{assessment ? hrs(assessment.estimatedHours) : '—'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-muted">Estimated completion</dt><dd className="font-semibold">{completionAt && slot ? fmtDT(completionAt) : slot ? '—' : 'Pick a slot'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-muted">Feasibility</dt><dd>{assessment ? <Feasibility value={assessment.feasibility} /> : '—'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-muted">Estimated cost</dt><dd className="font-semibold">{cost != null ? inr(cost) : '—'}</dd></div>
            </dl>
            {assessment?.feasibility === 'infeasible' && <p className="mt-3 rounded-lg bg-critical-tint p-2.5 text-xs text-critical-ink">This window is too short for {form.targetSoc}%. About {assessment.achievableSoc}% is achievable. You can still book, or choose a later departure.</p>}
            <p className="mt-3 rounded-lg bg-canvas p-2.5 text-xs text-ink-soft">
              Energy = battery × (target − current) ÷ 100. Time = energy ÷ (power × efficiency). Actual charging time may vary with battery temperature, charging taper and the power the site can allocate. Cost uses time-of-use rates (₹{view.config.tariff.offPeakRate}–{view.config.tariff.peakRate}/kWh).
            </p>
          </Section>
          <ErrorNotice error={error} />
          <Button type="submit" size="lg" fullWidth leftIcon={CalendarCheck2} loading={pending} disabled={!slot}>Confirm booking</Button>
          <p className="text-center text-xs text-ink-muted">Booking reserves the slot; the manager approves it and the scheduler allocates power.</p>
        </aside>
      </form>
    </div>
  );
}

/* ================================ My bookings ============================== */

export function MyBookings() {
  const ctx = useMemberCtx();
  return <Guard ctx={ctx}>{(view) => (view.isBackend ? <BackendMyBookings view={view} refresh={ctx.refresh} /> : <MyBookingsInner view={view} />)}</Guard>;
}

function BackendMyBookings({ view, refresh }) {
  const [tab, setTab] = useState('live');
  const { run, pending, error } = useAction();

  const groups = {
    live: view.bookings.filter((b) => ['queued', 'charging', 'paused', 'active'].includes(b.status)),
    completed: view.bookings.filter((b) => b.status === 'completed'),
    closed: view.bookings.filter((b) => ['departed', 'cancelled'].includes(b.status)),
  };
  const rows = groups[tab] || groups.live;

  const exec = async (fn) => {
    const r = await run(fn);
    if (r.ok) refresh?.();
  };

  return (
    <div className="space-y-6">
      <PageTitle
        title="My charging sessions"
        lede={`User ${view.account.memberId} · Trust score ${Number(view.userProfile?.trust_score ?? 0.5).toFixed(2)}`}
        actions={<Link to="/member/book" className="btn btn-primary"><CalendarPlus size={16} aria-hidden="true" /> New request</Link>}
      />
      <ErrorNotice error={error} />
      <Tabs
        id="mb-be"
        label="Session status"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'live', label: 'Live (Queued / Charging / Paused)', count: groups.live.length },
          { key: 'completed', label: 'Completed', count: groups.completed.length },
          { key: 'closed', label: 'Departed / Cancelled', count: groups.closed.length },
        ]}
      />
      {rows.length ? (
        <ul className="grid gap-3 lg:grid-cols-2">
          {rows.map((b) => (
            <li key={b.id} className="card card-hover p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-bold">#{b.id} · {b.evId}</p>
                  <p className="text-xs text-ink-muted">{b.portId} · Due {fmtDT(b.deadlineAt)}</p>
                </div>
                <BookingStatus status={b.status} />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                <div><dt className="text-xs text-ink-muted">SOC</dt><dd>{Math.round(b.currentSoc)}% → {Math.round(b.targetSoc)}%</dd></div>
                <div><dt className="text-xs text-ink-muted">Allocated power</dt><dd className="font-semibold">{kw(b.allocatedKw, 2)}</dd></div>
                <div><dt className="text-xs text-ink-muted">Delivered / Remaining</dt><dd>{kwh(b.deliveredEnergyKwh, 2)} / {kwh(b.requiredEnergyKwh, 2)}</dd></div>
                <div><dt className="text-xs text-ink-muted">Waiting</dt><dd>{b.waitingIntervals} intervals ({Number(b.waitingHours).toFixed(2)} h)</dd></div>
              </dl>
              <div className="progress mt-3" role="progressbar" aria-valuenow={b.progressPct} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${b.progressPct}%` }} />
              </div>
              {!['departed', 'cancelled'].includes(b.status) && (
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={() => exec(() => chargeSync.backend.departSession(b.id, { verified: true }))}>
                    Verified Departure
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => exec(() => chargeSync.cancelBooking(view.account.memberId, b.id))}>
                    <XCircle size={14} aria-hidden="true" /> Cancel
                  </button>
                </div>
              )}
              {b.departureOutcome && (
                <p className="mt-2 text-xs text-ink-muted">Departure outcome: <strong>{b.departureOutcome}</strong></p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="card card-pad py-10 text-center text-sm text-ink-muted">
          <Clock className="mx-auto mb-2" aria-hidden="true" />
          No {tab} sessions.
        </div>
      )}
    </div>
  );
}

function MyBookingsInner({ view }) {
  const [tab, setTab] = useState('upcoming');
  const [cancelId, setCancelId] = useState(null);
  const { run, pending, error } = useAction();
  const location = useLocation();
  const now = Date.now();
  const unread = view.notifications.filter((n) => !n.read);

  useEffect(() => {
    if (location.hash === '#updates') document.getElementById('updates')?.scrollIntoView({ behavior: 'smooth' });
  }, [location.hash]);

  const groups = {
    upcoming: view.bookings.filter((b) => ['pending', 'approved'].includes(b.status)).sort((a, b) => new Date(a.slotStart) - new Date(b.slotStart)),
    active: view.bookings.filter((b) => b.status === 'active'),
    completed: view.bookings.filter((b) => b.status === 'completed'),
    cancelled: view.bookings.filter((b) => ['cancelled', 'rejected', 'expired'].includes(b.status)),
  };
  const rows = groups[tab];
  const cancelling = view.bookings.find((b) => b.id === cancelId);

  return (
    <div className="space-y-6">
      <PageTitle title="My bookings" lede="Status changes from the site manager appear here automatically." actions={<Link to="/member/book" className="btn btn-primary"><CalendarPlus size={16} aria-hidden="true" /> New booking</Link>} />

      <section id="updates" className="card" aria-labelledby="updates-title">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-5">
          <h2 id="updates-title" className="card-title">Updates {unread.length > 0 && <span className="badge badge-critical ml-1">{unread.length} new</span>}</h2>
          {unread.length > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => chargeSync.markNotificationsRead(view.account.memberId)}>Mark all read</button>}
        </div>
        <ul className="space-y-2 p-4 sm:p-5">
          {view.notifications.slice(0, 6).map((n) => (
            <li key={n.id} className={`flex items-start gap-3 rounded-lg border p-3 text-sm ${n.read ? 'border-line' : 'border-brand-cyan/60 bg-brand-blue-tint/40'}`}>
              {n.type === 'booking_rejected' ? <XCircle size={16} className="mt-0.5 shrink-0 text-critical" aria-hidden="true" /> : <Bell size={16} className="mt-0.5 shrink-0 text-brand-blue" aria-hidden="true" />}
              <div><p className="font-semibold">{n.title}</p><p className="text-ink-soft">{n.body}</p><p className="text-xs text-ink-muted">{fmtDT(n.at)}</p></div>
            </li>
          ))}
          {!view.notifications.length && <li className="text-sm text-ink-muted">No updates yet.</li>}
        </ul>
      </section>

      <ErrorNotice error={error} />
      <div>
        <Tabs id="mb" label="Booking status" value={tab} onChange={setTab} tabs={[
          { key: 'upcoming', label: 'Upcoming', count: groups.upcoming.length },
          { key: 'active', label: 'Active', count: groups.active.length },
          { key: 'completed', label: 'Completed', count: groups.completed.length },
          { key: 'cancelled', label: 'Cancelled', count: groups.cancelled.length },
        ]} />
        <div role="tabpanel" id="mb-panel" aria-labelledby={`mb-tab-${tab}`} className="mt-4">
          {rows.length ? (
            <ul className="grid gap-3 lg:grid-cols-2">
              {rows.slice(0, 40).map((b) => {
                const canCancel = ['pending', 'approved'].includes(b.status) && new Date(b.slotStart).getTime() > now;
                return (
                  <li key={b.id} className="card card-hover p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div><p className="font-mono text-sm font-bold">{b.id}</p><p className="text-xs text-ink-muted">{fmtDate(b.slotStart)}</p></div>
                      <BookingStatus status={b.status} />
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                      <div><dt className="text-xs text-ink-muted">Arrival</dt><dd>{fmtDT(b.arrivalAt)}</dd></div>
                      <div><dt className="text-xs text-ink-muted">Departure</dt><dd>{fmtDT(b.departureAt)}</dd></div>
                      <div><dt className="text-xs text-ink-muted">Port / slot</dt><dd>{b.portId} · {fmtTime(b.slotStart)}–{fmtTime(b.slotEnd)}</dd></div>
                      <div><dt className="text-xs text-ink-muted">Requested SOC</dt><dd>{b.currentSoc}% → {b.targetSoc}%</dd></div>
                      <div><dt className="text-xs text-ink-muted">Allocated power</dt><dd className="font-semibold">{b.allocatedKw != null ? kw(b.allocatedKw) : b.status === 'completed' ? 'Session ended' : 'Assigned when charging runs'}</dd></div>
                      {b.status === 'active' && <div><dt className="text-xs text-ink-muted">Estimated SOC</dt><dd>≈{Math.round(b.estimatedSoc)}%</dd></div>}
                    </dl>
                    {b.managerNote && <p className="mt-3 rounded-md bg-canvas p-2 text-xs"><strong>Manager note:</strong> {b.managerNote}</p>}
                    {canCancel && (
                      <div className="mt-3 flex justify-end"><button type="button" className="btn btn-secondary btn-sm" onClick={() => setCancelId(b.id)}><XCircle size={14} aria-hidden="true" /> Cancel booking</button></div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="card card-pad py-10 text-center text-sm text-ink-muted">
              <Clock className="mx-auto mb-2" aria-hidden="true" />
              No {tab} bookings.
              {tab === 'upcoming' && <div className="mt-3"><Link to="/member/book" className="btn btn-primary btn-sm">Book a slot</Link></div>}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={Boolean(cancelling)}
        onClose={() => setCancelId(null)}
        size="sm"
        title={`Cancel ${cancelId}?`}
        description={cancelling ? `${cancelling.portId} · ${fmtDT(cancelling.slotStart)}. The slot will be released for other members.` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelId(null)}>Keep booking</Button>
            <Button variant="danger" loading={pending} onClick={async () => { const r = await run(() => chargeSync.cancelBooking(view.account.memberId, cancelId)); if (r.ok) setCancelId(null); }}>Cancel booking</Button>
          </>
        }
      />
    </div>
  );
}

/* ============================== Charging history =========================== */

export function ChargingHistory() {
  const ctx = useMemberCtx();
  return (
    <Guard ctx={ctx}>
      {(view) => {
        const months = monthlySeries(view.sessions, 6);
        const s = view.stats;
        return (
          <div className="space-y-6">
            <PageTitle title="Charging history" lede="Only your own sessions are shown." />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Total energy" value={kwh(s.lifetimeEnergyKwh, 0)} />
              <Stat label="Sessions" value={s.totalSessions} />
              <Stat label="Total time" value={hrs(s.totalHours)} />
              <Stat label="Total spent (estimate)" value={inr(s.totalCostInr)} />
            </div>
            <Section id="chart" title="Monthly energy consumption" actions={view.sessions.some((x) => x.source === 'simulated') ? <SourceTag kind="simulated" /> : null}>
              <div className="h-64 w-full" role="img" aria-label="Bar chart of monthly energy consumption">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={months} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                    <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tick={axisTick} tickLine={false} />
                    <YAxis tick={axisTick} tickLine={false} axisLine={false} unit=" kWh" width={60} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} kWh`, 'Energy']} />
                    <Bar dataKey="energyKwh" fill={CHART.emerald} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Section>
            <Section id="table" title={`Sessions (${view.sessions.length})`} pad>
              {view.sessions.length ? (
                <div className="table-scroll rounded-lg border border-line">
                  <table className="table">
                    <thead><tr><th>Date</th><th className="text-right">Energy consumed</th><th className="text-right">Duration</th><th className="text-right">Starting SOC</th><th className="text-right">Final SOC</th><th className="text-right">Cost</th><th>Data</th></tr></thead>
                    <tbody>
                      {view.sessions.map((x) => (
                        <tr key={x.id}>
                          <td className="whitespace-nowrap">{fmtDT(x.startedAt)}<span className="block text-xs text-ink-muted">{x.portId} · {x.id}</span></td>
                          <td className="text-right font-semibold">{kwh(sessionEnergy(x))}</td>
                          <td className="text-right">{hrs(sessionHours(x))}</td>
                          <td className="text-right">{x.startSoc}%</td>
                          <td className="text-right">{x.endSoc != null ? `${x.endSoc}%` : '—'}</td>
                          <td className="text-right">{inr(x.costInr)}</td>
                          <td>{x.source === 'simulated' ? <SourceTag kind="simulated" /> : <span className="badge badge-neutral">{sessionSourceLabel(x)}</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="py-8 text-center text-sm text-ink-muted">No charging sessions yet. Completed bookings appear here.</p>}
            </Section>
          </div>
        );
      }}
    </Guard>
  );
}

/* ================================= Profile ================================= */

export function MemberProfile() {
  const ctx = useMemberCtx();
  const { refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <Guard ctx={ctx}>
      {(view) => <ProfileInner view={view} refreshUser={refreshUser} onLogout={async () => { await logout(); navigate('/', { replace: true }); }} />}
    </Guard>
  );
}

function ProfileInner({ view, refreshUser, onLogout }) {
  const [values, setValues] = useState({ name: view.account.name, email: view.account.email });
  const { run, pending, error } = useAction();
  const [saved, setSaved] = useState(false);
  const v = view.vehicles[0];
  const submit = async (e) => {
    e.preventDefault();
    setSaved(false);
    const res = await run(() => chargeSync.updateProfile(view.account.id, values));
    if (res.ok) {
      setSaved(true);
      refreshUser();
    }
  };
  return (
    <div className="space-y-6">
      <PageTitle title="My profile" />
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card overflow-hidden lg:col-span-1">
          <div className="bg-brand-forest p-5 text-white">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-white/15 text-xl font-bold">{view.account.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}</span>
            <p className="mt-3 text-lg font-bold">{view.account.name}</p>
            <p className="text-sm text-white/80">{view.account.email}</p>
          </div>
          <div className="space-y-3 p-5 text-sm">
            <div>
              <p className="text-xs text-ink-muted">Member ID</p>
              <div className="flex items-center gap-2"><span className="font-mono text-lg font-bold"><IdCard size={16} className="mr-1 inline" aria-hidden="true" />{view.account.memberId}</span><CopyButton text={view.account.memberId} /></div>
            </div>
            <p><span className="text-ink-muted">Member since</span> {fmtDate(view.account.createdAt)}</p>
            <p>{view.account.verified ? <StatusBadge tone="success">Verified</StatusBadge> : <StatusBadge tone="warning">Unverified demo account</StatusBadge>}</p>
            <button type="button" className="btn btn-secondary w-full" onClick={onLogout}><LogOut size={16} aria-hidden="true" /> Logout</button>
          </div>
        </section>
        <div className="space-y-6 lg:col-span-2">
          <Section id="acc" title="Account details">
            <form onSubmit={submit} noValidate className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="p-name" label="Name" error={error?.details?.name}><input id="p-name" className="input" value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} /></Field>
                <Field id="p-email" label="Email" error={error?.details?.email}><input id="p-email" type="email" className="input" value={values.email} onChange={(e) => setValues({ ...values, email: e.target.value })} /></Field>
              </div>
              <p className="text-xs text-ink-muted">If you change your email, use the new email with your Member ID next time you log in.</p>
              <ErrorNotice error={error} />
              {saved && <p className="text-sm font-semibold text-success-ink" role="status">Profile updated.</p>}
              <Button type="submit" leftIcon={Save} loading={pending}>Save profile</Button>
            </form>
          </Section>
          <Section id="veh" title="Vehicle information" actions={<Link to="/member/vehicle" className="btn btn-ghost btn-sm">Manage vehicle <ArrowRight size={14} aria-hidden="true" /></Link>}>
            {v ? (
              <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div><dt className="text-xs text-ink-muted">Vehicle</dt><dd className="font-semibold">{v.model}</dd></div>
                <div><dt className="text-xs text-ink-muted">Vehicle ID</dt><dd className="font-mono font-semibold">{v.id}</dd></div>
                <div><dt className="text-xs text-ink-muted">Battery</dt><dd className="font-semibold">{kwh(v.batteryKwh)}</dd></div>
                <div><dt className="text-xs text-ink-muted">Max charging</dt><dd className="font-semibold">{kw(v.maxChargeKw)}</dd></div>
              </dl>
            ) : <NoVehicleBanner />}
          </Section>
        </div>
      </div>
    </div>
  );
}

/* ================================= Settings ================================ */

export function MemberSettings() {
  const ctx = useMemberCtx();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState({ current: '', next: '', confirm: '' });
  const { run, pending, error } = useAction();
  const [done, setDone] = useState(false);
  return (
    <Guard ctx={ctx}>
      {(view) => (
        <div className="space-y-6">
          <PageTitle title="Settings" lede="Manage your account security." />
          <div className="grid gap-6 lg:grid-cols-2">
            <Section id="pw" title="Change password">
              <form noValidate className="space-y-4" onSubmit={async (e) => {
                e.preventDefault();
                setDone(false);
                const r = await run(() => chargeSync.changePassword(view.account.id, values));
                if (r.ok) { setDone(true); setValues({ current: '', next: '', confirm: '' }); }
              }}>
                <Field id="s-cur" label="Current password" error={error?.details?.current}><input id="s-cur" type="password" autoComplete="current-password" className="input" value={values.current} onChange={(e) => setValues({ ...values, current: e.target.value })} /></Field>
                <Field id="s-new" label="New password" hint="8+ characters with a letter and a number" error={error?.details?.next}><input id="s-new" type="password" autoComplete="new-password" className="input" value={values.next} onChange={(e) => setValues({ ...values, next: e.target.value })} /></Field>
                <Field id="s-con" label="Confirm new password" error={error?.details?.confirm}><input id="s-con" type="password" autoComplete="new-password" className="input" value={values.confirm} onChange={(e) => setValues({ ...values, confirm: e.target.value })} /></Field>
                <ErrorNotice error={error} />
                {done && <p className="text-sm font-semibold text-success-ink" role="status">Password changed.</p>}
                <Button type="submit" leftIcon={KeyRound} loading={pending}>Update password</Button>
              </form>
            </Section>
            <Section id="acct" title="Account">
              <ul className="space-y-3 text-sm">
                <li className="flex items-start gap-2"><Gauge size={16} className="mt-0.5 text-brand-blue" aria-hidden="true" /> Your bookings and history are private to your Member ID. Site managers see them only to manage charging.</li>
                <li className="flex items-start gap-2"><Info size={16} className="mt-0.5 text-brand-blue" aria-hidden="true" /> Passwords are stored only as a salted hash.</li>
                <li className="flex items-start gap-2"><Plug size={16} className="mt-0.5 text-brand-blue" aria-hidden="true" /> This build is not connected to charging hardware; charging figures are estimates or simulated.</li>
              </ul>
              <button type="button" className="btn btn-secondary mt-5" onClick={async () => { await logout(); navigate('/', { replace: true }); }}><LogOut size={16} aria-hidden="true" /> Sign out</button>
            </Section>
          </div>
        </div>
      )}
    </Guard>
  );
}
