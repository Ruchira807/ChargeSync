/* LEGACY (v1) route table kept for reference only — not imported by the app.
   Replaced by src/App.jsx (role-based ChargeSync). */
import { useEffect } from 'react';
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  Building2,
  Car,
  Cpu,
  Gauge,
  Info,
  LineChart as LineChartIcon,
  ListChecks,
  PlugZap,
  ShieldCheck,
  TrendingUp,
  Wallet,
  Zap,
} from 'lucide-react';


import Brand from '../components/common/Brand.jsx';
import { StatusBadge, SourceTag } from '../components/common/Badge.jsx';
import DashboardLayout from '../components/layout/DashboardLayout.jsx';
import { MODULES } from '../config/navigation.jsx';
import ResidentRequest from '../pages/ResidentRequest.jsx';
import NotFound from '../pages/NotFound.jsx';

/* ==========================================================================
   Shared UI primitives
   ========================================================================== */
function KpiCard({ icon: Icon, label, value, unit, note, prd, source, highlight }) {
  return (
    <article className={`card card-pad ${highlight ? 'is-highlighted' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="kpi-label">{label}</h3>
        <Icon size={18} className="shrink-0 text-brand-blue" aria-hidden="true" />
      </div>
      <p className="mt-2">
        <span className="kpi-value">{value}</span>
        {unit && <span className="kpi-unit">{unit}</span>}
      </p>
      <div className="cluster mt-2">
        {source && <SourceTag kind={source} />}
        {note && <span className="kpi-note">{note}</span>}
        {prd && <span className="kpi-note ml-auto font-mono">{prd}</span>}
      </div>
    </article>
  );
}

/* Scroll to top and keep focus sensible on route change */
function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/* ==========================================================================
   Landing page
   ========================================================================== */
const FEATURES = [
  {
    icon: Gauge,
    title: 'Capacity-aware allocation',
    text: 'EV headroom is recalculated from site limit, building load and reserve, so charging stays within available capacity.',
  },
  {
    icon: ListChecks,
    title: 'Priority scheduling with fairness',
    text: 'Urgency is calculated automatically. Waiting time breaks ties, and residents cannot choose their own priority.',
  },
  {
    icon: Cpu,
    title: 'MILP optimization layer',
    text: 'A secondary optimizer minimizes weighted unmet demand. If it fails, priority scheduling carries on.',
  },
  {
    icon: TrendingUp,
    title: 'Short-term load forecasting',
    text: '15-minute and 1-hour building-load forecasts support planning, always shown apart from measured data.',
  },
  {
    icon: Wallet,
    title: 'Tariffs and savings',
    text: 'Flat, time-of-use and peak/off-peak tariffs with clearly labelled cost estimates and baseline comparisons.',
  },
  {
    icon: ShieldCheck,
    title: 'Alerts and audit trail',
    text: 'Capacity warnings, stale-data flags and suspicious request changes, with every override logged.',
  },
];

function LandingPage() {
  return (
    <div className="min-h-screen">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
        <div className="container-app flex h-topbar items-center justify-between">
          <Brand />
          <nav aria-label="Site" className="cluster">
            <a href="#features" className="btn btn-ghost hidden sm:inline-flex">
              Features
            </a>
            <a href="#sites" className="btn btn-ghost hidden sm:inline-flex">
              Sites
            </a>
            <Link to="/login" className="btn btn-secondary">
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      <main id="main">
        <section className="container-app page-section md:py-16" aria-labelledby="hero-title">
          <div className="grid items-center gap-8 lg:grid-cols-2">
            <div className="animate-fade-in">
              <p className="badge badge-info mb-4">
                <Zap size={12} aria-hidden="true" /> EV charging load coordination
              </p>
              <h1
                id="hero-title"
                className="text-balance text-3xl font-bold md:text-4xl lg:text-[2.75rem] lg:leading-tight"
              >
                Charge every EV without exceeding your site's power limit.
              </h1>
              <p className="mt-4 max-w-xl text-base text-ink-soft">
                ChargeSync gives facility managers one control point for charging
                requests, sessions, scheduling, load and cost across residential
                apartments and IT park campuses.
              </p>
              <div className="cluster mt-6">
                <Link to="/app/dashboard" className="btn btn-primary btn-lg">
                  Open manager dashboard <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <Link to="/register" className="btn btn-secondary btn-lg">
                  Create account
                </Link>
              </div>
            </div>

            <figure className="card card-pad is-highlighted" aria-label="Example headroom calculation">
              <figcaption className="card-title">How headroom is calculated</figcaption>
              <p className="mt-3 rounded-md bg-canvas p-3 font-mono text-sm text-ink">
                EV headroom = max(0, safe limit − building load − reserve)
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-ink-muted">Safe limit</dt>
                  <dd className="kpi-value !text-xl">250 kW</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Building load</dt>
                  <dd className="kpi-value !text-xl">142 kW</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Reserve</dt>
                  <dd className="kpi-value !text-xl">25 kW</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Available for EVs</dt>
                  <dd className="kpi-value !text-xl text-brand-blue-ink">83 kW</dd>
                </div>
              </dl>
              <p className="mt-3 flex items-center gap-2 text-xs text-ink-muted">
                <SourceTag kind="simulated" /> Illustrative values for demonstration.
              </p>
            </figure>
          </div>
        </section>

        <section id="features" className="container-app page-section" aria-labelledby="features-title">
          <h2 id="features-title">Everything the facility manager needs</h2>
          <ul className="auto-grid mt-6 list-none p-0">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="card card-pad">
                <span className="brand-mark" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <h3 className="mt-3">{title}</h3>
                <p className="mt-1 text-sm text-ink-soft">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="sites" className="container-app page-section" aria-labelledby="sites-title">
          <h2 id="sites-title">Built for shared-power sites</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <article className="card card-pad">
              <Building2 className="text-brand-blue" aria-hidden="true" />
              <h3 className="mt-2">Residential apartments</h3>
              <p className="mt-1 text-sm text-ink-soft">
                Many residents share one feeder. ChargeSync schedules around lifts,
                lighting and evening peaks and handles new arrivals without manual
                juggling.
              </p>
            </article>
            <article className="card card-pad">
              <Building2 className="text-brand-blue" aria-hidden="true" />
              <h3 className="mt-2">IT park campuses</h3>
              <p className="mt-1 text-sm text-ink-soft">
                Daytime arrivals with firm departure times and heavy HVAC and
                computing loads. Priority and deadline feasibility keep charging fair
                and predictable.
              </p>
            </article>
          </div>
          <p className="mt-6 flex items-start gap-2 text-sm text-ink-muted">
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            ChargeSync is a software coordination and monitoring interface. It does
            not physically switch or control charging equipment.
          </p>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="container-app flex flex-col gap-2 py-6 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <Brand />
          <p>Demo build. Data shown is simulated.</p>
        </div>
      </footer>
    </div>
  );
}

/* ==========================================================================
   Authentication (UI only; no real credentials are sent or stored)
   ========================================================================== */
function AuthPage({ mode }) {
  const navigate = useNavigate();
  const isRegister = mode === 'register';

  useEffect(() => {
    document.title = `${isRegister ? 'Create account' : 'Sign in'} | ChargeSync`;
  }, [isRegister]);

  const onSubmit = (e) => {
    e.preventDefault();
    navigate('/app/dashboard');
  };

  return (
    <main id="main" className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Brand />
        </div>
        <section className="card card-pad" aria-labelledby="auth-title">
          <h1 id="auth-title" className="!text-2xl">
            {isRegister ? 'Create your account' : 'Sign in'}
          </h1>
          <p className="mt-1 text-sm text-ink-soft">
            {isRegister
              ? 'Set up access for your facility team.'
              : 'Welcome back. Access your facility dashboard.'}
          </p>

          <form onSubmit={onSubmit} className="mt-5 space-y-4" noValidate={false}>
            {isRegister && (
              <>
                <div>
                  <label htmlFor="name" className="field-label">
                    Full name
                  </label>
                  <input id="name" name="name" className="input" autoComplete="name" required />
                </div>
                <div>
                  <label htmlFor="facility" className="field-label">
                    Facility name
                  </label>
                  <input id="facility" name="facility" className="input" required />
                </div>
              </>
            )}
            <div>
              <label htmlFor="email" className="field-label">
                Work email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                className="input"
                autoComplete="email"
                required
              />
            </div>
            <div>
              <label htmlFor="password" className="field-label">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                className="input"
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                minLength={8}
                required
              />
              {isRegister && <p className="field-hint">Use at least 8 characters.</p>}
            </div>
            <button type="submit" className="btn btn-primary w-full">
              {isRegister ? 'Create account' : 'Sign in'}
            </button>
          </form>

          <p
            className="mt-4 flex items-start gap-2 rounded-md bg-warning-tint p-3 text-xs text-warning-ink"
            role="note"
          >
            <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            Demo mode: authentication is mocked. No credentials are sent or stored.
          </p>

          <p className="mt-4 text-center text-sm text-ink-soft">
            {isRegister ? (
              <>
                Already have an account? <Link to="/login">Sign in</Link>
              </>
            ) : (
              <>
                New to ChargeSync? <Link to="/register">Create an account</Link>
              </>
            )}
          </p>
        </section>
        <p className="mt-4 text-center text-sm">
          <Link to="/">Back to home</Link>
        </p>
      </div>
    </main>
  );
}

/* ==========================================================================
   Dashboard (foundation): demonstrates tokens, charts, labelling and the
   PRD capacity model with clearly labelled simulated data.
   ========================================================================== */
const SITE = {
  safeLimitKw: 250,
  reserveKw: 25,
  buildingKw: 142,
  evKw: 58,
  activeSessions: 11,
  peakTodayKw: 211,
};

// 15-minute planning intervals. null = not applicable (measured stops at "now").
const LOAD_SERIES = [
  { t: '09:00', building: 118, ev: 24, forecast: null },
  { t: '09:15', building: 124, ev: 31, forecast: null },
  { t: '09:30', building: 131, ev: 38, forecast: null },
  { t: '09:45', building: 137, ev: 46, forecast: null },
  { t: '10:00', building: 141, ev: 52, forecast: null },
  { t: '10:15', building: 142, ev: 58, forecast: 142 },
  { t: '10:30', building: null, ev: null, forecast: 146 },
  { t: '10:45', building: null, ev: null, forecast: 151 },
  { t: '11:00', building: null, ev: null, forecast: 149 },
  { t: '11:15', building: null, ev: null, forecast: 145 },
];

function DashboardPage() {
  const rawHeadroom = SITE.safeLimitKw - SITE.buildingKw - SITE.reserveKw;
  const headroom = Math.max(0, rawHeadroom); // PRD 4.1: clamp at zero
  const totalLoad = SITE.buildingKw + SITE.evKw;
  const utilization = Math.round((totalLoad / SITE.safeLimitKw) * 100);
  const overCapacity = rawHeadroom <= 0 || totalLoad > SITE.safeLimitKw;
  const nearCapacity = !overCapacity && utilization >= 85;

  const status = overCapacity
    ? { tone: 'critical', text: 'Capacity warning' }
    : nearCapacity
      ? { tone: 'warning', text: 'Approaching limit' }
      : { tone: 'success', text: 'Operating normally' };

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1>Facility overview</h1>
          <p className="page-lede mt-1">
            Site capacity, load and scheduler status at a glance. Charts are
            informational; ChargeSync does not control physical equipment.
          </p>
        </div>
        <StatusBadge tone={status.tone}>{status.text}</StatusBadge>
      </div>

      <section aria-label="Key metrics">
        <div className="kpi-grid">
          <KpiCard icon={Gauge} label="Site capacity" value={SITE.safeLimitKw} unit="kW" note={`Reserve ${SITE.reserveKw} kW`} prd="F01" />
          <KpiCard icon={Building2} label="Building load" value={SITE.buildingKw} unit="kW" source="simulated" prd="F02" />
          <KpiCard icon={PlugZap} label="EV charging load" value={SITE.evKw} unit="kW" source="simulated" prd="F03" />
          <KpiCard icon={Zap} label="Available EV headroom" value={headroom} unit="kW" note="max(0, limit − building − reserve)" prd="F04" highlight />
          <KpiCard icon={Activity} label="Feeder utilization" value={utilization} unit="%" note={`Peak today ${SITE.peakTodayKw} kW`} prd="F05" />
          <KpiCard icon={Car} label="Active sessions" value={SITE.activeSessions} prd="F06" />
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="card xl:col-span-2" aria-labelledby="load-title">
          <div className="card-header">
            <div>
              <h2 id="load-title" className="card-title">
                Building and EV load
              </h2>
              <p className="card-subtitle">15-minute intervals, kW</p>
            </div>
            <div className="cluster justify-end">
              <SourceTag kind="simulated" />
              <SourceTag kind="forecast" />
            </div>
          </div>
          <figure className="m-0 p-2 sm:p-4">
            <div
              className="h-64 w-full sm:h-72"
              role="img"
              aria-label="Area chart of simulated building and EV load with a dashed building-load forecast and a 250 kilowatt site limit line."
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={LOAD_SERIES} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                  <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="t" tick={{ fontSize: 12, fill: '#586C64' }} tickLine={false} axisLine={{ stroke: '#CBD5E1' }} />
                  <YAxis domain={[0, 280]} tick={{ fontSize: 12, fill: '#586C64' }} tickLine={false} axisLine={false} unit=" kW" width={64} />
                  <Tooltip formatter={(v, n) => [`${v} kW`, n]} contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <ReferenceLine
                    y={SITE.safeLimitKw}
                    stroke="#EF4444"
                    strokeDasharray="6 4"
                    label={{ value: 'Site limit', position: 'insideTopRight', fill: '#B91C1C', fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="building" name="Building (simulated)" stackId="load" stroke="#059669" fill="#059669" fillOpacity={0.18} strokeWidth={2} />
                  <Area type="monotone" dataKey="ev" name="EV (simulated)" stackId="load" stroke="#10B981" fill="#10B981" fillOpacity={0.3} strokeWidth={2} />
                  <Line type="monotone" dataKey="forecast" name="Building forecast" stroke="#11261F" strokeWidth={2} strokeDasharray="6 4" dot={false} connectNulls={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <figcaption className="px-2 pt-2 text-xs text-ink-muted">
              Solid areas are simulated readings. The dashed line is a forecast and is
              not a measurement.
            </figcaption>
          </figure>
        </section>

        <section className="card card-pad" aria-labelledby="sched-title">
          <h2 id="sched-title" className="card-title">
            Scheduler status
          </h2>
          <p className="card-subtitle">Demo values</p>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-soft">Priority scheduler (primary)</dt>
              <dd><StatusBadge tone="success">Active</StatusBadge></dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-soft">MILP optimizer (secondary)</dt>
              <dd><StatusBadge tone="neutral">Idle</StatusBadge></dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-soft">Planning interval</dt>
              <dd className="font-semibold tabular">15 min</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-soft">At-risk deadlines</dt>
              <dd><StatusBadge tone="warning">2 requests</StatusBadge></dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-soft">Open alerts</dt>
              <dd><StatusBadge tone="info">3 pending</StatusBadge></dd>
            </div>
          </dl>
          <div className="mt-5" role="status" aria-live="polite">
            <p className="mb-2 text-xs text-ink-muted">Recalculating allocations…</p>
            <div className="charge-loader" aria-hidden="true" />
          </div>
        </section>
      </div>

      <section className="card card-pad" aria-labelledby="modules-title">
        <h2 id="modules-title" className="card-title">
          Sections
        </h2>
        <ul className="auto-grid mt-3 list-none p-0">
          {MODULES.filter((m) => m.path !== 'dashboard').map(({ path, label, icon: Icon }) => (
            <li key={path}>
              <Link to={`/app/${path}`} className="nav-link border border-line">
                <Icon size={18} aria-hidden="true" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ==========================================================================
   Module overview page: shows PRD coverage and the API vs mock data plan for
   each manager section until its full page is built.
   ========================================================================== */
function ModulePage({ module }) {
  const { label, icon: Icon, summary, prd, api, mock } = module;
  return (
    <div className="space-y-6">
      <div className="page-header">
        <div className="flex items-start gap-3">
          <span className="brand-mark" aria-hidden="true">
            <Icon size={18} />
          </span>
          <div>
            <h1>{label}</h1>
            <p className="page-lede mt-1">{summary}</p>
          </div>
        </div>
        <StatusBadge tone="info">Full page in a later batch</StatusBadge>
      </div>

      <section className="card card-pad" aria-labelledby="prd-title">
        <h2 id="prd-title" className="card-title">PRD coverage</h2>
        <ul className="cluster mt-3 list-none p-0">
          {prd.map((id) => (
            <li key={id}>
              <span className="badge badge-neutral font-mono">{id}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-4 md:grid-cols-2" aria-label="Data plan">
        <article className="card card-pad">
          <h2 className="card-title">From the backend API</h2>
          <p className="mt-2 text-sm text-ink-soft">{api}</p>
        </article>
        <article className="card card-pad">
          <h2 className="card-title">Mock data until then</h2>
          <p className="mt-2 text-sm text-ink-soft">{mock}</p>
          <p className="mt-3"><SourceTag kind="simulated" /></p>
        </article>
      </section>
    </div>
  );
}

/* ==========================================================================
   App: route table
   ========================================================================== */
export default function App() {
  return (
    <>
      <RouteEffects />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />

        {/* Resident-facing charging request page */}
        <Route path="/resident/request" element={<ResidentRequest />} />

        {/* Manager application */}
        <Route path="/app" element={<DashboardLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          {MODULES.filter((m) => m.path !== 'dashboard').map((m) => (
            <Route key={m.path} path={m.path} element={<ModulePage module={m} />} />
          ))}
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
