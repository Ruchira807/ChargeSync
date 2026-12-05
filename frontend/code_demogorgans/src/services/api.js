/* Centralized API client.

   Environment variables (see .env.example):
     VITE_API_BASE_URL          e.g. https://api.example.com/v1   (empty = use mock data)
     VITE_USE_MOCK              "true" forces mock data even if a base URL is set
     VITE_API_TIMEOUT_MS        request timeout, default 15000
     VITE_API_WITH_CREDENTIALS  "true" sends cookies (session-based backends)

   Endpoint paths below are ASSUMED. Change them here to match the real backend contract. */

const ENV = import.meta.env || {};
const rawBase = ENV.VITE_API_BASE_URL ?? '';
export const API_BASE_URL = String(rawBase).replace(/\/+$/, '');
export const USE_MOCK = ENV.VITE_USE_MOCK === 'true' || API_BASE_URL === '';

const DEFAULT_TIMEOUT_MS = Number(ENV.VITE_API_TIMEOUT_MS) || 15000;
const WITH_CREDENTIALS = ENV.VITE_API_WITH_CREDENTIALS === 'true';

export const ENDPOINTS = {
  health: '/health',
  dashboard: '/api/v1/dashboard',
  siteConfig: '/api/v1/site/config',
  strategies: '/api/v1/strategies',
  users: '/api/v1/users',
  sessions: '/api/v1/sessions',
  scheduleTick: '/api/v1/schedule/tick',
  scheduleLogs: '/api/v1/schedule/logs',
  simulationPresets: '/api/v1/simulations/presets',
  simulationRun: '/api/v1/simulations/run',
};

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'unknown', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const isAbortError = (err) => err?.name === 'AbortError';

/* Auth stays outside this file. AuthContext can register a token getter once the backend defines auth. */
let tokenProvider = null;
export function setAuthTokenProvider(fn) {
  tokenProvider = typeof fn === 'function' ? fn : null;
}

function buildUrl(path, params) {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') qs.append(k, String(v));
  });
  const query = qs.toString();
  return `${API_BASE_URL}${path}${query ? `?${query}` : ''}`;
}

function codeForStatus(status) {
  if (status === 401) return 'unauthenticated';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 409) return 'conflict';
  if (status === 422 || status === 400) return 'validation';
  if (status >= 500) return 'server';
  return 'http';
}

function extractErrorMessage(payload, status) {
  if (!payload) return `Request failed (${status}).`;
  if (typeof payload === 'string') return payload;
  if (typeof payload === 'object') {
    if (typeof payload.detail === 'string') return payload.detail;
    if (Array.isArray(payload.detail) && payload.detail.length) {
      return payload.detail
        .map((item) => {
          const loc = Array.isArray(item.loc) ? item.loc.filter((x) => x !== 'body').join('.') : '';
          return loc ? `${loc}: ${item.msg}` : item.msg;
        })
        .filter(Boolean)
        .join(' · ');
    }
    if (typeof payload.message === 'string') return payload.message;
  }
  return `Request failed (${status}).`;
}

async function request(method, path, { params, body, signal, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const onCallerAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onCallerAbort, { once: true });
  }
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);

  try {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = tokenProvider?.();
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(buildUrl(path, params), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: WITH_CREDENTIALS ? 'include' : 'same-origin',
      signal: controller.signal,
    });

    const isJson = (res.headers.get('content-type') || '').includes('application/json');
    const payload = res.status === 204 ? null : isJson ? await res.json().catch(() => null) : await res.text().catch(() => null);

    if (!res.ok) {
      const message = extractErrorMessage(payload, res.status);
      throw new ApiError(message, { status: res.status, code: codeForStatus(res.status), details: payload });
    }
    return payload;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (isAbortError(err)) {
      if (timedOut) throw new ApiError('The server took too long to respond.', { code: 'timeout' });
      throw err; // aborted by the caller (for example, component unmounted): callers should ignore it
    }
    throw new ApiError('Could not reach the server. Check your connection and try again.', { code: 'network' });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onCallerAbort);
  }
}

export const api = {
  get: (path, opts) => request('GET', path, opts),
  post: (path, body, opts) => request('POST', path, { ...opts, body }),
  put: (path, body, opts) => request('PUT', path, { ...opts, body }),
  patch: (path, body, opts) => request('PATCH', path, { ...opts, body }),
  delete: (path, opts) => request('DELETE', path, opts),
};

/* A message that is safe to show to people. */
export function getErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  if (!err) return fallback;
  if (err instanceof ApiError) {
    if (err.code === 'forbidden') return 'You do not have permission to do this.';
    if (err.code === 'unauthenticated') return 'Your session has ended. Sign in again to continue.';
    return err.message || fallback;
  }
  return fallback;
}