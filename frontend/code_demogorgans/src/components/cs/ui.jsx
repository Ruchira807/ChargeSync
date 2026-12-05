import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, Copy, Loader2, RefreshCw } from 'lucide-react';
import { StatusBadge, SourceTag } from '../common/Badge.jsx';
import { useAgo } from '../../hooks/useChargeSync.js';

/* ------------------------------ formatters ------------------------------ */

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export const kw = (v, d = 1) => (isNum(v) ? `${v.toFixed(d)} kW` : '—');
export const kwh = (v, d = 1) => (isNum(v) ? `${v.toFixed(d)} kWh` : '—');
export const inr = (v) => (isNum(v) ? `₹${Math.round(v).toLocaleString('en-IN')}` : '—');
export const pct = (v) => (isNum(v) ? `${Math.round(v)}%` : '—');
export const fmtDT = (v) => (v ? new Date(v).toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const fmtDate = (v) => (v ? new Date(v).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtTime = (v) => (v ? new Date(v).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '—');
export function hrs(h) {
  if (!isNum(h)) return '—';
  const m = Math.max(0, Math.round(h * 60));
  const H = Math.floor(m / 60);
  const M = m % 60;
  if (!H) return `${M} min`;
  return M ? `${H} h ${M} min` : `${H} h`;
}
export const slotRange = (a, b) => `${fmtDT(a)} – ${fmtTime(b)}`;

/* -------------------------------- badges -------------------------------- */

export const BOOKING_STATUS = {
  queued: { tone: 'info', label: 'Queued' },
  charging: { tone: 'success', label: 'Charging' },
  paused: { tone: 'warning', label: 'Paused' },
  pending: { tone: 'warning', label: 'Pending approval' },
  approved: { tone: 'info', label: 'Approved' },
  active: { tone: 'success', label: 'Charging' },
  completed: { tone: 'neutral', label: 'Completed' },
  departed: { tone: 'neutral', label: 'Departed' },
  rejected: { tone: 'critical', label: 'Rejected' },
  cancelled: { tone: 'neutral', label: 'Cancelled' },
  expired: { tone: 'neutral', label: 'Expired' },
};

export function BookingStatus({ status }) {
  const s = BOOKING_STATUS[status] || { tone: 'neutral', label: status };
  return <StatusBadge tone={s.tone}>{s.label}</StatusBadge>;
}

export const PORT_STATE = {
  available: { tone: 'success', label: 'Available', dot: 'dot-available' },
  occupied: { tone: 'warning', label: 'Occupied', dot: 'dot-occupied' },
  fault: { tone: 'critical', label: 'Fault / unavailable', dot: 'dot-fault' },
};

export function PortState({ state }) {
  const s = PORT_STATE[state];
  return <StatusBadge tone={s.tone}>{s.label}</StatusBadge>;
}

export const FEASIBILITY = {
  feasible: { tone: 'success', label: 'Feasible' },
  at_risk: { tone: 'warning', label: 'At risk' },
  infeasible: { tone: 'critical', label: 'Not achievable' },
  invalid: { tone: 'critical', label: 'Invalid' },
  incomplete: { tone: 'neutral', label: 'Incomplete' },
  no_charge_needed: { tone: 'neutral', label: 'No charge needed' },
};
export function Feasibility({ value }) {
  const f = FEASIBILITY[value] || FEASIBILITY.incomplete;
  return <StatusBadge tone={f.tone}>{f.label}</StatusBadge>;
}

export { StatusBadge, SourceTag };

/* ---------------------------- building blocks --------------------------- */

export function Section({ id, title, subtitle, actions, children, className = '', pad = true }) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section className={`card ${className}`} aria-labelledby={headingId}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-5">
          <div className="min-w-0">
            {title && (
              <h2 id={headingId} className="card-title">
                {title}
              </h2>
            )}
            {subtitle && <p className="card-subtitle mt-0.5">{subtitle}</p>}
          </div>
          {actions && <div className="cluster">{actions}</div>}
        </div>
      )}
      <div className={pad ? 'p-4 sm:p-5' : 'pt-3'}>{children}</div>
    </section>
  );
}

export function PageTitle({ title, lede, actions, eyebrow }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h1 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">{title}</h1>
        {lede && <p className="page-lede mt-1">{lede}</p>}
      </div>
      {actions && <div className="cluster">{actions}</div>}
    </div>
  );
}

const TILE_TONES = { emerald: '', warning: 'icon-chip-warning', critical: 'icon-chip-critical', booked: 'icon-chip-booked', forest: 'icon-chip-forest' };

export function KpiTile({ icon: Icon, label, value, unit, tone = 'emerald', status, note, to }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="kpi-label">{label}</p>
        <span className={`icon-chip ${TILE_TONES[tone] ?? ''}`} aria-hidden="true">
          <Icon size={18} />
        </span>
      </div>
      <p className="-mt-1">
        <span className="kpi-value">{value}</span>
        {unit && <span className="kpi-unit">{unit}</span>}
      </p>
      <div className="mt-2 flex min-h-[1.5rem] flex-wrap items-center gap-2">
        {status}
        {note && <span className="kpi-note">{note}</span>}
      </div>
    </>
  );
  return to ? (
    <Link to={to} className="card card-pad card-hover block text-inherit no-underline">
      {body}
    </Link>
  ) : (
    <article className="card card-pad card-hover">{body}</article>
  );
}

/** Circular progress gauge (SVG). Tone is derived from `percent` unless given. */
export function RadialGauge({ label, value, max, unit = 'kW', percent, tone, caption, statusText, size = 132 }) {
  const p = isNum(percent) ? percent : isNum(value) && max > 0 ? (value / max) * 100 : 0;
  const clamped = Math.max(0, Math.min(100, p));
  const t = tone || (p >= 100 ? 'critical' : p >= 85 ? 'warning' : 'success');
  const colors = { success: 'var(--color-cyan)', warning: 'var(--color-warning)', critical: 'var(--color-critical)', forest: 'var(--color-forest)', booked: 'var(--color-booked)' };
  const stroke = 11;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <figure className="m-0 flex flex-col items-center text-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${isNum(value) ? value : '—'} ${unit} of ${max} ${unit}, ${Math.round(p)} percent`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={colors[t]}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - clamped / 100)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.2,0,0,1)' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-bold tabular leading-none">{isNum(value) ? value.toFixed(1) : '—'}</span>
          <span className="mt-0.5 text-[0.6875rem] font-medium text-ink-muted">of {max} {unit}</span>
          <span className="mt-1 text-xs font-bold tabular" style={{ color: colors[t] }}>{Math.round(p)}%</span>
        </div>
      </div>
      <figcaption className="mt-2">
        <span className="block text-sm font-semibold">{label}</span>
        {statusText && <span className="mt-1 inline-block"><StatusBadge tone={t === 'forest' || t === 'booked' ? 'info' : t}>{statusText}</StatusBadge></span>}
        {caption && <span className="mt-1 block text-xs text-ink-muted">{caption}</span>}
      </figcaption>
    </figure>
  );
}

export function LiveBadge({ syncedAt, label = 'Live' }) {
  const ago = useAgo(syncedAt);
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-soft" title="Data refreshes automatically; changes from other tabs appear instantly.">
      <span className="live-dot" aria-hidden="true" />
      {label} · synced {ago}
    </span>
  );
}

export function Field({ id, label, hint, error, children, required }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
        {required && <span className="text-critical-ink"> *</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs font-semibold text-critical-ink" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function Stat({ label, value, note }) {
  return (
    <div className="rounded-lg border border-line bg-canvas/60 p-3">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className="mt-1 text-lg font-bold tabular">{value}</p>
      {note && <p className="mt-0.5 text-xs text-ink-muted">{note}</p>}
    </div>
  );
}

export function LoadingBlock({ text = 'Loading…' }) {
  return (
    <div className="card card-pad flex items-center justify-center gap-3 py-16 text-sm text-ink-soft" role="status" aria-live="polite">
      <Loader2 className="animate-spin" size={18} aria-hidden="true" /> {text}
    </div>
  );
}

export function ErrorBlock({ error, onRetry }) {
  return (
    <div className="card card-pad flex flex-col items-center gap-3 py-12 text-center" role="alert">
      <AlertTriangle className="text-critical" aria-hidden="true" />
      <p className="text-sm font-semibold">Data could not be loaded</p>
      <p className="text-sm text-ink-soft">{error?.message || 'Please try again.'}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden="true" /> Retry
        </button>
      )}
    </div>
  );
}

export function CopyButton({ text, label = 'Copy', className = '' }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      try {
        document.execCommand('copy');
      } catch {
        /* ignore */
      }
      el.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 1800);
  };
  return (
    <button type="button" onClick={copy} className={`btn btn-secondary btn-sm ${className}`} aria-live="polite">
      {done ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {done ? 'Copied' : label}
    </button>
  );
}

export function ErrorNotice({ error }) {
  if (!error) return null;
  const details = error.details && typeof error.details === 'object' ? Object.values(error.details).filter((v) => typeof v === 'string') : [];
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900" role="alert">
      <p className="font-semibold">{error.message || 'Something went wrong.'}</p>
      {details.length > 1 && (
        <ul className="mt-1 list-disc pl-5">
          {details.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const CHART = {
  emerald: '#10B981',
  forest: '#064E3B',
  mint: '#6EE7B7',
  amber: '#F59E0B',
  red: '#EF4444',
  blue: '#2563EB',
  grid: '#E2E8F0',
  axis: '#586C64',
};
export const axisTick = { fontSize: 11, fill: CHART.axis };
export const tooltipStyle = { borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12, boxShadow: '0 8px 24px rgba(17,38,31,0.08)' };
