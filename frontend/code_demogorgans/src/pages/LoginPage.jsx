import { useEffect, useId, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

/** Where managers land after signing in. Change if your route differs. */
const DEFAULT_REDIRECT = '/dashboard';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validate({ email, password }) {
  const errors = {};
  if (!email.trim()) errors.email = 'Enter your work email address.';
  else if (!EMAIL_PATTERN.test(email.trim()))
    errors.email = 'Enter a valid email address, e.g. name@company.com.';

  if (!password) errors.password = 'Enter your password.';
  else if (password.length < 8)
    errors.password = 'Password must be at least 8 characters.';
  return errors;
}

function Field({ id, label, icon: Icon, error, children, trailing }) {
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-[#11261F]">
        {label}
      </label>
      <div className="relative">
        <Icon
          className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#11261F]/45"
          aria-hidden="true"
        />
        {children({ errorId })}
        {trailing}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 flex items-start gap-1.5 text-sm text-[#EF4444]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

const inputClasses = (hasError) =>
  [
    'w-full rounded-xl border bg-white py-3 pl-11 pr-4 text-[15px] text-[#11261F]',
    'placeholder:text-[#11261F]/40 transition-colors',
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-1',
    'disabled:cursor-not-allowed disabled:bg-[#F8FAFC]',
    hasError
      ? 'border-[#EF4444] focus-visible:ring-[#EF4444]'
      : 'border-[#11261F]/15 hover:border-[#11261F]/30 focus:border-[#059669]',
  ].join(' ');

export default function LoginPage() {
  const { login, isAuthenticated, isInitializing, isSubmitting, error, clearError, isDemoMode } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || DEFAULT_REDIRECT;

  const emailId = useId();
  const passwordId = useId();
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  const [values, setValues] = useState({ email: '', password: '' });
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    document.title = 'Sign in · ChargeSync';
  }, []);

  const errors = validate(values);
  const visible = (name) => (submitted || touched[name]) && errors[name];

  if (!isInitializing && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (error) clearError();
  };

  const handleBlur = (event) =>
    setTouched((prev) => ({ ...prev, [event.target.name]: true }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    const found = validate(values);
    if (found.email) return emailRef.current?.focus();
    if (found.password) return passwordRef.current?.focus();

    const result = await login({
      email: values.email.trim(),
      password: values.password,
      remember,
    });
    if (result.ok) navigate(redirectTo, { replace: true });
  };

  return (
    <div className="grid min-h-screen bg-[#F8FAFC] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Brand panel — desktop only */}
      <aside
        className="relative hidden overflow-hidden bg-gradient-to-br from-[#11261F] via-[#1b3b66] to-[#059669] p-12 text-white lg:flex lg:flex-col lg:justify-between"
        aria-label="About ChargeSync"
      >
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#10B981]/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-[#059669]/40 blur-3xl"
          aria-hidden="true"
        />
        <Link
          to="/"
          className="relative inline-flex w-fit items-center gap-2.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#10B981]"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#10B981] to-[#059669] shadow-lg">
            <Zap className="h-5 w-5" fill="currentColor" aria-hidden="true" />
          </span>
          <span className="text-xl font-bold tracking-tight">ChargeSync</span>
        </Link>

        <div className="relative max-w-md">
          <h2 className="text-3xl font-bold leading-tight xl:text-4xl">
            Every EV charged on time, within your load limit.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-white/75">
            Plan charging around residents&apos; departures, tariffs and your sanctioned
            capacity — from one control room.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-white/85">
            {[
              'Priority-based scheduling with MILP optimisation',
              'Live load monitoring against sanctioned capacity',
              'Full audit trail of every schedule change',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/50">
          &copy; {new Date().getFullYear()} ChargeSync. Facility manager access.
        </p>
      </aside>

      {/* Form panel */}
      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-[#11261F]/70 hover:text-[#059669] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#10B981]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to home
            </Link>
            <span className="flex items-center gap-2 lg:hidden" aria-hidden="true">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#10B981] to-[#059669] text-white">
                <Zap className="h-4 w-4" fill="currentColor" />
              </span>
              <span className="font-bold text-[#11261F]">ChargeSync</span>
            </span>
          </div>

          <div className="rounded-2xl border border-[#11261F]/8 bg-white p-6 shadow-[0_10px_40px_-12px_rgba(23,45,73,0.18)] sm:p-8">
            <h1 className="text-2xl font-bold text-[#11261F]">Facility manager sign in</h1>
            <p className="mt-1.5 text-sm text-[#11261F]/65">
              Use your work account to open the ChargeSync control room.
            </p>

            {isDemoMode && (
              <div
                className="mt-5 flex gap-2.5 rounded-xl border border-[#F4A340]/40 bg-[#F4A340]/10 p-3 text-[13px] leading-relaxed text-[#11261F]"
                role="note"
              >
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F4A340]" aria-hidden="true" />
                <p>
                  <strong>Demo mode — not secure.</strong> No backend is connected, so any valid
                  email with a password of 8+ characters will sign you in. Set{' '}
                  <code className="rounded bg-white/70 px-1">VITE_API_URL</code> to use real
                  authentication.
                </p>
              </div>
            )}

            {error && (
              <div
                className="mt-5 flex gap-2.5 rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/8 p-3 text-sm text-[#EF4444]"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              <Field id={emailId} label="Work email" icon={Mail} error={visible('email')}>
                {({ errorId }) => (
                  <input
                    ref={emailRef}
                    id={emailId}
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    placeholder="manager@yourcampus.com"
                    value={values.email}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    disabled={isSubmitting}
                    aria-invalid={Boolean(visible('email'))}
                    aria-describedby={visible('email') ? errorId : undefined}
                    className={inputClasses(visible('email'))}
                  />
                )}
              </Field>

              <Field
                id={passwordId}
                label="Password"
                icon={Lock}
                error={visible('password')}
                trailing={
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#11261F]/55 hover:bg-[#F8FAFC] hover:text-[#11261F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#10B981]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                    )}
                  </button>
                }
              >
                {({ errorId }) => (
                  <input
                    ref={passwordRef}
                    id={passwordId}
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={values.password}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    disabled={isSubmitting}
                    aria-invalid={Boolean(visible('password'))}
                    aria-describedby={visible('password') ? errorId : undefined}
                    className={`${inputClasses(visible('password'))} pr-12`}
                  />
                )}
              </Field>

              <div className="flex items-center justify-between gap-4">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#11261F]">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    disabled={isSubmitting}
                    className="h-4 w-4 rounded border-[#11261F]/30 accent-[#059669] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
                  />
                  Remember me
                </label>
                <span className="text-right text-xs text-[#11261F]/55">
                  Forgot your password? Contact your ChargeSync administrator.
                </span>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#059669] to-[#10B981] px-5 py-3 text-[15px] font-semibold text-white shadow-md transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#059669] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    Signing in…
                  </>
                ) : (
                  'Sign in'
                )}
              </button>
            </form>
          </div>

          <p className="mt-6 text-center text-xs text-[#11261F]/55">
            Residents request charging through the resident portal, not this sign-in.
          </p>
        </div>
      </main>
    </div>
  );
}