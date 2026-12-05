/* Display formatters. All of them return a readable fallback for missing values
   so the UI never shows "NaN", "undefined" or "Invalid Date". */

const FALLBACK = '—';

export function toNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function formatNumber(value, { digits = 1, unit = '', fallback = FALLBACK } = {}) {
  const n = toNumber(value);
  if (n === null) return fallback;
  const text = n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: digits });
  return unit ? `${text} ${unit}` : text;
}

export const formatKw = (v, opts) => formatNumber(v, { digits: 1, unit: 'kW', ...opts });
export const formatKwh = (v, opts) => formatNumber(v, { digits: 1, unit: 'kWh', ...opts });
export const formatPercent = (v, opts) => formatNumber(v, { digits: 0, unit: '%', ...opts });

export function formatCurrency(value, currency = '', { digits = 0, fallback = FALLBACK } = {}) {
  const n = toNumber(value);
  if (n === null) return fallback;
  const text = n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return currency ? `${currency} ${text}` : text;
}

function toDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDateTime(value, fallback = FALLBACK) {
  const d = toDate(value);
  return d ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : fallback;
}

export function formatTime(value, fallback = FALLBACK) {
  const d = toDate(value);
  return d ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : fallback;
}

/* "5 min ago", "in 2 h". Uses Intl.RelativeTimeFormat when available. */
export function formatRelativeTime(value, now = Date.now(), fallback = FALLBACK) {
  const d = toDate(value);
  if (!d) return fallback;
  const diffSec = Math.round((d.getTime() - now) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  if (abs < 60) return rtf.format(diffSec, 'second');
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
  return rtf.format(Math.round(diffSec / 86400), 'day');
}

/* 135 -> "2 h 15 min" */
export function formatDuration(minutes, fallback = FALLBACK) {
  const n = toNumber(minutes);
  if (n === null || n < 0) return fallback;
  const h = Math.floor(n / 60);
  const m = Math.round(n % 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/* Value for <input type="datetime-local"> in the user's local time zone. */
export function toDatetimeLocalValue(value = new Date()) {
  const d = toDate(value);
  if (!d) return '';
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function titleCase(text) {
  if (!text) return FALLBACK;
  return String(text).replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}