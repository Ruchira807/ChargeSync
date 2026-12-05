/* MOCK DATA ONLY. Nothing here is measured. Every payload carries meta.source = "simulated"
   so the UI can label it. Only the service files import this module, and only when USE_MOCK is true.
   Mock functions mirror what a backend would enforce, including resident scoping. */

import { ApiError } from './api';

export const MOCK_RESIDENT_ID = 'res-001';

const delay = (ms = 350) => new Promise((r) => setTimeout(r, ms));
const clone = (x) => (x === undefined ? x : structuredClone(x));
const minutesFromNow = (m) => new Date(Date.now() + m * 60000).toISOString();
const meta = () => ({ source: 'simulated', generatedAt: new Date().toISOString(), measuredAt: null, staleAfterSec: null });

let seq = 2000;

const store = {
  evs: [
    { id: 'EV-001', residentId: 'res-001', model: 'Demo Model A', batteryKwh: 40, maxChargeKw: 7.4 },
    { id: 'EV-002', residentId: 'res-002', model: 'Demo Model B', batteryKwh: 60, maxChargeKw: 11 },
    { id: 'EV-003', residentId: 'res-003', model: 'Demo Model A', batteryKwh: 40, maxChargeKw: 7.4 },
    { id: 'EV-004', residentId: 'res-004', model: 'Demo Model C', batteryKwh: 75, maxChargeKw: 11 },
  ],
  requests: [
    { id: 'REQ-1001', residentId: 'res-001', evId: 'EV-001', currentSoc: 32, targetSoc: 80, departureAt: minutesFromNow(-600), submittedAt: minutesFromNow(-1500), status: 'approved', managerNote: null },
    { id: 'REQ-1002', residentId: 'res-002', evId: 'EV-002', currentSoc: 20, targetSoc: 90, departureAt: minutesFromNow(240), submittedAt: minutesFromNow(-120), status: 'pending', managerNote: null },
    { id: 'REQ-1003', residentId: 'res-003', evId: 'EV-003', currentSoc: 55, targetSoc: 85, departureAt: minutesFromNow(480), submittedAt: minutesFromNow(-60), status: 'approved', managerNote: null },
    { id: 'REQ-1004', residentId: 'res-004', evId: 'EV-004', currentSoc: 10, targetSoc: 100, departureAt: minutesFromNow(90), submittedAt: minutesFromNow(-30), status: 'rejected', managerNote: 'Deadline not feasible' },
  ],
  sessions: [
    { id: 'SES-501', residentId: 'res-001', evId: 'EV-001', requestId: 'REQ-1001', status: 'completed', startedAt: minutesFromNow(-1200), endedAt: minutesFromNow(-900), startSoc: 32, currentSoc: 80, targetSoc: 80, allocatedKw: null },
    { id: 'SES-502', residentId: 'res-003', evId: 'EV-003', requestId: 'REQ-1003', status: 'active', startedAt: minutesFromNow(-45), endedAt: null, startSoc: 55, currentSoc: 63, targetSoc: 85, allocatedKw: 5.2 },
  ],
  notifications: [
    { id: 'n1', type: 'capacity', severity: 'warning', title: 'Capacity warning (simulated)', body: 'Sample message for layout review.', at: minutesFromNow(-10), read: false },
    { id: 'n2', type: 'new_request', severity: 'info', title: 'New charging request (simulated)', body: 'REQ-1002 is waiting for review.', at: minutesFromNow(-120), read: false },
    { id: 'n3', type: 'stale', severity: 'warning', title: 'Stale data (simulated)', body: 'Sample stale-data message.', at: minutesFromNow(-300), read: true },
  ],
};

/* ---------- Dashboard ---------- */

export async function mockGetDashboard() {
  await delay();
  const limit = 120;
  const series = Array.from({ length: 24 }, (_, i) => {
    const t = new Date(Date.now() - (23 - i) * 15 * 60000).toISOString();
    const building = 62 + 14 * Math.sin(i / 3.2);
    const ev = 18 + 8 * Math.sin(i / 2.1 + 1);
    return { t, buildingKw: +building.toFixed(1), evKw: +ev.toFixed(1), headroomKw: +(limit - building - ev).toFixed(1) };
  });
  const last = series.at(-1);
  return {
    meta: meta(),
    metrics: {
      siteLimitKw: limit,
      buildingLoadKw: last.buildingKw,
      evLoadKw: last.evKw,
      headroomKw: last.headroomKw,
      feederUtilizationPct: +(((last.buildingKw + last.evKw) / limit) * 100).toFixed(0),
      activeSessions: store.sessions.filter((s) => s.status === 'active').length,
      pendingRequests: store.requests.filter((r) => r.status === 'pending').length,
      capacityAlerts: store.notifications.filter((n) => n.type === 'capacity' && !n.read).length,
    },
    loadSeries: series,
    scheduler: { status: 'unknown', lastRunAt: null },
  };
}

/* ---------- Notifications ---------- */

export async function mockGetNotifications() {
  await delay(250);
  return { meta: meta(), items: clone(store.notifications) };
}
export async function mockSetNotificationRead(id, read) {
  await delay(150);
  const n = store.notifications.find((x) => x.id === id);
  if (!n) throw new ApiError('Notification not found.', { status: 404, code: 'not_found' });
  n.read = read;
  return clone(n);
}
export async function mockMarkAllNotificationsRead() {
  await delay(150);
  store.notifications.forEach((n) => { n.read = true; });
  return null;
}
export async function mockDismissNotification(id) {
  await delay(150);
  store.notifications = store.notifications.filter((n) => n.id !== id);
  return null;
}

/* ---------- Manager: requests, sessions, EVs ---------- */

export async function mockGetChargingRequests({ status, search } = {}) {
  await delay();
  const q = (search || '').trim().toLowerCase();
  const items = store.requests
    .filter((r) => !status || status === 'all' || r.status === status)
    .filter((r) => !q || `${r.id} ${r.evId}`.toLowerCase().includes(q))
    .map(({ residentId, ...rest }) => rest); // managers see EV IDs; resident identity is not needed here
  return { meta: meta(), items: clone(items) };
}

export async function mockReviewRequest(id, { decision, reason }) {
  await delay();
  const r = store.requests.find((x) => x.id === id);
  if (!r) throw new ApiError('Request not found.', { status: 404, code: 'not_found' });
  if (r.status !== 'pending') throw new ApiError('Only pending requests can be reviewed.', { status: 409, code: 'conflict' });
  if (!['approved', 'rejected'].includes(decision)) throw new ApiError('Invalid decision.', { status: 422, code: 'validation' });
  r.status = decision;
  r.managerNote = reason || null;
  return clone(r);
}

export async function mockGetChargingSessions({ status } = {}) {
  await delay();
  const items = store.sessions
    .filter((s) => !status || status === 'all' || s.status === status)
    .map(({ residentId, ...rest }) => rest);
  return { meta: meta(), items: clone(items) };
}

export async function mockGetEvs() {
  await delay();
  return { meta: meta(), items: clone(store.evs.map(({ residentId, ...rest }) => rest)) };
}
export async function mockCreateEv(data) {
  await delay();
  const ev = { id: `EV-${String(++seq).padStart(3, '0')}`, residentId: null, ...data };
  store.evs.push(ev);
  return clone(ev);
}
export async function mockUpdateEv(id, data) {
  await delay();
  const ev = store.evs.find((e) => e.id === id);
  if (!ev) throw new ApiError('EV not found.', { status: 404, code: 'not_found' });
  Object.assign(ev, data);
  return clone(ev);
}
export async function mockDeleteEv(id) {
  await delay();
  store.evs = store.evs.filter((e) => e.id !== id);
  return null;
}

/* ---------- Analytics and forecasts ---------- */

export async function mockGetAnalyticsSummary({ days = 30 } = {}) {
  await delay(450);
  let s = 42;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const peakRate = 9.5;
  const offPeakRate = 6;
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const total = 170 + rnd() * 90;
    const cShare = 0.58 + rnd() * 0.14;
    const bShare = 0.22 + rnd() * 0.12;
    out.push({
      date: d.toISOString().slice(0, 10),
      offPeakKwh: +(total * cShare).toFixed(1),
      peakKwh: +(total * (1 - cShare)).toFixed(1),
      coordinatedCost: +(total * cShare * offPeakRate + total * (1 - cShare) * peakRate).toFixed(2),
      baselineCost: +(total * bShare * offPeakRate + total * (1 - bShare) * peakRate).toFixed(2),
    });
  }
  return {
    meta: meta(),
    period: { from: out[0].date, to: out.at(-1).date, days },
    assumptions: { currency: 'INR', peakRate, offPeakRate, baseline: 'Uncoordinated charging on arrival (assumed)' },
    days: out,
  };
}

export async function mockGetForecast({ horizonMin = 15 } = {}) {
  await delay(400);
  const step = 15;
  const now = Date.now();
  const history = Array.from({ length: 16 }, (_, i) => ({
    t: new Date(now - (15 - i) * step * 60000).toISOString(),
    kw: +(62 + 12 * Math.sin(i / 3)).toFixed(1),
  }));
  const forecast = Array.from({ length: Math.max(1, horizonMin / step) }, (_, i) => ({
    t: new Date(now + (i + 1) * step * 60000).toISOString(),
    kw: +(62 + 12 * Math.sin((16 + i) / 3)).toFixed(1),
  }));
  return { meta: { ...meta(), kind: 'forecast' }, horizonMin, history, forecast, confidence: null, metrics: null };
}

/* ---------- Resident (scoped to MOCK_RESIDENT_ID only) ---------- */

export async function mockGetMyEv() {
  await delay();
  const ev = store.evs.find((e) => e.residentId === MOCK_RESIDENT_ID);
  if (!ev) return null;
  const { residentId, ...rest } = ev;
  return clone(rest);
}

export async function mockGetMyRequests() {
  await delay();
  const items = store.requests
    .filter((r) => r.residentId === MOCK_RESIDENT_ID)
    .map(({ residentId, ...rest }) => rest)
    .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
  return clone(items);
}

export async function mockGetMySession() {
  await delay();
  const mine = store.sessions
    .filter((s) => s.residentId === MOCK_RESIDENT_ID)
    .sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
  if (!mine.length) return null;
  const { residentId, ...rest } = mine[0];
  return clone(rest);
}

export async function mockSubmitMyRequest({ currentSoc, targetSoc, departureAt }) {
  await delay(500);
  const ev = store.evs.find((e) => e.residentId === MOCK_RESIDENT_ID);
  if (!ev) throw new ApiError('No EV is registered to your account.', { status: 409, code: 'conflict' });
  if (!(Number(targetSoc) > Number(currentSoc)) || new Date(departureAt).getTime() <= Date.now()) {
    throw new ApiError('The request details are not valid.', { status: 422, code: 'validation' });
  }
  const req = {
    id: `REQ-${++seq}`,
    residentId: MOCK_RESIDENT_ID,
    evId: ev.id,
    currentSoc: Number(currentSoc),
    targetSoc: Number(targetSoc),
    departureAt: new Date(departureAt).toISOString(),
    submittedAt: new Date().toISOString(),
    status: 'pending',
    managerNote: null,
  };
  store.requests.push(req);
  const { residentId, ...rest } = req;
  return clone(rest);
}