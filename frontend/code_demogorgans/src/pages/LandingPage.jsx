import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  Cable,
  CalendarClock,
  Check,
  ClipboardList,
  Cpu,
  FileSearch,
  Gauge,
  LayoutDashboard,
  Menu,
  ReceiptText,
  Scale,
  ShieldAlert,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

/* ----------------------------- Static content ----------------------------- */

const NAV_LINKS = [
  { href: '#problem', label: 'Problem' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#features', label: 'Features' },
  { href: '#coordination', label: 'Smart charging' },
  { href: '#benefits', label: 'Benefits' },
  { href: '#preview', label: 'Preview' },
];

const PROBLEMS = [
  {
    icon: ShieldAlert,
    title: 'Overloaded connections',
    text: 'Many EVs plugging in at the same evening hour can push a shared connection past its sanctioned load.',
  },
  {
    icon: CalendarClock,
    title: 'Uncertain departures',
    text: 'Residents and employees leave earlier or later than declared, so a fixed plan quickly goes stale.',
  },
  {
    icon: ReceiptText,
    title: 'Costly peak tariffs',
    text: 'Charging first-come, first-served ignores time-of-day tariffs and wastes money.',
  },
  {
    icon: Scale,
    title: 'Disputes over fairness',
    text: 'Without clear priorities and records, who charges first becomes a manual, contested decision.',
  },
];

const STEPS = [
  {
    icon: ClipboardList,
    title: 'Collect requests',
    text: 'Residents or employees submit energy needed, expected departure and priority.',
  },
  {
    icon: Cpu,
    title: 'Optimise the schedule',
    text: 'Priority rules and MILP optimisation allocate charging power while respecting load limits and tariffs.',
  },
  {
    icon: Cable,
    title: 'Charge in coordination',
    text: 'Charging points follow the plan, and the manager watches live sessions and load.',
  },
  {
    icon: Activity,
    title: 'Re-plan as things change',
    text: 'Early departures, late arrivals and load changes trigger an updated schedule and a clear audit entry.',
  },
];

const FEATURES = [
  { icon: LayoutDashboard, title: 'Manager dashboard', text: 'Facility-wide status, active sessions, load and alerts at a glance.' },
  { icon: ClipboardList, title: 'Charging requests & sessions', text: 'Review, approve and follow every request through to a completed session.' },
  { icon: Cable, title: 'EVs, residents & charging points', text: 'Maintain registers of vehicles, users and chargers, with availability and status.' },
  { icon: Zap, title: 'Priority-based scheduler', text: 'Define priority rules so urgent departures are served first, transparently.' },
  { icon: Cpu, title: 'MILP optimisation status', text: 'See when the optimiser last ran, its result and any fallback to priority rules.' },
  { icon: Gauge, title: 'Load monitoring', text: 'Track real-time demand against sanctioned capacity with threshold warnings.' },
  { icon: TrendingUp, title: 'Load forecasting', text: 'Anticipate demand peaks so the schedule can plan ahead of them.' },
  { icon: ReceiptText, title: 'Tariff management', text: 'Model time-of-day tariffs and steer charging towards cheaper periods.' },
  { icon: BarChart3, title: 'Energy analytics', text: 'Understand energy delivered, cost and utilisation over time.' },
  { icon: Bell, title: 'Notifications', text: 'Be alerted to overloads, failed sessions and schedule changes.' },
  { icon: FileSearch, title: 'Audit logs', text: 'A searchable record of who changed what, and when.' },
];

const COORDINATION = [
  'Each request declares energy needed and an expected departure window.',
  'Because departures are uncertain, the plan favours charging early enough to leave a safety margin, rather than relying on the latest possible finish.',
  'Priority rules decide who is served first when capacity is tight.',
  'Optimisation spreads charging across the day to stay under the load limit and prefer cheaper tariff periods.',
  'When a departure changes, the schedule is recalculated and the change is logged.',
];

const BENEFITS = [
  {
    icon: Building2,
    title: 'Residential apartments',
    points: [
      'Share one building connection fairly across many residents',
      'Avoid tripping limits during the evening arrival rush',
      'Clear records that settle charging-order questions',
    ],
  },
  {
    icon: Cpu,
    title: 'IT park campuses',
    points: [
      'Coordinate large fleets of employee vehicles through the workday',
      'Plan around shift patterns and variable departure times',
      'Control energy cost with tariff-aware scheduling',
    ],
  },
];

/* Illustrative only — not real facility data. */
const PREVIEW_DATA = [
  { hour: '06', load: 38, limit: 120 },
  { hour: '08', load: 52, limit: 120 },
  { hour: '10', load: 74, limit: 120 },
  { hour: '12', load: 88, limit: 120 },
  { hour: '14', load: 80, limit: 120 },
  { hour: '16', load: 96, limit: 120 },
  { hour: '18', load: 108, limit: 120 },
  { hour: '20', load: 92, limit: 120 },
  { hour: '22', load: 60, limit: 120 },
];

const PREVIEW_STATS = [
  { label: 'Active sessions', value: '24', tone: '#059669' },
  { label: 'Pending requests', value: '7', tone: '#F4A340' },
  { label: 'Load / limit', value: '90%', tone: '#10B981' },
  { label: 'Open alerts', value: '2', tone: '#EF4444' },
];

/* ------------------------------- Components ------------------------------- */

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]';

function Logo({ light = false }) {
  return (
    <Link to="/" className={`inline-flex items-center gap-2.5 rounded-lg ${focusRing}`} aria-label="ChargeSync home">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#10B981] to-[#059669] text-white shadow-md">
        <Zap className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true" />
      </span>
      <span className={`text-lg font-bold tracking-tight ${light ? 'text-white' : 'text-[#11261F]'}`}>
        ChargeSync
      </span>
    </Link>
  );
}

function SectionHeading({ eyebrow, title, text, center = true }) {
  return (
    <div className={center ? 'mx-auto max-w-2xl text-center' : 'max-w-xl'}>
      <p className="text-sm font-semibold uppercase tracking-wider text-[#059669]">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#11261F] sm:text-4xl">{title}</h2>
      {text && <p className="mt-4 text-base leading-relaxed text-[#11261F]/70">{text}</p>}
    </div>
  );
}

function IconBadge({ icon: Icon }) {
  return (
    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#10B981]/12 text-[#059669]">
      <Icon className="h-5 w-5" aria-hidden="true" />
    </span>
  );
}

function PrimaryLink({ to, children }) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#059669] to-[#10B981] px-6 py-3 text-[15px] font-semibold text-white shadow-lg transition hover:brightness-105 ${focusRing}`}
    >
      {children}
    </Link>
  );
}

function SecondaryAnchor({ href, children }) {
  return (
    <a
      href={href}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#11261F]/15 bg-white px-6 py-3 text-[15px] font-semibold text-[#11261F] transition hover:border-[#059669] hover:text-[#059669] ${focusRing}`}
    >
      {children}
    </a>
  );
}

function SiteNav() {
  const [open, setOpen] = useState(false);
  const { isAuthenticated } = useAuth();
  const ctaTo = isAuthenticated ? '/dashboard' : '/login';
  const ctaLabel = isAuthenticated ? 'Open dashboard' : 'Manager sign in';

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-[#11261F]/8 bg-[#F8FAFC]/90 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8" aria-label="Primary">
        <Logo />
        <ul className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                className={`rounded-lg px-3 py-2 text-sm font-medium text-[#11261F]/75 hover:bg-white hover:text-[#059669] ${focusRing}`}
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <Link
            to={ctaTo}
            className={`hidden rounded-xl bg-[#11261F] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#059669] sm:inline-flex ${focusRing}`}
          >
            {ctaLabel}
          </Link>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="landing-mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            className={`flex h-10 w-10 items-center justify-center rounded-lg text-[#11261F] hover:bg-white lg:hidden ${focusRing}`}
          >
            {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </nav>
      {open && (
        <div id="landing-mobile-menu" className="border-t border-[#11261F]/8 bg-white lg:hidden">
          <ul className="mx-auto max-w-7xl space-y-1 px-4 py-3 sm:px-6">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className={`block rounded-lg px-3 py-2.5 text-[15px] font-medium text-[#11261F] hover:bg-[#F8FAFC] ${focusRing}`}
                >
                  {l.label}
                </a>
              </li>
            ))}
            <li className="pt-2">
              <Link
                to={ctaTo}
                className={`flex justify-center rounded-xl bg-[#11261F] px-4 py-3 text-sm font-semibold text-white ${focusRing}`}
              >
                {ctaLabel}
              </Link>
            </li>
          </ul>
        </div>
      )}
    </header>
  );
}

function DashboardPreview() {
  return (
    <figure
      className="overflow-hidden rounded-2xl border border-[#11261F]/10 bg-white shadow-[0_24px_60px_-20px_rgba(23,45,73,0.3)]"
      aria-label="Illustrative preview of the ChargeSync manager dashboard"
    >
      <div className="flex items-center gap-2 border-b border-[#11261F]/8 bg-[#F8FAFC] px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" aria-hidden="true" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#F4A340]" aria-hidden="true" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" aria-hidden="true" />
        <span className="ml-3 text-xs font-medium text-[#11261F]/60">Manager dashboard</span>
      </div>
      <div className="p-4 sm:p-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {PREVIEW_STATS.map((s) => (
            <div key={s.label} className="rounded-xl border border-[#11261F]/8 p-3.5">
              <p className="text-xs text-[#11261F]/60">{s.label}</p>
              <p className="mt-1 text-2xl font-bold" style={{ color: s.tone }}>
                {s.value}
              </p>
            </div>
          ))}
        </div>
        <div className="mt-5 rounded-xl border border-[#11261F]/8 p-4">
          <p className="text-sm font-semibold text-[#11261F]">Site load vs sanctioned limit (kW)</p>
          <div className="mt-3 h-56 sm:h-64" role="img" aria-label="Area chart: load rises through the day and peaks at 108 kW in the evening, below a 120 kW limit">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={PREVIEW_DATA} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="previewFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#11261F" strokeOpacity={0.08} vertical={false} />
                <XAxis dataKey="hour" tickLine={false} axisLine={false} tick={{ fill: '#11261F', fontSize: 12, opacity: 0.6 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: '#11261F', fontSize: 12, opacity: 0.6 }} domain={[0, 140]} />
                <Tooltip
                  formatter={(v, n) => [`${v} kW`, n === 'load' ? 'Load' : 'Limit']}
                  labelFormatter={(l) => `${l}:00`}
                  contentStyle={{ borderRadius: 12, border: '1px solid rgba(23,45,73,0.1)' }}
                />
                <Area type="monotone" dataKey="load" stroke="#059669" strokeWidth={2.5} fill="url(#previewFill)" />
                <Line type="monotone" dataKey="limit" stroke="#EF4444" strokeDasharray="6 4" strokeWidth={2} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <figcaption className="border-t border-[#11261F]/8 bg-[#F8FAFC] px-4 py-2.5 text-xs text-[#11261F]/55">
        Illustrative sample data for preview purposes only.
      </figcaption>
    </figure>
  );
}

/* --------------------------------- Page ---------------------------------- */

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const ctaTo = isAuthenticated ? '/dashboard' : '/login';

  useEffect(() => {
    document.title = 'ChargeSync — Smart EV charging for apartments and campuses';
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#11261F]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-lg"
      >
        Skip to content
      </a>
      <SiteNav />

      <main id="main">
        {/* Hero */}
        <section className="relative overflow-hidden" aria-labelledby="hero-title">
          <div
            className="pointer-events-none absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-[#10B981]/20 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-2 lg:gap-8 lg:px-8 lg:pb-24 lg:pt-20">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/40 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#059669]">
                <Zap className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
                Built for shared EV charging
              </p>
              <h1 id="hero-title" className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-[3.4rem]">
                Charge every EV in time —{' '}
                <span className="bg-gradient-to-r from-[#059669] to-[#10B981] bg-clip-text text-transparent">
                  without overloading the grid connection.
                </span>
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#11261F]/70">
                ChargeSync gives facility managers one place to schedule charging by priority, plan
                around uncertain departure times, respect load limits and keep energy costs down.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <PrimaryLink to={ctaTo}>
                  {isAuthenticated ? 'Open dashboard' : 'Manager sign in'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </PrimaryLink>
                <SecondaryAnchor href="#how-it-works">See how it works</SecondaryAnchor>
              </div>
            </div>
            <div className="lg:pl-6">
              <DashboardPreview />
            </div>
          </div>
        </section>

        {/* Problem */}
        <section id="problem" className="scroll-mt-20 bg-white py-16 sm:py-24" aria-labelledby="problem-title">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading
              eyebrow="The problem"
              title={<span id="problem-title">Shared charging breaks down without coordination</span>}
              text="As EV adoption grows, uncoordinated charging strains the electrical connection, the budget and resident relations."
            />
            <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {PROBLEMS.map((p) => (
                <li key={p.title} className="rounded-2xl border border-[#11261F]/8 bg-[#F8FAFC] p-6">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EF4444]/10 text-[#EF4444]">
                    <p.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold">{p.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#11261F]/70">{p.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="scroll-mt-20 py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading eyebrow="How it works" title="From request to completed charge in four steps" />
            <ol className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative rounded-2xl border border-[#11261F]/8 bg-white p-6 shadow-sm">
                  <span className="absolute right-5 top-4 text-4xl font-extrabold text-[#10B981]/25" aria-hidden="true">
                    {i + 1}
                  </span>
                  <IconBadge icon={s.icon} />
                  <h3 className="mt-4 text-lg font-semibold">
                    <span className="sr-only">Step {i + 1}: </span>
                    {s.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#11261F]/70">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 bg-white py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading
              eyebrow="Platform"
              title="Everything a facility manager needs to run charging"
              text="Registers, scheduling, monitoring, cost control and accountability in one workspace."
            />
            <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <li
                  key={f.title}
                  className="rounded-2xl border border-[#11261F]/8 bg-[#F8FAFC] p-6 transition hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <IconBadge icon={f.icon} />
                  <h3 className="mt-4 text-base font-semibold">{f.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#11261F]/70">{f.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Smart charging */}
        <section id="coordination" className="scroll-mt-20 py-16 sm:py-24">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
            <div>
              <SectionHeading
                center={false}
                eyebrow="Smart charging"
                title="Scheduling that expects departures to change"
                text="Departure times are estimates, not promises. ChargeSync plans with that uncertainty in mind, so a late-night change doesn't leave a vehicle half-charged."
              />
              <ul className="mt-8 space-y-3">
                {COORDINATION.map((c) => (
                  <li key={c} className="flex items-start gap-3 text-[15px] leading-relaxed">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#10B981]/15 text-[#10B981]">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    {c}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-[#11261F] to-[#059669] p-8 text-white shadow-xl">
              <h3 className="text-xl font-bold">Two layers, one schedule</h3>
              <dl className="mt-6 space-y-5">
                <div>
                  <dt className="flex items-center gap-2 font-semibold">
                    <Zap className="h-4 w-4 text-[#10B981]" fill="currentColor" aria-hidden="true" />
                    Priority-based scheduler
                  </dt>
                  <dd className="mt-1 text-sm leading-relaxed text-white/75">
                    Fast, explainable rules that always produce a usable plan.
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-2 font-semibold">
                    <Cpu className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                    MILP optimisation
                  </dt>
                  <dd className="mt-1 text-sm leading-relaxed text-white/75">
                    Mathematical optimisation that refines the plan for load limits and tariffs, with its status visible to the manager.
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        {/* Benefits */}
        <section id="benefits" className="scroll-mt-20 bg-white py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading eyebrow="Who it's for" title="Designed for apartments and IT park campuses" />
            <div className="mt-12 grid gap-6 md:grid-cols-2">
              {BENEFITS.map((b) => (
                <article key={b.title} className="rounded-2xl border border-[#11261F]/8 bg-[#F8FAFC] p-7">
                  <IconBadge icon={b.icon} />
                  <h3 className="mt-4 text-xl font-bold">{b.title}</h3>
                  <ul className="mt-4 space-y-2.5">
                    {b.points.map((p) => (
                      <li key={p} className="flex items-start gap-2.5 text-[15px] text-[#11261F]/80">
                        <Check className="mt-1 h-4 w-4 shrink-0 text-[#10B981]" aria-hidden="true" />
                        {p}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Preview + CTA */}
        <section id="preview" className="scroll-mt-20 py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading
              eyebrow="Dashboard preview"
              title="See load, sessions and alerts in one view"
              text="The manager dashboard keeps the facility within its limits and keeps you informed."
            />
            <div className="mx-auto mt-12 max-w-4xl">
              <DashboardPreview />
            </div>
            <div className="mt-12 flex justify-center">
              <PrimaryLink to={ctaTo}>
                {isAuthenticated ? 'Open dashboard' : 'Manager sign in'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </PrimaryLink>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#11261F] text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-12 sm:px-6 md:flex-row md:items-start md:justify-between lg:px-8">
          <div className="max-w-xs">
            <Logo light />
            <p className="mt-3 text-sm leading-relaxed text-white/65">
              Priority-based, load-aware EV charging coordination for shared facilities.
            </p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-2 text-sm">
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href} className={`rounded text-white/75 hover:text-[#10B981] ${focusRing}`}>
                {l.label}
              </a>
            ))}
            <Link to={ctaTo} className={`rounded text-white/75 hover:text-[#10B981] ${focusRing}`}>
              {isAuthenticated ? 'Dashboard' : 'Sign in'}
            </Link>
          </nav>
        </div>
        <div className="border-t border-white/10 py-5 text-center text-xs text-white/50">
          &copy; {new Date().getFullYear()} ChargeSync. All rights reserved.
        </div>
      </footer>
    </div>
  );
}