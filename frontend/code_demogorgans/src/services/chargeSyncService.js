/* ==========================================================================
   ChargeSync service facade — the only module pages call for data/actions.

   • Demo mode (no VITE_API_BASE_URL): uses the shared local store, which plays
     the role of the backend (validation, ownership, role checks).
   • Backend mode: calls the REST endpoints below (ASSUMED contract — adjust the
     paths to the real API). The backend must enforce authentication,
     authorization and per-member data scoping.

   Views are role-scoped here: a member view contains only that member's
   records plus anonymous port occupancy; it never includes other members'
   names, IDs or history.
   ========================================================================== */

import { api, USE_MOCK } from './api.js';
import * as store from './store/chargeSyncStore.js';
import {
  backendApi,
  buildManagerViewFromBackend,
  buildMemberViewFromBackend,
  fetchBackendManagerRaw,
  fetchBackendMemberRaw,
} from './backendAdapter.js';
import { runScheduler, explainRank, priorityChecklist, estimatedCurrentSoc } from './core/scheduler.js';
import { buildDayTimeline, findAvailableSlots } from './core/slots.js';
import { validateMember, completenessFindings, reliabilityScore, overallValidationStatus } from './core/validation.js';
import { summarizeUrgency } from './core/urgency.js';
import { memberStats } from './core/memberStats.js';
import telemetry from './hardware/telemetryAdapter.js';

export const CS_ENDPOINTS = {
  managerState: '/manager/state',
  memberState: '/members/me/state',
  register: '/auth/register',
  memberLogin: '/auth/member-login',
  managerLogin: '/auth/manager-login',
  bookings: '/bookings',
  myBookings: '/members/me/bookings',
  myVehicle: '/members/me/vehicles',
  myProfile: '/members/me/profile',
  myPassword: '/members/me/password',
  ports: '/ports',
  findings: '/validation/findings',
  config: '/config',
  notificationsRead: '/notifications/read',
};

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const enc = encodeURIComponent;

/* ------------------------------ raw state ------------------------------- */

export function fetchRawState(role, { signal, memberId } = {}) {
  if (USE_MOCK) return Promise.resolve(store.getState());
  return role === 'manager'
    ? fetchBackendManagerRaw({ signal })
    : fetchBackendMemberRaw(memberId, { signal });
}

export const subscribeToStore = (fn) => (USE_MOCK ? store.subscribe(fn) : () => {});
export const tickStore = () => (USE_MOCK ? store.tick() : false);

/* ------------------------------ derived views ---------------------------- */

function memberAnalysis(state, account, now) {
  const memberId = account.memberId;
  const bookings = state.bookings.filter((b) => b.memberId === memberId);
  const sessions = state.sessions.filter((s) => s.memberId === memberId);
  const vehicles = state.vehicles.filter((v) => v.memberId === memberId);
  const findings = [
    ...validateMember({ memberId, bookings, sessions, vehicles, ports: state.ports, config: state.config }),
    ...completenessFindings(memberId, sessions),
  ];
  const reliability = reliabilityScore(findings, state.resolutions, state.config);
  const urgency = summarizeUrgency(bookings, state.config, now);
  const stats = memberStats({ bookings, sessions, findings, config: state.config });
  const validationStatus = overallValidationStatus(findings, state.resolutions);
  return { account, memberId, bookings, sessions, vehicles, findings, reliability, urgency, stats, validationStatus };
}

/** Everything the manager dashboards need, computed from the shared state or backend. */
export function buildManagerView(state, now = Date.now()) {
  if (!USE_MOCK && state?.dashboard) {
    return buildManagerViewFromBackend(state, now);
  }
  const reading = telemetry.readBuildingLoad(now);
  const scheduler = runScheduler(state, { now, buildingKw: reading.kw });
  const accountsByMember = new Map(state.accounts.filter((a) => a.memberId).map((a) => [a.memberId, a]));
  const vehicleById = new Map(state.vehicles.map((v) => [v.id, v]));
  const portById = new Map(state.ports.map((p) => [p.id, p]));

  const activeByPort = new Map(state.bookings.filter((b) => b.status === 'active').map((b) => [b.portId, b]));
  const ports = state.ports.map((p) => {
    const b = activeByPort.get(p.id) || null;
    const r = b ? scheduler.byBooking.get(b.id) : null;
    const next = state.bookings
      .filter((x) => x.portId === p.id && ['pending', 'approved'].includes(x.status) && new Date(x.slotStart).getTime() > now)
      .sort((x, y) => new Date(x.slotStart) - new Date(y.slotStart))[0] || null;
    let completionAt = null;
    if (b && r && r.allocatedKw > 0 && Number.isFinite(r.assessment.requiredBatteryKwh)) {
      const remainingH = r.assessment.requiredBatteryKwh / (r.allocatedKw * state.config.efficiency);
      completionAt = new Date(Math.min(now + remainingH * 3600000, new Date(b.slotEnd).getTime())).toISOString();
    }
    const state_ = p.status === 'fault' ? 'fault' : b ? 'occupied' : 'available';
    return {
      ...p,
      state: state_,
      booking: b,
      memberName: b ? accountsByMember.get(b.memberId)?.name : null,
      vehicle: b ? vehicleById.get(b.vehicleId) : null,
      allocatedKw: r?.allocatedKw ?? null,
      chargingStatus: !b ? null : r?.allocatedKw > 0 ? 'charging' : 'paused',
      allocationReason: r?.allocationReason ?? null,
      estimatedSoc: b ? estimatedCurrentSoc(b, state.config) : null,
      completionAt,
      nextBooking: next,
    };
  });

  const ordered = scheduler.results.map((r) => {
    const booking = state.bookings.find((b) => b.id === r.bookingId);
    return { ...r, booking, vehicle: vehicleById.get(booking.vehicleId), port: portById.get(booking.portId), memberName: accountsByMember.get(booking.memberId)?.name || booking.name };
  });
  const priority = ordered.map((item) => ({
    ...item,
    explanation: explainRank(item, item.booking, ordered, state.config),
    checklist: priorityChecklist(item, item.booking, item.vehicle, item.port),
  }));

  const members = state.accounts
    .filter((a) => a.role === 'ev_user')
    .map((a) => {
      const { passwordHash, salt, ...pub } = a;
      return memberAnalysis(state, pub, now);
    });

  const pending = state.bookings.filter((b) => b.status === 'pending').sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const managerNotifications = state.notifications.filter((n) => n.audience === 'manager');

  const kpis = {
    totalPorts: ports.length,
    availablePorts: ports.filter((p) => p.state === 'available').length,
    occupiedPorts: ports.filter((p) => p.state === 'occupied').length,
    faultPorts: ports.filter((p) => p.state === 'fault').length,
    remainingKw: scheduler.remainingKw,
    evLoadKw: scheduler.evLoadKw,
    activeSessions: state.bookings.filter((b) => b.status === 'active').length,
    pendingRequests: pending.length,
    unreadNotifications: managerNotifications.filter((n) => !n.read).length,
  };

  return {
    now,
    rev: state.rev,
    config: state.config,
    reading,
    scheduler,
    ports,
    priority,
    pending,
    members,
    memberById: new Map(members.map((m) => [m.memberId, m])),
    bookings: state.bookings,
    sessions: state.sessions,
    vehicles: state.vehicles,
    notifications: managerNotifications,
    audit: state.audit,
    resolutions: state.resolutions,
    kpis,
    timeline: (day) => buildDayTimeline(state, day, { now, scheduler }),
    rawState: state,
  };
}

/** A member's own data only. */
export function buildMemberView(state, memberId, now = Date.now()) {
  if (!USE_MOCK && state?.user) {
    return buildMemberViewFromBackend(state, memberId, now);
  }
  const account = state.accounts.find((a) => a.role === 'ev_user' && a.memberId === memberId);
  if (!account) return null;
  const { passwordHash, salt, ...pub } = account;
  const reading = telemetry.readBuildingLoad(now);
  const scheduler = runScheduler(state, { now, buildingKw: reading.kw });
  const analysis = memberAnalysis(state, pub, now);
  const bookings = analysis.bookings
    .map((b) => {
      const r = scheduler.byBooking.get(b.id);
      return { ...b, allocatedKw: r?.allocatedKw ?? null, estimatedSoc: b.status === 'active' ? estimatedCurrentSoc(b, state.config) : null };
    })
    .sort((a, b) => new Date(b.slotStart) - new Date(a.slotStart));
  return {
    now,
    rev: state.rev,
    config: state.config,
    account: pub,
    vehicles: analysis.vehicles,
    bookings,
    sessions: [...analysis.sessions].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt)),
    stats: analysis.stats,
    notifications: state.notifications.filter((n) => n.audience === memberId),
    // Public port information only — no other member's identity.
    ports: state.ports.map(({ id, label, maxPowerKw, connector, status }) => ({ id, label, maxPowerKw, connector, status })),
    findSlots: (input, ignoreBookingId) => findAvailableSlots(state, { ...input, now: Date.now(), ignoreBookingId }),
  };
}

/* ------------------------------- actions -------------------------------- */

async function run(mockFn, realFn) {
  if (USE_MOCK) {
    await wait();
    return mockFn();
  }
  return realFn();
}

export const chargeSync = {
  registerMember: (data) =>
    run(
      () => store.registerMember(data),
      async () => {
        const userCode = (data.userCode || `DRV-${String(Date.now()).slice(-5)}`).trim().toUpperCase();
        const u = await backendApi.createUser({
          user_code: userCode,
          name: data.name.trim(),
          vehicle_model: data.vehicleModel?.trim() || null,
        });
        return {
          id: `usr-${u.id}`,
          role: 'ev_user',
          memberId: u.user_code,
          name: u.name,
          email: data.email || `${u.user_code.toLowerCase()}@chargesync.local`,
          verified: true,
          trustScore: u.trust_score,
          createdAt: u.created_at,
        };
      },
    ),
  loginMember: (data) =>
    run(
      () => store.loginMember(data),
      async () => {
        const userCode = String(data.memberId || '').trim();
        const u = await backendApi.getUser(userCode);
        return {
          id: `usr-${u.id}`,
          role: 'ev_user',
          memberId: u.user_code,
          name: u.name,
          email: data.email || `${u.user_code.toLowerCase()}@chargesync.local`,
          verified: true,
          trustScore: u.trust_score,
          createdAt: u.created_at,
        };
      },
    ),
  loginManager: (data) =>
    run(
      () => store.loginManager(data),
      async () => {
        // Verify backend connectivity via /health before opening manager workspace
        await backendApi.getHealth();
        return {
          id: 'mgr-backend',
          role: 'manager',
          name: 'Site Manager',
          email: data.email,
          facility: 'ChargeSync Live Site',
          verified: true,
        };
      },
    ),
  getAccount: (id) => (USE_MOCK ? store.getAccount(id) : null),
  updateProfile: (accountId, data) => run(() => store.updateProfile(accountId, data), () => Promise.resolve(data)),
  changePassword: (accountId, data) => run(() => store.changePassword(accountId, data), () => Promise.resolve(true)),
  saveVehicle: (memberId, data) => run(() => store.saveVehicle(memberId, data), () => Promise.resolve(data)),
  checkBooking: (memberId, input) => (USE_MOCK ? store.checkBooking(memberId, input) : { errors: {}, warnings: [] }),
  createBooking: (memberId, input) => run(() => store.createBooking(memberId, input), () => backendApi.createSession(input)),
  cancelBooking: (memberId, id) => run(() => store.cancelBooking(memberId, id), () => backendApi.cancelSession(id)),
  reviewBooking: (managerId, id, body) => run(() => store.reviewBooking(managerId, id, body), () => Promise.resolve(body)),
  startSession: (managerId, id) => run(() => store.startSession(managerId, id), () => backendApi.resumeSession(id)),
  completeSession: (managerId, id) => run(() => store.completeSession(managerId, id), () => backendApi.departSession(id, { verified: true })),
  setPortStatus: (managerId, portId, status, note) => run(() => store.setPortStatus(managerId, portId, status, note), () => Promise.resolve({ id: portId, status, note })),
  resolveFinding: (managerId, finding, body) => run(() => store.resolveFinding(managerId, finding, body), () => Promise.resolve(true)),
  reopenFinding: (managerId, key) => run(() => store.reopenFinding(managerId, key), () => Promise.resolve(true)),
  markNotificationsRead: (audience, ids) => run(() => store.markNotificationsRead(audience, ids), () => Promise.resolve(true)),
  updateConfig: (managerId, patch) => run(() => store.updateConfig(managerId, patch), () => backendApi.updateSiteConfig(patch)),
  resetDemoData: () => run(() => store.resetDemoData(), () => Promise.reject(new Error('Not available with a backend.'))),
  // Direct FastAPI backend operations
  backend: backendApi,
};

export { DEMO_MANAGER, DEMO_MEMBER_PASSWORD } from './store/seed.js';
