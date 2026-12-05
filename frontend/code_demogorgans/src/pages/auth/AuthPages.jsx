import { useEffect, useId, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BatteryCharging,
  Car,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Gauge,
  IdCard,
  Info,
  KeyRound,
  Leaf,
  ListOrdered,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
  Zap,
} from 'lucide-react';

import Brand from '../../components/common/Brand.jsx';
import { useAuth, ROLE_HOME } from '../../context/AuthContext.jsx';
import { CopyButton, ErrorNotice } from '../../components/cs/ui.jsx';
import { DEMO_MANAGER, DEMO_MEMBER_PASSWORD } from '../../services/chargeSyncService.js';
import { api, USE_MOCK } from '../../services/api.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* ------------------------------- shared shell ------------------------------ */

function AuthShell({ title, subtitle, icon: Icon, children, aside }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden overflow-hidden bg-brand-forest p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-cyan/20" aria-hidden="true" />
        <div className="absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-brand-cyan/10" aria-hidden="true" />
        <Link to="/" className="relative inline-flex items-center gap-2 text-lg font-bold text-white no-underline">
          <span className="brand-mark"><Zap size={18} strokeWidth={2.5} aria-hidden="true" /></span> ChargeSync
        </Link>
        <div className="relative max-w-md">
          <p className="text-3xl font-bold leading-tight">Smart EV Charging. Intelligent Energy Distribution.</p>
          {aside}
        </div>
        <p className="relative text-xs text-white/70">{USE_MOCK ? 'Demo mode — data is simulated and stored in this browser.' : 'Secure ChargeSync sign-in.'}</p>
      </aside>

      <main id="main" className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md animate-fade-in">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Brand />
          </div>
          <Link to="/" className="mb-4 inline-flex items-center gap-1 text-sm font-medium no-underline">
            <ArrowLeft size={16} aria-hidden="true" /> All sign-in options
          </Link>
          <div className="card card-pad sm:p-7">
            <div className="flex items-start gap-3">
              <span className="icon-chip" aria-hidden="true"><Icon size={20} /></span>
              <div>
                <h1 className="!text-2xl font-bold">{title}</h1>
                {subtitle && <p className="mt-1 text-sm text-ink-soft">{subtitle}</p>}
              </div>
            </div>
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </main>
    </div>
  );
}

const ASIDE_POINTS = {
  manager: [
    { icon: Gauge, text: 'Live site power, EV load and remaining capacity' },
    { icon: ListOrdered, text: 'Transparent priority scheduling with reasons' },
    { icon: ShieldCheck, text: 'Validation alerts and data-consistency scores' },
  ],
  member: [
    { icon: BatteryCharging, text: 'Book a charging slot that fits your departure' },
    { icon: Car, text: 'Keep your vehicle details in one place' },
    { icon: Leaf, text: 'See your energy use and charging history' },
  ],
};

function AsideList({ kind }) {
  return (
    <ul className="mt-6 space-y-3">
      {ASIDE_POINTS[kind].map(({ icon: I, text }) => (
        <li key={text} className="flex items-center gap-3 text-sm text-white/90">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10"><I size={16} aria-hidden="true" /></span>
          {text}
        </li>
      ))}
    </ul>
  );
}

function InputWithIcon({ id, icon: Icon, error, trailing, ...props }) {
  return (
    <div className="relative">
      <Icon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
      <input id={id} className={`input pl-9 ${trailing ? 'pr-11' : ''}`} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? `${id}-error` : undefined} {...props} />
      {trailing}
    </div>
  );
}

function FieldRow({ id, label, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">{label}</label>
      {children}
      {hint && !error && <p className="field-hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1 text-xs font-semibold text-critical-ink" role="alert">{error}</p>}
    </div>
  );
}

function PasswordInput({ id, value, onChange, error, autoComplete = 'current-password' }) {
  const [show, setShow] = useState(false);
  return (
    <InputWithIcon
      id={id}
      icon={Lock}
      type={show ? 'text' : 'password'}
      value={value}
      onChange={onChange}
      autoComplete={autoComplete}
      error={error}
      trailing={
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-ink-muted hover:bg-brand-blue-tint" aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </button>
      }
    />
  );
}

function DemoHint({ children, onFill }) {
  if (!USE_MOCK) return null;
  return (
    <div className="mt-5 rounded-lg border border-dashed border-brand-cyan/60 bg-brand-blue-tint/60 p-3 text-xs text-ink-soft">
      <p className="flex items-center gap-1.5 font-semibold text-brand-blue-ink"><Info size={14} aria-hidden="true" /> Demo account</p>
      <div className="mt-1">{children}</div>
      {onFill && (
        <button type="button" className="btn btn-ghost btn-sm mt-2 !px-2" onClick={onFill}>
          Fill demo credentials
        </button>
      )}
    </div>
  );
}

/** Redirect a signed-in user away from sign-in pages. */
function useSignedInRedirect(skip = false) {
  const { user, isInitializing } = useAuth();
  if (!skip && !isInitializing && user) return <Navigate to={ROLE_HOME[user.role]} replace />;
  return null;
}

/* --------------------------------- welcome --------------------------------- */

export function WelcomePage() {
  const { user } = useAuth();
  const location = useLocation();
  useEffect(() => {
    document.title = 'Welcome | ChargeSync';
  }, []);

  return (
    <div className="min-h-screen">
      <a href="#main" className="skip-link">Skip to main content</a>
      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
        <div className="container-app flex h-topbar items-center justify-between">
          <Brand />
          {user && (
            <Link to={ROLE_HOME[user.role]} className="btn btn-secondary btn-sm">
              Continue as {user.name.split(' ')[0]} <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
      </header>

      <main id="main">
        <section className="relative overflow-hidden border-b border-line bg-surface">
          <div className="pointer-events-none absolute -right-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-brand-cyan-tint/70" aria-hidden="true" />
          <div className="container-app relative py-12 md:py-16">
            <div className="mx-auto max-w-3xl text-center animate-fade-in">
              <p className="badge badge-success mx-auto mb-4"><Leaf size={12} aria-hidden="true" /> Eco-Tech EV energy management</p>
              <h1 className="text-balance text-4xl font-bold tracking-tight md:text-5xl">Welcome to ChargeSync</h1>
              <p className="mt-3 text-lg font-medium text-brand-blue-ink md:text-xl">Smart EV Charging. Intelligent Energy Distribution.</p>
              <p className="mx-auto mt-3 max-w-xl text-sm text-ink-soft">
                One sign-in for everyone. Managers coordinate site power and bookings; EV members book slots and track their charging.
              </p>
            </div>

            {location.state?.loggedOut && <p className="mx-auto mt-4 max-w-md text-center text-sm text-ink-soft">You have been signed out.</p>}

            <div className="mx-auto mt-10 grid max-w-4xl gap-5 md:grid-cols-2">
              <article className="card card-hover relative flex flex-col overflow-hidden p-6">
                <span className="absolute inset-x-0 top-0 h-1.5 bg-brand-forest" aria-hidden="true" />
                <span className="icon-chip icon-chip-forest h-12 w-12" aria-hidden="true"><ShieldCheck size={24} /></span>
                <h2 className="mt-4 text-xl font-bold">Manager Login</h2>
                <p className="mt-1 flex-1 text-sm text-ink-soft">Monitor power, ports and priority scheduling. Approve bookings and review member data.</p>
                <ul className="mt-4 space-y-1.5 text-sm text-ink-soft">
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-brand-blue" aria-hidden="true" /> Registered email and password</li>
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-brand-blue" aria-hidden="true" /> Authorised manager accounts only</li>
                </ul>
                <Link to="/login/manager" className="btn btn-primary btn-lg mt-6 w-full">Manager Login <ArrowRight size={18} aria-hidden="true" /></Link>
              </article>

              <article className="card card-hover relative flex flex-col overflow-hidden p-6">
                <span className="absolute inset-x-0 top-0 h-1.5 bg-brand-cyan" aria-hidden="true" />
                <span className="icon-chip h-12 w-12" aria-hidden="true"><Car size={24} /></span>
                <h2 className="mt-4 text-xl font-bold">EV User Login / Registration</h2>
                <p className="mt-1 flex-1 text-sm text-ink-soft">Book charging slots, manage your vehicle and see how much energy you have used.</p>
                <ul className="mt-4 space-y-1.5 text-sm text-ink-soft">
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-brand-blue" aria-hidden="true" /> Existing members sign in with their Member ID</li>
                  <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-brand-blue" aria-hidden="true" /> New users get a Member ID instantly</li>
                </ul>
                <div className="mt-6 grid gap-2 sm:grid-cols-2">
                  <Link to="/login/member" className="btn btn-primary btn-lg w-full">Member Login</Link>
                  <Link to="/register" className="btn btn-secondary btn-lg w-full"><UserPlus size={18} aria-hidden="true" /> Create Account</Link>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="container-app py-10" aria-labelledby="how-title">
          <h2 id="how-title" className="text-center text-xl font-bold">How ChargeSync keeps every EV within your site's limit</h2>
          <ul className="auto-grid mt-6 list-none p-0">
            {[
              { icon: Gauge, title: 'Capacity-aware', text: 'EV headroom = max(0, site limit − building load − reserve). Allocations never exceed it.' },
              { icon: ListOrdered, title: 'Priority scheduling', text: 'Urgency = time needed ÷ time available. Waiting time breaks ties. Every rank is explained.' },
              { icon: BadgeCheck, title: 'Trustworthy data', text: 'Validation checks and an explainable reliability score flag unusual readings for review.' },
            ].map(({ icon: I, title, text }) => (
              <li key={title} className="card card-pad card-hover">
                <span className="icon-chip" aria-hidden="true"><I size={18} /></span>
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-ink-soft">{text}</p>
              </li>
            ))}
          </ul>
          <p className="mt-6 flex items-start justify-center gap-2 text-center text-xs text-ink-muted">
            <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            ChargeSync is a software coordination interface. This build is not connected to charging hardware{USE_MOCK ? ' and uses simulated demo data' : ''}.
          </p>
        </section>
      </main>
    </div>
  );
}

/* ------------------------------- manager login ------------------------------ */

export function ManagerLoginPage() {
  const { loginManager } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirect = useSignedInRedirect();
  const [values, setValues] = useState({ email: USE_MOCK ? '' : 'operator@chargesync.local', password: USE_MOCK ? '' : 'WorkspaceAccess', remember: false });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'Manager login | ChargeSync';
  }, []);
  if (redirect) return redirect;

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!EMAIL_RE.test(values.email.trim())) errs.email = 'Enter your registered email address.';
    if (USE_MOCK && !values.password) errs.password = 'Enter your password.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setError(null);
    try {
      await loginManager(values);
      const from = location.state?.from;
      navigate(from && from.startsWith('/manager') ? from : '/manager/overview', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Manager Login" subtitle={USE_MOCK ? 'Sign in with your registered manager email.' : 'Connect to the ChargeSync site operator console.'} icon={ShieldCheck} aside={<AsideList kind="manager" />}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <ErrorNotice error={error} />
        <FieldRow id="m-email" label="Operator email" error={errors.email}>
          <InputWithIcon id="m-email" icon={Mail} type="email" autoComplete="email" value={values.email} error={errors.email} onChange={(e) => setValues({ ...values, email: e.target.value })} />
        </FieldRow>
        {USE_MOCK && (
          <FieldRow id="m-password" label="Password" error={errors.password}>
            <PasswordInput id="m-password" value={values.password} error={errors.password} onChange={(e) => setValues({ ...values, password: e.target.value })} />
          </FieldRow>
        )}
        <div className="flex items-center justify-between gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={values.remember} onChange={(e) => setValues({ ...values, remember: e.target.checked })} className="h-4 w-4 accent-[#047857]" /> Remember me
          </label>
          {USE_MOCK && <Link to="/forgot-password?role=manager">Forgot password?</Link>}
        </div>
        <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
          {busy ? 'Connecting…' : USE_MOCK ? 'Login' : 'Enter Manager Console'}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-ink-soft">EV member? <Link to="/login/member">Use member login</Link></p>
      <DemoHint onFill={() => setValues({ ...values, email: DEMO_MANAGER.email, password: DEMO_MANAGER.password })}>
        Email <code>{DEMO_MANAGER.email}</code> · Password <code>{DEMO_MANAGER.password}</code>
      </DemoHint>
    </AuthShell>
  );
}

/* -------------------------------- member login ------------------------------ */

export function MemberLoginPage() {
  const { loginMember } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirect = useSignedInRedirect();
  const [values, setValues] = useState({ memberId: '', email: '', password: '', remember: false });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'Member login | ChargeSync';
  }, []);
  if (redirect) return redirect;

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    const cleanId = values.memberId.trim();
    if (USE_MOCK) {
      if (!/^CS-\d{4}-\d{5}$/.test(cleanId.toUpperCase())) errs.memberId = 'Enter your Member ID, e.g. CS-2026-00125.';
      if (!EMAIL_RE.test(values.email.trim())) errs.email = 'Enter your registered email address.';
      if (!values.password) errs.password = 'Enter your password.';
    } else if (cleanId.length < 2) {
      errs.memberId = 'Enter your registered User ID (at least 2 characters, e.g. DRV-01).';
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setError(null);
    try {
      await loginMember({ ...values, memberId: USE_MOCK ? cleanId.toUpperCase() : cleanId });
      const from = location.state?.from;
      navigate(from && from.startsWith('/member') ? from : '/member/dashboard', { replace: true });
    } catch (err) {
      if (err?.details?.memberId) setErrors({ memberId: err.details.memberId });
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Existing Member Login" subtitle={USE_MOCK ? 'Use the Member ID you received when you registered.' : 'Sign in with your ChargeSync User ID from the backend.'} icon={IdCard} aside={<AsideList kind="member" />}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <ErrorNotice error={error} />
        <FieldRow id="u-member" label={USE_MOCK ? 'Member ID' : 'User ID (user_code)'} error={errors.memberId} hint={USE_MOCK ? 'Format CS-YYYY-NNNNN' : 'e.g. DRV-01 or your registered user code'}>
          <InputWithIcon id="u-member" icon={IdCard} autoComplete="username" placeholder={USE_MOCK ? 'CS-2026-00125' : 'DRV-01'} value={values.memberId} error={errors.memberId} onChange={(e) => setValues({ ...values, memberId: USE_MOCK ? e.target.value.toUpperCase() : e.target.value })} className="input pl-9 font-mono" />
        </FieldRow>
        {USE_MOCK && (
          <>
            <FieldRow id="u-email" label="Registered email" error={errors.email}>
              <InputWithIcon id="u-email" icon={Mail} type="email" autoComplete="email" value={values.email} error={errors.email} onChange={(e) => setValues({ ...values, email: e.target.value })} />
            </FieldRow>
            <FieldRow id="u-password" label="Password" error={errors.password}>
              <PasswordInput id="u-password" value={values.password} error={errors.password} onChange={(e) => setValues({ ...values, password: e.target.value })} />
            </FieldRow>
          </>
        )}
        <div className="flex items-center justify-between gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={values.remember} onChange={(e) => setValues({ ...values, remember: e.target.checked })} className="h-4 w-4 accent-[#047857]" /> Remember me
          </label>
          {USE_MOCK && <Link to="/forgot-password?role=member">Forgot password?</Link>}
        </div>
        <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Login'}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-ink-soft">New to ChargeSync? <Link to="/register">Create an account</Link></p>
      <DemoHint onFill={() => setValues({ ...values, memberId: 'CS-2026-00101', email: 'asha.verma@example.com', password: DEMO_MEMBER_PASSWORD })}>
        Member ID <code>CS-2026-00101</code> · <code>asha.verma@example.com</code> · <code>{DEMO_MEMBER_PASSWORD}</code>
      </DemoHint>
    </AuthShell>
  );
}

/* --------------------------------- register --------------------------------- */

const PASSWORD_RULES = [
  { key: 'len', label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { key: 'letter', label: 'Contains a letter', test: (p) => /[A-Za-z]/.test(p) },
  { key: 'number', label: 'Contains a number', test: (p) => /\d/.test(p) },
];

export function RegisterPage() {
  const { register, user } = useAuth();
  const navigate = useNavigate();
  const [created, setCreated] = useState(null);
  const registering = useRef(false); // keep the Member ID screen even though sign-in happens first
  const redirect = useSignedInRedirect(registering.current || Boolean(created));
  const [values, setValues] = useState({ userCode: '', name: '', vehicleModel: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const rulesId = useId();

  useEffect(() => {
    document.title = 'Create account | ChargeSync';
  }, []);
  if (redirect) return redirect;

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (values.name.trim().length < 2) errs.name = 'Enter your full name.';
    if (USE_MOCK) {
      if (!EMAIL_RE.test(values.email.trim())) errs.email = 'Enter a valid email address (e.g. name@gmail.com).';
      if (!PASSWORD_RULES.every((r) => r.test(values.password))) errs.password = 'Password does not meet the requirements.';
      if (values.confirmPassword !== values.password) errs.confirmPassword = 'Passwords do not match.';
    } else if (values.userCode.trim() && values.userCode.trim().length < 2) {
      errs.userCode = 'User ID must be at least 2 characters.';
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setError(null);
    registering.current = true;
    try {
      const account = await register(values);
      setCreated(account);
    } catch (err) {
      registering.current = false;
      if (err?.details && typeof err.details === 'object' && !err.details.detail) setErrors(err.details);
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <AuthShell title="Account created" subtitle={`Welcome, ${created.name.split(' ')[0]}! Your ChargeSync membership is ready.`} icon={BadgeCheck} aside={<AsideList kind="member" />}>
        <div className="rounded-xl border-2 border-brand-cyan bg-brand-cyan-tint/50 p-5 text-center">
          <p className="eyebrow">{USE_MOCK ? 'Your Member ID' : 'Your Registered User ID'}</p>
          <p className="mt-2 select-all font-mono text-3xl font-bold tracking-wide text-brand-forest" data-testid="new-member-id">{created.memberId}</p>
          <CopyButton text={created.memberId} label="Copy ID" className="mt-3" />
          {!USE_MOCK && created.trustScore != null && (
            <p className="mt-2 text-xs text-ink-soft">Initial Trust Score: <strong>{Number(created.trustScore).toFixed(2)}</strong></p>
          )}
        </div>
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-warning-tint p-3 text-sm text-warning-ink" role="note">
          <KeyRound size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          Keep this ID safe — you will need it for future logins and charging sessions.
        </p>
        {USE_MOCK && !created.verified && (
          <p className="mt-3 text-xs text-ink-muted">
            This is an <strong>unverified demo account</strong>: no verification email was sent because email verification is not available in demo mode.
          </p>
        )}
        <button type="button" className="btn btn-primary btn-lg mt-5 w-full" onClick={() => navigate('/member/dashboard', { replace: true })} disabled={!user}>
          Go to my EV dashboard <ArrowRight size={18} aria-hidden="true" />
        </button>
        <button type="button" className="btn btn-ghost mt-2 w-full" onClick={() => navigate('/member/book', { replace: true })} disabled={!user}>
          <Car size={16} aria-hidden="true" /> Request charging now
        </button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Create your EV account" subtitle={USE_MOCK ? 'Register once and receive a permanent Member ID.' : 'Register a new EV driver profile in the ChargeSync backend (starts at 0.50 trust).'} icon={UserPlus} aside={<AsideList kind="member" />}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <ErrorNotice error={error} />
        {!USE_MOCK && (
          <FieldRow id="r-code" label="User ID (optional)" error={errors.userCode} hint="e.g. DRV-101 (leave blank to auto-generate)">
            <InputWithIcon id="r-code" icon={IdCard} placeholder="DRV-101" value={values.userCode} error={errors.userCode} onChange={(e) => setValues({ ...values, userCode: e.target.value.toUpperCase() })} className="input pl-9 font-mono uppercase" />
          </FieldRow>
        )}
        <FieldRow id="r-name" label="Full name" error={errors.name}>
          <InputWithIcon id="r-name" icon={User} autoComplete="name" value={values.name} error={errors.name} onChange={(e) => setValues({ ...values, name: e.target.value })} />
        </FieldRow>
        {!USE_MOCK && (
          <FieldRow id="r-veh" label="Vehicle model (optional)" error={errors.vehicleModel}>
            <InputWithIcon id="r-veh" icon={Car} placeholder="e.g. Tata Nexon EV" value={values.vehicleModel} error={errors.vehicleModel} onChange={(e) => setValues({ ...values, vehicleModel: e.target.value })} />
          </FieldRow>
        )}
        {USE_MOCK && (
          <>
            <FieldRow id="r-email" label="Gmail / Email address" error={errors.email}>
              <InputWithIcon id="r-email" icon={Mail} type="email" autoComplete="email" placeholder="you@gmail.com" value={values.email} error={errors.email} onChange={(e) => setValues({ ...values, email: e.target.value })} />
            </FieldRow>
            <FieldRow id="r-password" label="Password" error={errors.password}>
              <PasswordInput id="r-password" autoComplete="new-password" value={values.password} error={errors.password} onChange={(e) => setValues({ ...values, password: e.target.value })} />
              <ul id={rulesId} className="mt-2 grid gap-1 text-xs sm:grid-cols-3">
                {PASSWORD_RULES.map((r) => {
                  const ok = r.test(values.password);
                  return (
                    <li key={r.key} className={`flex items-center gap-1 ${ok ? 'text-success-ink' : 'text-ink-muted'}`}>
                      {ok ? <CheckCircle2 size={12} aria-hidden="true" /> : <Circle size={12} aria-hidden="true" />} {r.label}
                    </li>
                  );
                })}
              </ul>
            </FieldRow>
            <FieldRow id="r-confirm" label="Confirm password" error={errors.confirmPassword}>
              <PasswordInput id="r-confirm" autoComplete="new-password" value={values.confirmPassword} error={errors.confirmPassword} onChange={(e) => setValues({ ...values, confirmPassword: e.target.value })} />
            </FieldRow>
          </>
        )}
        <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
          {busy ? 'Creating account…' : 'Create Account'}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-ink-soft">Already registered? <Link to="/login/member">Member login</Link></p>
    </AuthShell>
  );
}

/* ------------------------------ forgot password ----------------------------- */

export function ForgotPasswordPage() {
  const [params] = useSearchParams();
  const role = params.get('role') === 'manager' ? 'manager' : 'member';
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setError('Enter the email address registered to your account.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      if (USE_MOCK) {
        setResult('demo');
      } else {
        await api.post('/auth/forgot-password', { email, role });
        setResult('sent');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Reset your password" subtitle={role === 'manager' ? 'Manager account' : 'EV member account'} icon={KeyRound} aside={<AsideList kind={role === 'manager' ? 'manager' : 'member'} />}>
      {result === 'demo' ? (
        <div className="space-y-3 text-sm">
          <p className="rounded-lg bg-warning-tint p-3 text-warning-ink" role="status">
            <strong>No email was sent.</strong> Password reset emails need the ChargeSync backend email service, which is not connected in this demo build.
          </p>
          <p className="text-ink-soft">{role === 'manager' ? 'Ask your system administrator to reset your manager access.' : 'Ask your site manager for help, or create a new demo account.'}</p>
          <Link to={role === 'manager' ? '/login/manager' : '/login/member'} className="btn btn-primary w-full">Back to login</Link>
        </div>
      ) : result === 'sent' ? (
        <p className="rounded-lg bg-success-tint p-3 text-sm text-success-ink" role="status">If an account exists for {email}, a reset link has been sent.</p>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <FieldRow id="f-email" label="Registered email" error={error}>
            <InputWithIcon id="f-email" icon={Mail} type="email" value={email} error={error} onChange={(e) => setEmail(e.target.value)} />
          </FieldRow>
          <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>Send reset link</button>
        </form>
      )}
    </AuthShell>
  );
}
