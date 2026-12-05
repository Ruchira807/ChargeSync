import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Play,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sliders,
  Upload,
} from 'lucide-react';
import Modal from '../common/Modal.jsx';
import Button from '../common/Button.jsx';
import { ErrorNotice, Field, Section, StatusBadge, fmtDT, kw, kwh } from '../cs/ui.jsx';
import { chargeSync } from '../../services/chargeSyncService.js';
import { useAction } from '../../hooks/useChargeSync.js';

const toLocalInput = (ms) => {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/* ==================== 1. Site Config & Scheduling Tick Bar ==================== */

export function SiteAndTickBar({ view, onRefresh, onOpenAddEV, onTickResult }) {
  const site = view.siteConfig;
  const s = view.scheduler;
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    site_name: site?.site_name ?? '',
    feeder_limit_kw: site?.feeder_limit_kw ?? 100,
    default_building_load_kw: site?.default_building_load_kw ?? 45,
    safety_margin_kw: site?.safety_margin_kw ?? 0,
    tick_interval_minutes: site?.tick_interval_minutes ?? 15,
    active_strategy: site?.active_strategy ?? 'proposed',
  });
  const [tickBuilding, setTickBuilding] = useState('');
  const [advanceClock, setAdvanceClock] = useState(false);
  const [simClockMs, setSimClockMs] = useState(null);
  const [banner, setBanner] = useState(null);
  const { run, pending, error, setError } = useAction();

  useEffect(() => {
    if (site && !editing) {
      setForm({
        site_name: site.site_name,
        feeder_limit_kw: site.feeder_limit_kw,
        default_building_load_kw: site.default_building_load_kw,
        safety_margin_kw: site.safety_margin_kw,
        tick_interval_minutes: site.tick_interval_minutes,
        active_strategy: site.active_strategy,
      });
    }
  }, [site, editing]);

  const validateSite = () => {
    const f = Number(form.feeder_limit_kw);
    const b = Number(form.default_building_load_kw);
    const r = Number(form.safety_margin_kw);
    const t = Number(form.tick_interval_minutes);
    if (!Number.isFinite(f) || f <= 0 || f > 5000) return 'Feeder limit must be between 0.1 and 5000 kW.';
    if (!Number.isFinite(b) || b < 0 || b > 5000) return 'Building load must be between 0 and 5000 kW.';
    if (!Number.isFinite(r) || r < 0 || r >= f) return 'Safety reserve must be >= 0 and strictly lower than feeder limit.';
    if (!Number.isInteger(t) || t < 1 || t > 120) return 'Scheduling interval must be an integer between 1 and 120 minutes.';
    return null;
  };

  const saveSite = async (e) => {
    e.preventDefault();
    const errMsg = validateSite();
    if (errMsg) {
      setError({ message: errMsg });
      return;
    }
    const res = await run(() =>
      chargeSync.backend.updateSiteConfig({
        site_name: form.site_name.trim() || site.site_name,
        feeder_limit_kw: Number(form.feeder_limit_kw),
        default_building_load_kw: Number(form.default_building_load_kw),
        safety_margin_kw: Number(form.safety_margin_kw),
        tick_interval_minutes: Number(form.tick_interval_minutes),
        active_strategy: form.active_strategy,
      }),
    );
    if (res.ok) {
      setEditing(false);
      setBanner({ tone: 'success', text: 'Site configuration saved to backend.' });
      onRefresh?.();
    }
  };

  const triggerTick = async () => {
    setBanner(null);
    const payload = {
      strategy_name: form.active_strategy || site?.active_strategy,
      dt_minutes: Number(form.tick_interval_minutes) || site?.tick_interval_minutes || 15,
    };
    if (tickBuilding !== '') {
      const bVal = Number(tickBuilding);
      if (!Number.isFinite(bVal) || bVal < 0 || bVal > 5000) {
        setError({ message: 'Override building load must be between 0 and 5000 kW.' });
        return;
      }
      payload.building_load_kw = bVal;
    }
    if (advanceClock) {
      const base = simClockMs || (view.latestTick ? new Date(view.latestTick.tick_time).getTime() : Date.now());
      const nextMs = base + payload.dt_minutes * 60000;
      setSimClockMs(nextMs);
      payload.now = new Date(nextMs).toISOString();
    }
    const res = await run(() => chargeSync.backend.runScheduleTick(payload));
    if (res.ok) {
      const t = res.result;
      setBanner({
        tone: t.feeder_breach ? 'warning' : 'success',
        text: `Tick executed (${t.strategy_name}, ${t.dt_minutes} min): EV load ${t.total_ev_load_kw.toFixed(2)} kW, Building ${t.building_load_kw.toFixed(2)} kW, Available EV budget ${t.available_ev_power_kw.toFixed(2)} kW — ${t.feeder_breach ? `FEEDER BREACH (+${t.overload_kw.toFixed(2)} kW)` : 'Feeder Safe'}.`,
      });
      onTickResult?.(t);
      onRefresh?.();
    }
  };

  return (
    <Section
      id="site-controls"
      title="Site & Scheduler Controls"
      subtitle={`Feeder ${kw(s.siteLimitKw)} · Reserve ${kw(s.reserveKw)} · Building ${kw(s.buildingKw)} · Available EV ${kw(s.headroomKw)} · Interval ${site?.tick_interval_minutes ?? 15} min`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={s.feederBreach ? 'critical' : 'success'}>
            {s.feederBreach ? `Overload +${s.overloadKw.toFixed(1)} kW` : 'Feeder Safe'}
          </StatusBadge>
          <Button size="sm" variant="secondary" leftIcon={Sliders} onClick={() => { setEditing((v) => !v); setError(null); }}>
            {editing ? 'Close Config' : 'Configure Site'}
          </Button>
          {onOpenAddEV && (
            <Button size="sm" variant="secondary" leftIcon={Plus} onClick={onOpenAddEV}>
              Add EV Request
            </Button>
          )}
          <Button size="sm" leftIcon={Play} loading={pending} onClick={triggerTick}>
            Run Scheduling Tick
          </Button>
          <Button size="sm" variant="ghost" leftIcon={RefreshCw} onClick={() => onRefresh?.()} title="Refresh from backend">
            Refresh
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <ErrorNotice error={error} />
        {banner && (
          <div className={`flex items-start gap-2 rounded-lg p-3 text-sm ${banner.tone === 'warning' ? 'bg-warning-tint text-warning-ink' : 'bg-success-tint text-success-ink'}`} role="status">
            {banner.tone === 'warning' ? <AlertTriangle size={16} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={16} className="mt-0.5 shrink-0" />}
            <span>{banner.text}</span>
          </div>
        )}

        <div className="flex flex-wrap items-end gap-4 rounded-lg border border-line bg-canvas/50 p-3 text-xs">
          <label className="block">
            <span className="font-semibold text-ink-soft">Strategy</span>
            <select
              className="input !min-h-8 mt-1 !py-1 text-xs"
              value={form.active_strategy}
              onChange={(e) => setForm((f) => ({ ...f, active_strategy: e.target.value }))}
            >
              {(view.strategies?.length ? view.strategies : [{ name: 'proposed' }, { name: 'edf' }, { name: 'basic_urgency' }, { name: 'uncoordinated' }]).map((st) => (
                <option key={st.name} value={st.name}>{st.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="font-semibold text-ink-soft">Tick Building Load Override (kW)</span>
            <input
              type="number"
              step="0.5"
              min="0"
              max="5000"
              placeholder={`${site?.default_building_load_kw ?? 45} (site default)`}
              className="input !min-h-8 mt-1 w-44 !py-1 text-xs"
              value={tickBuilding}
              onChange={(e) => setTickBuilding(e.target.value)}
            />
          </label>
          <label className="flex items-center gap-2 pb-1.5 font-medium text-ink-soft">
            <input type="checkbox" className="h-4 w-4 accent-[#047857]" checked={advanceClock} onChange={(e) => setAdvanceClock(e.target.checked)} />
            Advance simulation clock (+{form.tick_interval_minutes} min/tick)
          </label>
          <div className="ml-auto flex flex-wrap gap-3 text-right">
            <span><strong>Effective Limit:</strong> {kw(s.effectiveLimitKw)}</span>
            <span><strong>EV Load:</strong> {kw(s.evLoadKw)}</span>
            <span><strong>Site Load:</strong> {kw(s.totalLoadKw)}</span>
          </div>
        </div>

        {editing && (
          <form onSubmit={saveSite} className="grid gap-3 rounded-lg border border-brand-cyan/40 bg-surface p-4 sm:grid-cols-2 lg:grid-cols-6">
            <Field id="sc-name" label="Site Name">
              <input id="sc-name" className="input" value={form.site_name} onChange={(e) => setForm({ ...form, site_name: e.target.value })} />
            </Field>
            <Field id="sc-feeder" label="Feeder Limit (kW)">
              <input id="sc-feeder" type="number" step="0.5" min="1" max="5000" className="input" value={form.feeder_limit_kw} onChange={(e) => setForm({ ...form, feeder_limit_kw: e.target.value })} />
            </Field>
            <Field id="sc-building" label="Default Building Load (kW)">
              <input id="sc-building" type="number" step="0.5" min="0" max="5000" className="input" value={form.default_building_load_kw} onChange={(e) => setForm({ ...form, default_building_load_kw: e.target.value })} />
            </Field>
            <Field id="sc-reserve" label="Safety Reserve (kW)">
              <input id="sc-reserve" type="number" step="0.5" min="0" max="1000" className="input" value={form.safety_margin_kw} onChange={(e) => setForm({ ...form, safety_margin_kw: e.target.value })} />
            </Field>
            <Field id="sc-dt" label="Interval (min)">
              <input id="sc-dt" type="number" step="1" min="1" max="120" className="input" value={form.tick_interval_minutes} onChange={(e) => setForm({ ...form, tick_interval_minutes: e.target.value })} />
            </Field>
            <div className="flex items-end gap-2">
              <Button type="submit" loading={pending} leftIcon={Save} className="w-full">Save Site</Button>
            </div>
          </form>
        )}
      </div>
    </Section>
  );
}

/* ========================= 2. Add EV Request Modal ========================== */

export function AddEVRequestModal({ open, onClose, users = [], onCreated }) {
  const defaultDeadline = useMemo(() => toLocalInput(Date.now() + 3 * 3600000), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState({
    ev_id: 'EV-101',
    user_code: 'DRV-01',
    user_name: '',
    vehicle_model: '',
    charger_id: 'CH-01',
    battery_capacity_kwh: '50',
    current_soc: '25',
    target_soc: '80',
    max_power_kw: '7.4',
    deadline_at: defaultDeadline,
    waiting_hours: '0',
    preference: 'FLEX',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const { run, pending, error, setError } = useAction();

  useEffect(() => {
    if (open) {
      setError(null);
      setFieldErrors({});
    }
  }, [open, setError]);

  const matchedUser = users.find((u) => u.user_code.toLowerCase() === form.user_code.trim().toLowerCase());
  const reqEnergy = useMemo(() => {
    const cap = Number(form.battery_capacity_kwh);
    const cur = Number(form.current_soc);
    const tgt = Number(form.target_soc);
    if (!Number.isFinite(cap) || !Number.isFinite(cur) || !Number.isFinite(tgt) || cap <= 0 || tgt < cur) return 0;
    return Math.round(((tgt - cur) / 100) * cap * 100) / 100;
  }, [form.battery_capacity_kwh, form.current_soc, form.target_soc]);

  const validate = () => {
    const errs = {};
    if (form.user_code.trim().length < 2) errs.user_code = 'User ID must be at least 2 characters.';
    if (!form.charger_id.trim()) errs.charger_id = 'Enter a Charger ID (e.g. CH-01).';
    const cap = Number(form.battery_capacity_kwh);
    const cur = Number(form.current_soc);
    const tgt = Number(form.target_soc);
    const pwr = Number(form.max_power_kw);
    const waitH = Number(form.waiting_hours || 0);
    if (!Number.isFinite(cap) || cap <= 0 || cap > 300) errs.battery_capacity_kwh = 'Battery capacity must be > 0 and <= 300 kWh.';
    if (!Number.isFinite(cur) || cur < 0 || cur > 100) errs.current_soc = 'Current SOC must be 0–100%.';
    if (!Number.isFinite(tgt) || tgt <= 0 || tgt > 100) errs.target_soc = 'Target SOC must be 1–100%.';
    else if (Number.isFinite(cur) && tgt < cur) errs.target_soc = 'Target SOC must be >= Current SOC.';
    if (!Number.isFinite(pwr) || pwr <= 0 || pwr > 350) errs.max_power_kw = 'Max charging power must be > 0 and <= 350 kW.';
    if (!Number.isFinite(waitH) || waitH < 0 || waitH > 168) errs.waiting_hours = 'Waiting hours must be 0–168.';
    const dlMs = new Date(form.deadline_at).getTime();
    if (!Number.isFinite(dlMs) || dlMs <= Date.now()) errs.deadline_at = 'Departure deadline must be in the future.';
    return errs;
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate();
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;
    const payload = {
      user_code: form.user_code.trim(),
      user_name: form.user_name.trim() || null,
      ev_id: form.ev_id.trim() || null,
      vehicle_model: form.vehicle_model.trim() || null,
      charger_id: form.charger_id.trim(),
      battery_capacity_kwh: Number(form.battery_capacity_kwh),
      current_soc: Number(form.current_soc),
      target_soc: Number(form.target_soc),
      max_power_kw: Number(form.max_power_kw),
      arrival_at: new Date().toISOString(),
      deadline_at: new Date(form.deadline_at).toISOString(),
      waiting_hours: Number(form.waiting_hours || 0),
      preference: form.preference,
      data_source: 'user_input',
    };
    const res = await run(() => chargeSync.backend.createSession(payload));
    if (res.ok) {
      onCreated?.(res.result);
      onClose();
    }
  };

  const setHoursAhead = (h) => {
    setForm((f) => ({ ...f, deadline_at: toLocalInput(Date.now() + h * 3600000) }));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Add EV Charging Request"
      description="Submit a live charging session to the FastAPI backend."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={pending} leftIcon={Plus} onClick={submit}>Submit EV Request</Button>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <ErrorNotice error={error} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field id="ev-id" label="EV ID" error={fieldErrors.ev_id}>
            <input id="ev-id" className="input font-mono" value={form.ev_id} onChange={(e) => setForm({ ...form, ev_id: e.target.value })} placeholder="EV-101" />
          </Field>
          <Field id="ev-user" label="User ID" error={fieldErrors.user_code} required>
            <input id="ev-user" className="input font-mono" value={form.user_code} onChange={(e) => setForm({ ...form, user_code: e.target.value })} placeholder="DRV-01" />
          </Field>
          <Field id="ev-charger" label="Charger ID" error={fieldErrors.charger_id} required>
            <input id="ev-charger" list="charger-suggestions" className="input font-mono" value={form.charger_id} onChange={(e) => setForm({ ...form, charger_id: e.target.value })} placeholder="CH-01" />
            <datalist id="charger-suggestions">
              {['CH-01', 'CH-02', 'CH-03', 'CH-04', 'CH-05', 'CH-06'].map((c) => <option key={c} value={c} />)}
            </datalist>
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas px-3 py-2 text-xs">
          <span>
            <strong>Trust Score Policy:</strong>{' '}
            {matchedUser
              ? `${matchedUser.user_code} (${matchedUser.name}) — Trust ${matchedUser.trust_score.toFixed(2)} (${matchedUser.reliable_departures} on-time, ${matchedUser.late_departures} late, ${matchedUser.unverified_departures} unverified)`
              : `New user '${form.user_code || '...'}' starts at 0.50 trust (-0.10 per verified departure > 15 min late)`}
          </span>
          <span className="font-semibold text-brand-forest">Required Energy: {kwh(reqEnergy)}</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="ev-uname" label="Driver Name (if new user)">
            <input id="ev-uname" className="input" value={form.user_name} onChange={(e) => setForm({ ...form, user_name: e.target.value })} placeholder="Optional" />
          </Field>
          <Field id="ev-model" label="Vehicle Model (optional)">
            <input id="ev-model" className="input" value={form.vehicle_model} onChange={(e) => setForm({ ...form, vehicle_model: e.target.value })} placeholder="e.g. Tata Nexon EV" />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <Field id="ev-bat" label="Battery (kWh)" error={fieldErrors.battery_capacity_kwh} required>
            <input id="ev-bat" type="number" step="0.5" min="1" max="300" className="input" value={form.battery_capacity_kwh} onChange={(e) => setForm({ ...form, battery_capacity_kwh: e.target.value })} />
          </Field>
          <Field id="ev-cur" label="Current SOC (%)" error={fieldErrors.current_soc} required>
            <input id="ev-cur" type="number" step="1" min="0" max="100" className="input" value={form.current_soc} onChange={(e) => setForm({ ...form, current_soc: e.target.value })} />
          </Field>
          <Field id="ev-tgt" label="Target SOC (%)" error={fieldErrors.target_soc} required>
            <input id="ev-tgt" type="number" step="1" min="1" max="100" className="input" value={form.target_soc} onChange={(e) => setForm({ ...form, target_soc: e.target.value })} />
          </Field>
          <Field id="ev-pwr" label="Max Power (kW)" error={fieldErrors.max_power_kw} required>
            <input id="ev-pwr" type="number" step="0.1" min="0.5" max="350" className="input" value={form.max_power_kw} onChange={(e) => setForm({ ...form, max_power_kw: e.target.value })} />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field id="ev-dl" label="Departure Deadline" error={fieldErrors.deadline_at} required>
            <input id="ev-dl" type="datetime-local" className="input" value={form.deadline_at} onChange={(e) => setForm({ ...form, deadline_at: e.target.value })} />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {[1, 2, 4, 6].map((h) => (
                <button key={h} type="button" className="btn btn-ghost btn-sm !px-1.5 !py-0.5 text-xs" onClick={() => setHoursAhead(h)}>+{h}h</button>
              ))}
            </div>
          </Field>
          <Field id="ev-wait" label="Initial Waiting (hours)" error={fieldErrors.waiting_hours} hint="Optional fairness wait">
            <input id="ev-wait" type="number" step="0.25" min="0" max="168" className="input" value={form.waiting_hours} onChange={(e) => setForm({ ...form, waiting_hours: e.target.value })} />
          </Field>
          <Field id="ev-pref" label="Preference">
            <select id="ev-pref" className="input" value={form.preference} onChange={(e) => setForm({ ...form, preference: e.target.value })}>
              <option value="FLEX">FLEX</option>
              <option value="PRIORITY">PRIORITY</option>
            </select>
          </Field>
        </div>
      </form>
    </Modal>
  );
}

/* ==================== 3. Revise Deadline & Depart Modals =================== */

export function ReviseDeadlineModal({ session, onClose, onDone }) {
  const [newDeadline, setNewDeadline] = useState(() =>
    session ? toLocalInput(Math.max(Date.now() + 3600000, new Date(session.deadlineAt).getTime() + 3600000)) : '',
  );
  const { run, pending, error } = useAction();

  if (!session) return null;
  const submit = async () => {
    const res = await run(() =>
      chargeSync.backend.reviseDeadline(session.id, {
        new_deadline_at: new Date(newDeadline).toISOString(),
        now: new Date().toISOString(),
      }),
    );
    if (res.ok) {
      onDone?.(res.result);
      onClose();
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Revise Deadline — Session #${session.id}`}
      description={`${session.evId} (${session.memberId}) · Current deadline ${fmtDT(session.deadlineAt)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={pending} leftIcon={Clock} onClick={submit}>Update Deadline</Button>
        </>
      }
    >
      <div className="space-y-3">
        <ErrorNotice error={error} />
        <Field id="rev-dl" label="New Departure Deadline">
          <input id="rev-dl" type="datetime-local" className="input" value={newDeadline} onChange={(e) => setNewDeadline(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

export function DepartSessionModal({ session, onClose, onDone }) {
  const [departedAt, setDepartedAt] = useState(() => toLocalInput(Date.now()));
  const [verified, setVerified] = useState(true);
  const { run, pending, error } = useAction();

  if (!session) return null;
  const dlMs = new Date(session.deadlineAt).getTime();
  const depMs = new Date(departedAt).getTime();
  const lateMins = Number.isFinite(depMs) ? Math.round((depMs - dlMs) / 60000) : 0;

  const previewOutcome = !verified
    ? 'unverified (trust unchanged)'
    : lateMins > 15
      ? `late (+${lateMins} min > 15 min grace — deducts 0.10 trust)`
      : 'reliable (on time / within 15 min grace — trust unchanged)';

  const submit = async () => {
    const res = await run(() =>
      chargeSync.backend.departSession(session.id, {
        departed_at: new Date(departedAt).toISOString(),
        verified,
      }),
    );
    if (res.ok) {
      onDone?.(res.result);
      onClose();
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Record Departure — Session #${session.id}`}
      description={`${session.evId} (${session.memberId}) · Deadline ${fmtDT(session.deadlineAt)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={pending} leftIcon={ShieldCheck} onClick={submit}>Confirm Departure</Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <ErrorNotice error={error} />
        <Field id="dep-at" label="Departure Time">
          <input id="dep-at" type="datetime-local" className="input" value={departedAt} onChange={(e) => setDepartedAt(e.target.value)} />
          <div className="mt-1.5 flex flex-wrap gap-1">
            <button type="button" className="btn btn-ghost btn-sm !px-1.5 !py-0.5 text-xs" onClick={() => setDepartedAt(toLocalInput(dlMs))}>On deadline</button>
            <button type="button" className="btn btn-ghost btn-sm !px-1.5 !py-0.5 text-xs" onClick={() => setDepartedAt(toLocalInput(dlMs + 25 * 60000))}>+25m late</button>
          </div>
        </Field>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="h-4 w-4 accent-[#047857]" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
          Verified departure (unverified unplugs do not alter trust)
        </label>
        <p className="rounded-lg bg-canvas p-2.5 text-xs text-ink-soft">
          <strong>Outcome preview:</strong> {previewOutcome}
        </p>
      </div>
    </Modal>
  );
}

/* ==================== 4. Scenario & Simulation Benchmark =================== */

export function ScenarioBenchmarkPanel({ onLoadedToLive }) {
  const [presets, setPresets] = useState([]);
  const [presetName, setPresetName] = useState('evening_peak');
  const [simResult, setSimResult] = useState(null);
  const [jsonStatus, setJsonStatus] = useState(null);
  const { run, pending, error, setError } = useAction();

  useEffect(() => {
    chargeSync.backend.getSimulationPresets().then(setPresets).catch(() => {});
  }, []);

  const runPreset = async () => {
    setJsonStatus(null);
    const res = await run(() =>
      chargeSync.backend.runSimulation({
        preset_name: presetName,
        strategies: ['proposed', 'edf', 'basic_urgency', 'uncoordinated'],
      }),
    );
    if (res.ok) setSimResult(res.result);
  };

  const handleJsonUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setJsonStatus(null);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data.site || !Array.isArray(data.evs)) {
        throw new Error('JSON must contain "site" and "evs" array (scenario_1.json / scenario_2.json format).');
      }
      const res = await run(async () => {
        await chargeSync.backend.updateSiteConfig({
          site_name: data.scenario_name || file.name,
          feeder_limit_kw: Number(data.site.feeder_limit_kw),
          default_building_load_kw: Number(data.site.building_load_kw),
          safety_margin_kw: Number(data.site.safety_reserve_kw ?? 0),
          tick_interval_minutes: Number(data.site.interval_minutes ?? 15),
          active_strategy: 'proposed',
        });
        const nowMs = Date.now();
        let created = 0;
        const skipped = [];
        for (const ev of data.evs) {
          try {
            await chargeSync.backend.createSession({
              user_code: ev.user_id,
              ev_id: ev.ev_id,
              charger_id: ev.charger_id,
              battery_capacity_kwh: Number(ev.battery_capacity_kwh),
              current_soc: Number(ev.current_soc),
              target_soc: Number(ev.target_soc),
              max_power_kw: Number(ev.max_power_kw),
              arrival_at: new Date(nowMs - Number(ev.waiting_hours || 0) * 3600000).toISOString(),
              deadline_at: new Date(nowMs + Number(ev.departure_after_hours) * 3600000).toISOString(),
              waiting_hours: Number(ev.waiting_hours || 0),
              data_source: 'simulated',
            });
            created += 1;
          } catch (err) {
            skipped.push(`${ev.ev_id}: ${err.message}`);
          }
        }
        const tick = await chargeSync.backend.runScheduleTick({
          strategy_name: 'proposed',
          building_load_kw: Number(data.site.building_load_kw),
          dt_minutes: Number(data.site.interval_minutes ?? 15),
        });
        return { created, skipped, tick, name: data.scenario_name || file.name };
      });
      if (res.ok) {
        const { created, skipped, name } = res.result;
        setJsonStatus(
          `Loaded "${name}": ${created} EV session(s) created and 1 scheduling tick executed.${skipped.length ? ` Skipped (${skipped.join('; ')})` : ''}`,
        );
        onLoadedToLive?.();
      }
    } catch (err) {
      setError({ message: err.message || 'Invalid JSON scenario file.' });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <Section
      id="scenario-runner"
      title="Strategy Benchmarks & Optional JSON Scenarios"
      subtitle="Run multi-interval strategy comparisons on the FastAPI engine or import scenario_1.json / scenario_2.json as optional test inputs."
    >
      <div className="space-y-4">
        <ErrorNotice error={error} />
        {jsonStatus && <p className="rounded-lg bg-success-tint p-3 text-sm text-success-ink" role="status">{jsonStatus}</p>}

        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm">
            <span className="field-label">Preset Benchmark Scenario</span>
            <select className="input" value={presetName} onChange={(e) => setPresetName(e.target.value)}>
              {(presets.length ? presets : [{ name: 'evening_peak' }, { name: 'trust_gaming' }, { name: 'tight_feeder' }]).map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} {p.ev_count ? `(${p.ev_count} EVs, ${p.site_feeder_limit_kw} kW feeder)` : ''}
                </option>
              ))}
            </select>
          </label>
          <Button leftIcon={Play} loading={pending} onClick={runPreset}>Run Strategy Comparison</Button>
          <label className="btn btn-secondary cursor-pointer">
            <Upload size={16} aria-hidden="true" /> Import Scenario JSON
            <input type="file" accept=".json,application/json" className="hidden" onChange={handleJsonUpload} />
          </label>
        </div>

        {simResult && (
          <div className="space-y-3">
            <p className="text-xs text-ink-soft">
              <strong>{simResult.scenario_name}:</strong> {simResult.scenario_description} ({simResult.total_steps} × {simResult.dt_minutes} min steps, {simResult.site_feeder_limit_kw} kW limit)
            </p>
            <div className="table-scroll rounded-lg border border-line">
              <table className="table table-compact">
                <thead>
                  <tr>
                    <th>Strategy</th>
                    <th className="text-right">Delivered / Requested</th>
                    <th className="text-right">Fulfillment</th>
                    <th className="text-right">Deadlines Met</th>
                    <th className="text-right">Trusted Sat.</th>
                    <th className="text-right">Peak Load</th>
                    <th className="text-right">Feeder Breaches</th>
                    <th className="text-right">Jain Fairness</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.values(simResult.results || {}).map((r) => {
                    const k = r.kpis;
                    return (
                      <tr key={r.strategy_name}>
                        <td className="font-mono font-semibold">{r.strategy_name}</td>
                        <td className="text-right">{kwh(k.total_energy_delivered_kwh)} / {kwh(k.total_energy_requested_kwh)}</td>
                        <td className="text-right">{Math.round(k.demand_fulfillment_rate * 100)}%</td>
                        <td className="text-right">{k.deadlines_met_count} / {k.deadlines_total_count}</td>
                        <td className="text-right">{Math.round(k.trusted_deadline_satisfaction_rate * 100)}%</td>
                        <td className="text-right">{kw(k.peak_site_load_kw)}</td>
                        <td className="text-right">
                          <StatusBadge tone={k.feeder_breach_count > 0 ? 'critical' : 'success'}>
                            {k.feeder_breach_count}
                          </StatusBadge>
                        </td>
                        <td className="text-right font-mono">{k.jain_fairness_index.toFixed(3)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}
