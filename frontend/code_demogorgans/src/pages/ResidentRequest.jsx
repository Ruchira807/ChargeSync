import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Zap, Car, Send, RefreshCw, Loader2, Inbox } from 'lucide-react';
import { Card, Notice, Field, Tag, SourceTag, inputCls, btnCls } from '../components/admin/AdminUI';
import { getMyEv, getMyRequests, getMySession, submitMyRequest } from '../services/chargingService';
import { USE_MOCK, getErrorMessage, isAbortError } from '../services/api';
import { validateChargingRequest } from '../utils/Validators.js';
import {
  formatDateTime, formatKw, formatPercent, formatRelativeTime, titleCase, toDatetimeLocalValue,
} from '../utils/Formatters.js';

/* Resident view. It only ever shows the signed-in resident's own EV, requests and session.
   Scoping is enforced by the backend; no resident ID is sent from this page. */

const REQUEST_TONE = { pending: 'warning', approved: 'success', rejected: 'danger', cancelled: 'neutral' };
const SESSION_TONE = { active: 'success', queued: 'info', paused: 'warning', completed: 'neutral', cancelled: 'neutral' };

const EMPTY_FORM = { currentSoc: '', targetSoc: '', departureAt: '' };

export default function ResidentRequest() {
  const [ev, setEv] = useState(null);
  const [requests, setRequests] = useState([]);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState(null);

  useEffect(() => { document.title = 'Request charging · ChargeSync'; }, []);

  const load = useCallback(async (signal) => {
    setLoading(true);
    setLoadError(null);
    try {
      const [myEv, myRequests, mySession] = await Promise.all([
        getMyEv({ signal }),
        getMyRequests({ signal }),
        getMySession({ signal }),
      ]);
      if (signal?.aborted) return;
      setEv(myEv);
      setRequests(myRequests ?? []);
      setSession(mySession);
    } catch (err) {
      if (isAbortError(err) || signal?.aborted) return;
      setLoadError(getErrorMessage(err, 'Your charging information could not be loaded.'));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const change = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    if (errors[field]) setErrors((x) => ({ ...x, [field]: undefined }));
    setSubmitResult(null);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setSubmitResult(null);
    const { errors: found, valid } = validateChargingRequest(form);
    setErrors(found);
    if (!valid) {
      document.getElementById(Object.keys(found)[0])?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const created = await submitMyRequest({
        currentSoc: Number(form.currentSoc),
        targetSoc: Number(form.targetSoc),
        departureAt: new Date(form.departureAt).toISOString(),
      });
      setRequests((list) => [created, ...list]);
      setForm(EMPTY_FORM);
      setSubmitResult({ tone: 'success', text: 'Request sent. The facility manager will review it. Your status appears below.' });
    } catch (err) {
      setSubmitResult({ tone: 'danger', text: getErrorMessage(err, 'Your request could not be sent. Try again.') });
    } finally {
      setSubmitting(false);
    }
  };

  const fieldProps = (id) => ({
    id,
    'aria-invalid': errors[id] ? 'true' : 'false',
    'aria-describedby': errors[id] ? `${id}-err` : `${id}-hint`,
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2 rounded-md font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 text-white">
              <Zap className="h-4 w-4" aria-hidden="true" />
            </span>
            ChargeSync
          </Link>
          <span className="text-sm text-slate-600">Resident</span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Request EV charging</h1>
          <p className="mt-1 text-sm text-slate-600">
            Tell us your current charge, the charge you need and when you leave. The facility manager reviews each request.
          </p>
        </div>

        {USE_MOCK && (
          <Notice tone="warning" title="Demonstration data">
            No backend is connected, so everything here is simulated and nothing is sent to the site.
          </Notice>
        )}

        {loading && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600" role="status">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Loading your charging information…
          </div>
        )}

        {!loading && loadError && (
          <Notice tone="danger" title="Could not load your information">
            <p>{loadError}</p>
            <button type="button" className={`${btnCls('secondary')} mt-2`} onClick={() => load()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
            </button>
          </Notice>
        )}

        {!loading && !loadError && (
          <>
            <Card title="Your EV" actions={USE_MOCK ? <SourceTag kind="simulated" /> : null}>
              {ev ? (
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
                    <Car className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                    <div><dt className="text-xs text-slate-500">EV ID</dt><dd className="font-medium text-slate-900">{ev.id}</dd></div>
                    <div><dt className="text-xs text-slate-500">Model</dt><dd className="font-medium text-slate-900">{ev.model || '—'}</dd></div>
                    <div><dt className="text-xs text-slate-500">Battery</dt><dd className="font-medium text-slate-900">{ev.batteryKwh ? `${ev.batteryKwh} kWh` : '—'}</dd></div>
                    <div><dt className="text-xs text-slate-500">Max charging power</dt><dd className="font-medium text-slate-900">{formatKw(ev.maxChargeKw)}</dd></div>
                  </dl>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <Inbox className="h-4 w-4" aria-hidden="true" />
                  No EV is registered to your account. Ask the facility manager to register your vehicle.
                </div>
              )}
            </Card>

            <Card title="New charging request" subtitle="Charge levels are shown as a percentage of battery capacity.">
              {submitResult && <Notice tone={submitResult.tone}>{submitResult.text}</Notice>}
              <form onSubmit={onSubmit} noValidate className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="currentSoc" label="Current charge (%)" error={errors.currentSoc} hint="0 to 100">
                    <input {...fieldProps('currentSoc')} type="number" inputMode="numeric" min="0" max="100" step="1"
                      className={inputCls} value={form.currentSoc} onChange={change('currentSoc')} disabled={!ev || submitting} />
                  </Field>
                  <Field id="targetSoc" label="Target charge (%)" error={errors.targetSoc} hint="Must be higher than current charge">
                    <input {...fieldProps('targetSoc')} type="number" inputMode="numeric" min="0" max="100" step="1"
                      className={inputCls} value={form.targetSoc} onChange={change('targetSoc')} disabled={!ev || submitting} />
                  </Field>
                </div>
                <Field id="departureAt" label="Expected departure" error={errors.departureAt} hint="Your local date and time">
                  <input {...fieldProps('departureAt')} type="datetime-local" min={toDatetimeLocalValue()}
                    className={inputCls} value={form.departureAt} onChange={change('departureAt')} disabled={!ev || submitting} />
                </Field>
                <p className="text-xs text-slate-500">
                  Sending a request does not guarantee a charge. Power is allocated by the site’s scheduling system within its limits.
                </p>
                <button type="submit" className={btnCls()} disabled={!ev || submitting}>
                  {submitting
                    ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    : <Send className="h-4 w-4" aria-hidden="true" />}
                  {submitting ? 'Sending…' : 'Send request'}
                </button>
              </form>
            </Card>

            <Card title="Your requests">
              {requests.length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-500">You have not sent any requests yet. Use the form above to send one.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {requests.map((r) => (
                    <li key={r.id} className="py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium text-slate-900">{r.id}</p>
                        <Tag tone={REQUEST_TONE[r.status] || 'neutral'}>{titleCase(r.status)}</Tag>
                      </div>
                      <p className="mt-1 text-sm text-slate-700">
                        {formatPercent(r.currentSoc)} to {formatPercent(r.targetSoc)}, leaving {formatDateTime(r.departureAt)}
                      </p>
                      <p className="text-xs text-slate-500">Sent {formatRelativeTime(r.submittedAt)}</p>
                      {r.managerNote && <p className="mt-1 text-sm text-slate-700">Manager note: {r.managerNote}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Your charging session">
              {!session ? (
                <p className="py-4 text-center text-sm text-slate-500">You have no charging session yet. One appears here after a request is approved and charging begins.</p>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900">{session.id}</p>
                    <Tag tone={SESSION_TONE[session.status] || 'neutral'}>{titleCase(session.status)}</Tag>
                  </div>
                  {Number.isFinite(Number(session.currentSoc)) && Number.isFinite(Number(session.targetSoc)) && (
                    <div>
                      <div className="mb-1 flex justify-between text-xs text-slate-600">
                        <span>Charge {formatPercent(session.currentSoc)}</span>
                        <span>Target {formatPercent(session.targetSoc)}</span>
                      </div>
                      <div
                        className="h-2 overflow-hidden rounded-full bg-slate-100"
                        role="progressbar"
                        aria-label="Charge progress toward target"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.min(100, Math.round((Number(session.currentSoc) / Number(session.targetSoc)) * 100))}
                      >
                        <div className="h-full bg-emerald-600" style={{ width: `${Math.min(100, (Number(session.currentSoc) / Number(session.targetSoc)) * 100)}%` }} />
                      </div>
                    </div>
                  )}
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                    <div><dt className="text-xs text-slate-500">Started</dt><dd className="text-slate-900">{formatDateTime(session.startedAt)}</dd></div>
                    <div><dt className="text-xs text-slate-500">Ended</dt><dd className="text-slate-900">{formatDateTime(session.endedAt, 'In progress')}</dd></div>
                    <div><dt className="text-xs text-slate-500">Allocated power</dt><dd className="text-slate-900">{formatKw(session.allocatedKw, { fallback: 'Not reported' })}</dd></div>
                  </dl>
                  <p className="text-xs text-slate-500">Allocated power is reported by the site’s scheduling system. This page cannot start, stop or change charging.</p>
                </div>
              )}
            </Card>
          </>
        )}
      </main>
    </div>
  );
}