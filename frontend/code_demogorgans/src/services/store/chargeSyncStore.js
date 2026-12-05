/* ==========================================================================
   ChargeSync shared demo store — the single data model behind BOTH the
   manager and the EV-user dashboards when no backend is configured.

   • Persisted in localStorage, so it survives reloads and logins.
   • Synchronised across browser tabs (BroadcastChannel + storage event), so a
     booking made in a member tab appears in a manager tab without a reload.
   • Every mutation re-reads the latest saved state first (read-modify-write)
     so two tabs do not overwrite each other's changes.
   • Mutations enforce what a backend would: validation, ownership, role,
     double-booking prevention. They throw ApiError like the HTTP client.

   This is NOT a security boundary — anything in the browser can be edited.
   In production the backend must own accounts, authorization and data.
   ========================================================================== */

import { ApiError } from '../api.js';
import { createSeedState, formatMemberId } from './seed.js';
import { withDefaults, setPath } from '../../config/rules.js';
import { hashPassword, randomSalt } from '../../utils/sha256.js';
import { runScheduler, assessBooking } from '../core/scheduler.js';
import { findAvailableSlots, isPortBusy, RESERVING_STATUSES, overlaps } from '../core/slots.js';
import { classifyUrgency } from '../core/urgency.js';
import { hardLimitErrors, advisoryWarnings } from '../core/validation.js';
import { estimateCost } from '../core/tariff.js';
import telemetry from '../hardware/telemetryAdapter.js';

const STORAGE_KEY = 'chargesync.store.v1';
const CHANNEL = 'chargesync-sync';
const HOUR = 3600000;
const r1 = (v) => Math.round(v * 10) / 10;

const hasWindow = typeof window !== 'undefined';
let memoryFallback = null; // used when localStorage is unavailable (private mode, tests)
let cache = null;
const listeners = new Set();
let channel = null;

/* ----------------------------- persistence ------------------------------ */

function readRaw() {
  try {
    const raw = hasWindow ? window.localStorage.getItem(STORAGE_KEY) : null;
    if (raw) return JSON.parse(raw);
  } catch {
    /* corrupted or unavailable */
  }
  return memoryFallback ? structuredClone(memoryFallback) : null;
}

function writeRaw(state) {
  memoryFallback = structuredClone(state);
  try {
    if (hasWindow) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or unavailable — state lives in memory for this tab */
  }
}

function normalise(state) {
  state.config = withDefaults(state.config);
  return state;
}

function load() {
  const saved = readRaw();
  if (saved && saved.version === 1) return normalise(saved);
  const fresh = createSeedState();
  writeRaw(fresh);
  return fresh;
}

function emit() {
  listeners.forEach((fn) => {
    try {
      fn(cache);
    } catch {
      /* a listener error must not break the store */
    }
  });
}

function ensureSync() {
  if (!hasWindow || channel !== null) return;
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => {
      cache = load();
      emit();
    };
  } catch {
    channel = false;
  }
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      cache = load();
      emit();
    }
  });
}

export function getState() {
  ensureSync();
  if (!cache) cache = load();
  return cache;
}

export function subscribe(fn) {
  ensureSync();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Read the latest saved state, apply `mutator`, save, notify this and other tabs. */
function mutate(mutator) {
  const draft = load();
  const result = mutator(draft);
  draft.rev = (draft.rev || 0) + 1;
  writeRaw(draft);
  cache = draft;
  emit();
  try {
    if (channel) channel.postMessage({ rev: draft.rev });
  } catch {
    /* ignore */
  }
  return result;
}

export function resetDemoData() {
  const fresh = createSeedState();
  writeRaw(fresh);
  cache = fresh;
  emit();
  try {
    if (channel) channel.postMessage({ rev: fresh.rev });
  } catch {
    /* ignore */
  }
  return true;
}

/* ------------------------------- helpers -------------------------------- */

const err = (message, status = 422, code = 'validation', details = null) => new ApiError(message, { status, code, details });
const nextId = (state, kind, prefix, pad = 5) => {
  const n = state.seq[kind]++;
  return `${prefix}-${String(n).padStart(pad, '0')}`;
};
const nowIso = () => new Date().toISOString();
const publicAccount = (a) => {
  if (!a) return null;
  const { passwordHash, salt, ...rest } = a;
  return rest;
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function passwordProblems(pw) {
  const p = String(pw || '');
  const problems = [];
  if (p.length < 8) problems.push('at least 8 characters');
  if (!/[A-Za-z]/.test(p)) problems.push('a letter');
  if (!/\d/.test(p)) problems.push('a number');
  return problems;
}

function addAudit(state, actor, action, target, before, after, outcome = 'success') {
  state.audit.unshift({ id: nextId(state, 'audit', 'AUD'), at: nowIso(), actor, action, target, before, after, outcome });
  if (state.audit.length > 500) state.audit.length = 500;
}

function notify(state, n) {
  state.notifications.unshift({ id: nextId(state, 'notification', 'NTF'), at: nowIso(), read: false, ...n });
  if (state.notifications.length > 300) state.notifications.length = 300;
}

function requireManager(state, accountId) {
  const acc = state.accounts.find((a) => a.id === accountId);
  if (!acc || acc.role !== 'manager') throw err('Only managers can do this.', 403, 'forbidden');
  return acc;
}

function requireMember(state, memberId) {
  const acc = state.accounts.find((a) => a.role === 'ev_user' && a.memberId === memberId);
  if (!acc) throw err('Member account not found.', 404, 'not_found');
  return acc;
}

export const currentBuildingLoad = (now = Date.now()) => telemetry.readBuildingLoad(now);

export function schedulerFor(state, now = Date.now()) {
  const reading = currentBuildingLoad(now);
  return runScheduler(state, { now, buildingKw: reading.kw });
}

/* ------------------------------- accounts ------------------------------- */

export function registerMember({ name, email, password, confirmPassword }) {
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const errors = {};
  if (cleanName.length < 2) errors.name = 'Enter your full name.';
  if (!EMAIL_RE.test(cleanEmail)) errors.email = 'Enter a valid email address.';
  const problems = passwordProblems(password);
  if (problems.length) errors.password = `Password needs ${problems.join(', ')}.`;
  if (confirmPassword !== undefined && confirmPassword !== password) errors.confirmPassword = 'Passwords do not match.';
  if (Object.keys(errors).length) throw err('Please fix the highlighted fields.', 422, 'validation', errors);

  return mutate((state) => {
    if (state.accounts.some((a) => a.email.toLowerCase() === cleanEmail)) {
      throw err('An account with this email already exists. Use member login instead.', 409, 'conflict', { email: 'This email is already registered.' });
    }
    const year = new Date().getFullYear();
    let memberId;
    do {
      memberId = formatMemberId(year, state.seq.member++);
    } while (state.accounts.some((a) => a.memberId === memberId));
    const salt = randomSalt();
    const account = {
      id: `acc-${memberId}`,
      role: 'ev_user',
      memberId,
      name: cleanName,
      email: cleanEmail,
      salt,
      passwordHash: hashPassword(password, salt),
      createdAt: nowIso(),
      verified: false, // no email verification in demo mode
    };
    state.accounts.push(account);
    notify(state, { audience: 'manager', type: 'new_member', memberId, title: `New member ${memberId}`, body: `${cleanName} created an account (unverified demo account).` });
    addAudit(state, cleanName, 'Member registration', memberId, null, { email: cleanEmail });
    return publicAccount(account);
  });
}

export function loginMember({ memberId, email, password }) {
  const state = load();
  const id = String(memberId || '').trim().toUpperCase();
  if (!/^CS-\d{4}-\d{5}$/.test(id)) throw err('Member ID format is CS-YYYY-NNNNN (for example CS-2026-00125).', 422, 'validation', { memberId: 'Invalid Member ID format.' });
  const acc = state.accounts.find((a) => a.role === 'ev_user' && a.memberId === id);
  if (!acc) throw err('No member is registered with this Member ID.', 404, 'not_found', { memberId: 'Member ID not found.' });
  if (acc.email.toLowerCase() !== String(email || '').trim().toLowerCase() || acc.passwordHash !== hashPassword(password || '', acc.salt)) {
    throw err('The email or password does not match this Member ID.', 401, 'unauthenticated');
  }
  return publicAccount(acc);
}

export function loginManager({ email, password }) {
  const state = load();
  const acc = state.accounts.find((a) => a.email.toLowerCase() === String(email || '').trim().toLowerCase());
  if (!acc || acc.passwordHash !== hashPassword(password || '', acc.salt)) throw err('Incorrect email or password.', 401, 'unauthenticated');
  if (acc.role !== 'manager') throw err('This account is not authorised for manager access. EV members should use Member Login.', 403, 'forbidden');
  return publicAccount(acc);
}

export function getAccount(accountId) {
  return publicAccount(getState().accounts.find((a) => a.id === accountId));
}

export function updateProfile(accountId, { name, email }) {
  return mutate((state) => {
    const acc = state.accounts.find((a) => a.id === accountId);
    if (!acc) throw err('Account not found.', 404, 'not_found');
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const errors = {};
    if (cleanName.length < 2) errors.name = 'Enter your full name.';
    if (!EMAIL_RE.test(cleanEmail)) errors.email = 'Enter a valid email address.';
    else if (state.accounts.some((a) => a.id !== accountId && a.email.toLowerCase() === cleanEmail)) errors.email = 'This email is used by another account.';
    if (Object.keys(errors).length) throw err('Please fix the highlighted fields.', 422, 'validation', errors);
    const before = { name: acc.name, email: acc.email };
    acc.name = cleanName;
    acc.email = cleanEmail;
    addAudit(state, cleanName, 'Profile update', acc.memberId || acc.id, before, { name: cleanName, email: cleanEmail });
    return publicAccount(acc);
  });
}

export function changePassword(accountId, { current, next, confirm }) {
  return mutate((state) => {
    const acc = state.accounts.find((a) => a.id === accountId);
    if (!acc) throw err('Account not found.', 404, 'not_found');
    if (acc.passwordHash !== hashPassword(current || '', acc.salt)) throw err('Current password is incorrect.', 422, 'validation', { current: 'Incorrect password.' });
    const problems = passwordProblems(next);
    if (problems.length) throw err(`New password needs ${problems.join(', ')}.`, 422, 'validation', { next: `Needs ${problems.join(', ')}.` });
    if (confirm !== next) throw err('Passwords do not match.', 422, 'validation', { confirm: 'Passwords do not match.' });
    acc.salt = randomSalt();
    acc.passwordHash = hashPassword(next, acc.salt);
    addAudit(state, acc.name, 'Password change', acc.memberId || acc.id, null, null);
    return true;
  });
}

/* ------------------------------- vehicles ------------------------------- */

export function saveVehicle(memberId, data) {
  return mutate((state) => {
    requireMember(state, memberId);
    const cfg = state.config;
    const errors = {};
    const battery = Number(data.batteryKwh);
    const maxKw = Number(data.maxChargeKw);
    const name = String(data.name || '').trim();
    if (name.length < 2) errors.name = 'Enter the vehicle name or model.';
    if (!(battery >= cfg.hardLimits.minBatteryKwh && battery <= cfg.hardLimits.maxBatteryKwh)) errors.batteryKwh = `Enter a capacity between ${cfg.hardLimits.minBatteryKwh} and ${cfg.hardLimits.maxBatteryKwh} kWh.`;
    if (!(maxKw > 0 && maxKw <= cfg.hardLimits.maxChargerKw)) errors.maxChargeKw = `Enter a charging limit between 0 and ${cfg.hardLimits.maxChargerKw} kW.`;
    const soc = data.currentSoc === '' || data.currentSoc == null ? null : Number(data.currentSoc);
    if (soc != null && !(soc >= 0 && soc <= 100)) errors.currentSoc = 'SOC must be between 0 and 100%.';
    if (Object.keys(errors).length) throw err('Please fix the highlighted fields.', 422, 'validation', errors);

    let vehicle = data.id ? state.vehicles.find((v) => v.id === data.id) : null;
    if (data.id && (!vehicle || vehicle.memberId !== memberId)) throw err('Vehicle not found.', 404, 'not_found');
    if (vehicle) {
      const changes = [];
      if (vehicle.batteryKwh !== battery) changes.push({ field: 'batteryKwh', from: vehicle.batteryKwh, to: battery, at: nowIso() });
      if (vehicle.maxChargeKw !== maxKw) changes.push({ field: 'maxChargeKw', from: vehicle.maxChargeKw, to: maxKw, at: nowIso() });
      vehicle.specChanges = [...(vehicle.specChanges || []), ...changes];
      Object.assign(vehicle, { name, model: name, registration: String(data.registration || '').trim(), batteryKwh: battery, maxChargeKw: maxKw, currentSoc: soc });
      if (changes.length) addAudit(state, memberId, 'Vehicle specification change', vehicle.id, Object.fromEntries(changes.map((c) => [c.field, c.from])), Object.fromEntries(changes.map((c) => [c.field, c.to])));
    } else {
      vehicle = { id: nextId(state, 'vehicle', 'EV', 3), memberId, name, model: name, registration: String(data.registration || '').trim(), batteryKwh: battery, maxChargeKw: maxKw, currentSoc: soc, registeredAt: nowIso(), specChanges: [] };
      state.vehicles.push(vehicle);
      addAudit(state, memberId, 'Vehicle registered', vehicle.id, null, { batteryKwh: battery, maxChargeKw: maxKw });
    }
    return structuredClone(vehicle);
  });
}

/* ------------------------------- bookings ------------------------------- */

export function availableSlotsFor(input, ignoreBookingId = null) {
  const state = getState();
  return findAvailableSlots(state, { ...input, ignoreBookingId });
}

/** Validate a booking request without saving it. Returns { errors, warnings }. */
export function checkBooking(memberId, input, state = getState()) {
  const vehicle = state.vehicles.find((v) => v.id === input.vehicleId && v.memberId === memberId) || null;
  const port = state.ports.find((p) => p.id === input.portId) || null;
  const errors = hardLimitErrors(input, { vehicle, port, config: state.config });
  const arrival = new Date(input.arrivalAt).getTime();
  const departure = new Date(input.departureAt).getTime();
  const now = Date.now();
  if (!Number.isFinite(arrival)) errors.arrivalAt = 'Enter your arrival date and time.';
  else if (arrival < now - 15 * 60000) errors.arrivalAt = 'Arrival time cannot be in the past.';
  else if (arrival > now + state.config.bookingHorizonDays * 24 * HOUR) errors.arrivalAt = `Bookings can be made up to ${state.config.bookingHorizonDays} days ahead.`;
  if (!Number.isFinite(departure)) errors.departureAt = 'Enter your departure date and time.';
  else if (Number.isFinite(arrival) && departure <= arrival) errors.departureAt = 'Departure must be later than arrival.';
  if (!input.vehicleId) errors.vehicleId = 'Select your registered vehicle.';
  else if (!vehicle) errors.vehicleId = 'Vehicle not found on your account.';
  return { errors, warnings: advisoryWarnings(input, { vehicle, config: state.config }) };
}

export function createBooking(memberId, input) {
  return mutate((state) => {
    const account = requireMember(state, memberId);
    const { errors } = checkBooking(memberId, input, state);
    const start = new Date(input.slotStart).getTime();
    const end = new Date(input.slotEnd).getTime();
    if (!input.portId || !Number.isFinite(start) || !Number.isFinite(end)) errors.slot = 'Select an available charging slot.';
    if (Object.keys(errors).length) throw err('Please fix the highlighted fields.', 422, 'validation', errors);

    const port = state.ports.find((p) => p.id === input.portId);
    if (!port || port.status === 'fault') throw err('This charging port is unavailable. Pick another slot.', 409, 'conflict', { slot: 'Port unavailable.' });
    if (start < new Date(input.arrivalAt).getTime() - 60000 || end > new Date(input.departureAt).getTime() + 60000) {
      throw err('The slot must fall between your arrival and departure times.', 422, 'validation', { slot: 'Slot outside your arrival/departure window.' });
    }
    if (isPortBusy(state.bookings, port.id, start, end)) {
      throw err('That slot was just booked by someone else. Please choose another slot.', 409, 'conflict', { slot: 'Slot no longer available.' });
    }
    const ownOverlap = state.bookings.some((b) => b.memberId === memberId && RESERVING_STATUSES.includes(b.status) && overlaps(start, end, new Date(b.slotStart).getTime(), new Date(b.slotEnd).getTime()));
    if (ownOverlap) throw err('You already have a booking that overlaps this time. Cancel it first or pick another time.', 409, 'conflict', { slot: 'Duplicate booking.' });

    const vehicle = state.vehicles.find((v) => v.id === input.vehicleId);
    const draft = {
      id: nextId(state, 'booking', 'BK'),
      memberId,
      vehicleId: vehicle.id,
      name: account.name,
      batteryKwh: Number(input.batteryKwh),
      vehicleMaxKw: vehicle.maxChargeKw,
      currentSoc: Number(input.currentSoc),
      targetSoc: Number(input.targetSoc),
      arrivalAt: new Date(input.arrivalAt).toISOString(),
      departureAt: new Date(input.departureAt).toISOString(),
      chargerLimitKw: Number(input.chargerLimitKw),
      portId: port.id,
      slotStart: new Date(start).toISOString(),
      slotEnd: new Date(end).toISOString(),
      status: 'pending',
      createdAt: nowIso(),
      reviewedAt: null,
      reviewedBy: null,
      managerNote: null,
      startedAt: null,
      sessionId: null,
      source: 'app',
      allocKwSum: 0,
      allocSamples: 0,
    };
    const assessment = assessBooking(draft, { port, vehicle, config: state.config, now: Date.now() });
    draft.urgency = classifyUrgency({ currentSoc: draft.currentSoc, targetSoc: draft.targetSoc, batteryKwh: draft.batteryKwh, availableHours: assessment.remainingHours, urgencyRatio: assessment.urgencyRatio, feasibility: assessment.feasibility }, state.config);
    draft.requiredEnergyKwh = assessment.requiredBatteryKwh;
    draft.estimate = { gridKwh: assessment.requiredGridKwh, hours: assessment.estimatedHours, feasibility: assessment.feasibility, achievableSoc: assessment.achievableSoc, costInr: estimateCost(state.config.tariff, draft.slotStart, assessment.estimatedHours || 0, assessment.requiredGridKwh) };
    state.bookings.push(draft);

    notify(state, {
      audience: 'manager',
      type: 'new_booking',
      bookingId: draft.id,
      memberId,
      title: `New booking ${draft.id}`,
      body: `${account.name} (${memberId}) booked ${port.id} ${new Date(start).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.`,
    });
    addAudit(state, `${account.name} (${memberId})`, 'Booking created', draft.id, null, { portId: port.id, slotStart: draft.slotStart, slotEnd: draft.slotEnd, status: 'pending' });
    return structuredClone(draft);
  });
}

export function cancelBooking(memberId, bookingId) {
  return mutate((state) => {
    const b = state.bookings.find((x) => x.id === bookingId);
    if (!b || b.memberId !== memberId) throw err('Booking not found.', 404, 'not_found');
    if (!['pending', 'approved'].includes(b.status) || new Date(b.slotStart).getTime() <= Date.now()) {
      throw err('Only upcoming bookings that have not started can be cancelled.', 409, 'conflict');
    }
    const before = b.status;
    b.status = 'cancelled';
    b.cancelledAt = nowIso();
    notify(state, { audience: 'manager', type: 'booking_cancelled', bookingId, memberId, title: `Booking ${bookingId} cancelled`, body: `${b.name} (${memberId}) cancelled ${b.portId}. The slot is free again.` });
    addAudit(state, `${b.name} (${memberId})`, 'Booking cancelled', bookingId, { status: before }, { status: 'cancelled' });
    return structuredClone(b);
  });
}

export function reviewBooking(managerAccountId, bookingId, { decision, note }) {
  return mutate((state) => {
    const mgr = requireManager(state, managerAccountId);
    const b = state.bookings.find((x) => x.id === bookingId);
    if (!b) throw err('Booking not found.', 404, 'not_found');
    if (b.status !== 'pending') throw err(`Only pending bookings can be reviewed (this one is ${b.status}).`, 409, 'conflict');
    if (!['approved', 'rejected'].includes(decision)) throw err('Invalid decision.');
    if (decision === 'rejected' && !String(note || '').trim()) throw err('Give a reason so the member understands the decision.', 422, 'validation', { note: 'A reason is required when rejecting.' });
    b.status = decision;
    b.reviewedAt = nowIso();
    b.reviewedBy = mgr.name;
    b.managerNote = String(note || '').trim() || null;
    state.notifications.forEach((n) => {
      if (n.audience === 'manager' && n.bookingId === bookingId && n.type === 'new_booking') n.read = true;
    });
    notify(state, {
      audience: b.memberId,
      type: `booking_${decision}`,
      bookingId,
      memberId: b.memberId,
      title: `Booking ${bookingId} ${decision === 'approved' ? 'approved' : 'rejected'}`,
      body: decision === 'approved'
        ? `Your slot on ${b.portId} is confirmed. Power is allocated by the scheduler when charging starts.`
        : `Reason: ${b.managerNote}`,
    });
    addAudit(state, mgr.name, 'Booking decision', bookingId, { status: 'pending' }, { status: decision, note: b.managerNote });
    applyLifecycle(state, Date.now());
    return structuredClone(b);
  });
}

/** Manager starts an approved booking now (e.g. vehicle plugged in early). */
export function startSession(managerAccountId, bookingId) {
  return mutate((state) => {
    const mgr = requireManager(state, managerAccountId);
    const b = state.bookings.find((x) => x.id === bookingId);
    if (!b) throw err('Booking not found.', 404, 'not_found');
    if (b.status !== 'approved') throw err('Only approved bookings can be started.', 409, 'conflict');
    const now = Date.now();
    const end = new Date(b.slotEnd).getTime();
    if (end <= now) throw err('This slot has already ended.', 409, 'conflict');
    if (new Date(b.slotStart).getTime() - now > HOUR) throw err('Charging can be started at most 1 hour before the booked slot.', 409, 'conflict');
    if (isPortBusy(state.bookings.filter((x) => x.status === 'active'), b.portId, now, end, b.id)) throw err('The port is still in use by another session.', 409, 'conflict');
    const port = state.ports.find((p) => p.id === b.portId);
    if (port?.status === 'fault') throw err('The port is marked as faulty.', 409, 'conflict');
    b.slotStart = new Date(Math.min(now, new Date(b.slotStart).getTime())).toISOString();
    b.status = 'active';
    b.startedAt = nowIso();
    notify(state, { audience: b.memberId, type: 'session_started', bookingId, memberId: b.memberId, title: `Charging started on ${b.portId}`, body: 'The scheduler is allocating power to your session.' });
    addAudit(state, mgr.name, 'Session started', bookingId, { status: 'approved' }, { status: 'active' });
    return structuredClone(b);
  });
}

function completeBooking(state, b, endMs, actor) {
  const port = state.ports.find((p) => p.id === b.portId);
  const startMs = new Date(b.startedAt || b.slotStart).getTime();
  const hours = Math.max(0, (endMs - startMs) / HOUR);
  accrue(b, endMs);
  const avgAlloc = b.allocSamples > 0 ? b.allocKwSum / b.allocSamples : 0;
  const requiredGrid = (b.batteryKwh * (b.targetSoc - b.currentSoc)) / 100 / state.config.efficiency;
  const estGrid = r1(Math.min(requiredGrid, b.deliveredGridKwh || 0));
  const endSoc = Math.min(b.targetSoc, Math.round(b.currentSoc + ((estGrid * state.config.efficiency) / b.batteryKwh) * 100));
  const session = {
    id: nextId(state, 'session', 'SES'),
    bookingId: b.id,
    memberId: b.memberId,
    vehicleId: b.vehicleId,
    portId: b.portId,
    startedAt: new Date(startMs).toISOString(),
    endedAt: new Date(endMs).toISOString(),
    startSoc: b.currentSoc,
    endSoc,
    targetSoc: b.targetSoc,
    batteryKwh: b.batteryKwh,
    requestedKw: b.chargerLimitKw,
    allocatedKw: r1(avgAlloc),
    // No hardware telemetry is connected: measured values stay empty and the
    // energy is a schedule-based estimate.
    measuredEnergyKwh: null,
    measuredAvgKw: null,
    measuredPeakKw: null,
    estimatedEnergyKwh: estGrid,
    costInr: estimateCost(state.config.tariff, new Date(startMs).toISOString(), hours, estGrid),
    source: 'estimated',
    portMaxKw: port?.maxPowerKw ?? null,
  };
  state.sessions.push(session);
  b.status = 'completed';
  b.sessionId = session.id;
  b.completedAt = new Date(endMs).toISOString();
  notify(state, { audience: b.memberId, type: 'session_completed', bookingId: b.id, memberId: b.memberId, title: `Charging completed (${b.id})`, body: `About ${estGrid} kWh delivered (estimate — no meter telemetry connected).` });
  addAudit(state, actor, 'Session completed', b.id, { status: 'active' }, { status: 'completed', sessionId: session.id, estimatedEnergyKwh: estGrid });
  return session;
}

export function completeSession(managerAccountId, bookingId) {
  return mutate((state) => {
    const mgr = requireManager(state, managerAccountId);
    const b = state.bookings.find((x) => x.id === bookingId);
    if (!b || b.status !== 'active') throw err('Only active sessions can be completed.', 409, 'conflict');
    sampleAllocations(state, Date.now(), true);
    return structuredClone(completeBooking(state, b, Date.now(), mgr.name));
  });
}

/* ------------------------------- ports ---------------------------------- */

export function setPortStatus(managerAccountId, portId, status, note) {
  return mutate((state) => {
    const mgr = requireManager(state, managerAccountId);
    const port = state.ports.find((p) => p.id === portId);
    if (!port) throw err('Port not found.', 404, 'not_found');
    if (!['online', 'fault'].includes(status)) throw err('Invalid status.');
    const before = port.status;
    port.status = status;
    port.note = status === 'fault' ? String(note || 'Marked unavailable by manager.').trim() : null;
    notify(state, { audience: 'manager', type: 'port_status', title: `${portId} ${status === 'fault' ? 'marked unavailable' : 'back online'}`, body: port.note || 'Port available for bookings.' });
    addAudit(state, mgr.name, 'Port status change', portId, { status: before }, { status, note: port.note });
    return structuredClone(port);
  });
}

/* ---------------------------- validation review -------------------------- */

export function resolveFinding(managerAccountId, finding, { outcome, note }) {
  return mutate((state) => {
    const mgr = requireManager(state, managerAccountId);
    if (!['verified', 'confirmed'].includes(outcome)) throw err('Choose a review outcome.');
    state.resolutions[finding.key] = { outcome, note: String(note || '').trim() || null, by: mgr.name, at: nowIso(), memberId: finding.memberId, parameter: finding.parameter, recordId: finding.recordId, status: finding.status };
    addAudit(state, mgr.name, 'Validation review', `${finding.memberId} · ${finding.recordId}`, { status: finding.status, parameter: finding.parameter }, { outcome: outcome === 'verified' ? 'Verified — data correct' : 'Issue confirmed', note: note || null });
    return true;
  });
}

export function reopenFinding(managerAccountId, key) {
  return mutate((state) => {
    const mgr = requireManager(state, managerAccountId);
    const res = state.resolutions[key];
    delete state.resolutions[key];
    addAudit(state, mgr.name, 'Validation review reopened', res ? `${res.memberId} · ${res.recordId}` : key, res, null);
    return true;
  });
}

/* ----------------------------- notifications ---------------------------- */

export function markNotificationsRead(audience, ids = null) {
  return mutate((state) => {
    state.notifications.forEach((n) => {
      if (n.audience === audience && (!ids || ids.includes(n.id))) n.read = true;
    });
    return true;
  });
}

/* -------------------------------- config -------------------------------- */

export function updateConfig(managerAccountId, patch) {
  return mutate((state) => {
    const mgr = requireManager(state, managerAccountId);
    let cfg = state.config;
    const before = {};
    Object.entries(patch).forEach(([path, value]) => {
      before[path] = path.split('.').reduce((o, k) => o?.[k], cfg);
      cfg = setPath(cfg, path, value);
    });
    if (!(cfg.reserveKw < cfg.siteLimitKw)) throw err('Reserve must be lower than the site limit.');
    if (!(cfg.reliability.moderateThreshold < cfg.reliability.highThreshold)) throw err('The moderate band must start below the high band.');
    if (!(cfg.urgency.moderatePoints < cfg.urgency.highPoints)) throw err('Moderate-urgency points must be lower than high-urgency points.');
    if (!(cfg.validation.energyWarnPct < cfg.validation.energyFlagPct)) throw err('The energy warning level must be below the flag level.');
    state.config = cfg;
    addAudit(state, mgr.name, 'Rules updated', 'Configuration', before, patch);
    return structuredClone(cfg);
  });
}

/* ------------------------------ lifecycle ------------------------------- */

/**
 * Accrue the energy an active session received since the last sample, using
 * the power the scheduler allocated for that interval. ESTIMATE only.
 */
function accrue(b, now) {
  const from = new Date(b.accruedAt || b.startedAt || b.slotStart).getTime();
  const dtH = Math.max(0, (now - from) / HOUR);
  const requiredGrid = (b.batteryKwh * (b.targetSoc - b.currentSoc)) / 100 / ((cache && cache.config.efficiency) || 0.92);
  b.deliveredGridKwh = Math.min(requiredGrid, (b.deliveredGridKwh || 0) + (b.lastAllocatedKw || 0) * dtH);
  b.accruedAt = new Date(now).toISOString();
}

/** Record the scheduler's allocation for active sessions (at most once a minute). */
function sampleAllocations(state, now, force = false) {
  const active = state.bookings.filter((b) => b.status === 'active');
  if (!active.length) return false;
  const last = state.lastSampleAt ? new Date(state.lastSampleAt).getTime() : 0;
  if (!force && now - last < 60000) return false;
  active.forEach((b) => accrue(b, now));
  const sched = schedulerFor(state, now);
  active.forEach((b) => {
    const r = sched.byBooking.get(b.id);
    b.allocKwSum = (b.allocKwSum || 0) + (r?.allocatedKw || 0);
    b.allocSamples = (b.allocSamples || 0) + 1;
    b.lastAllocatedKw = r?.allocatedKw ?? 0;
  });
  state.lastSampleAt = new Date(now).toISOString();
  return true;
}

/** Time-based transitions. Returns true when something changed. */
function applyLifecycle(state, now) {
  let changed = false;
  state.bookings.forEach((b) => {
    const start = new Date(b.slotStart).getTime();
    const end = new Date(b.slotEnd).getTime();
    if (b.status === 'approved' && now >= start && now < end) {
      const port = state.ports.find((p) => p.id === b.portId);
      if (port?.status !== 'fault') {
        b.status = 'active';
        b.startedAt = b.startedAt || new Date(start).toISOString();
        notify(state, { audience: b.memberId, type: 'session_started', bookingId: b.id, memberId: b.memberId, title: `Charging window started on ${b.portId}`, body: 'Power is allocated by the scheduler while your slot runs.' });
        changed = true;
      }
    }
    if (b.status === 'approved' && now >= end) {
      b.status = 'expired';
      changed = true;
    }
    if (b.status === 'pending' && now >= end) {
      b.status = 'expired';
      notify(state, { audience: b.memberId, type: 'booking_expired', bookingId: b.id, memberId: b.memberId, title: `Booking ${b.id} expired`, body: 'The slot ended before the booking was reviewed.' });
      changed = true;
    }
  });
  state.bookings.forEach((b) => {
    if (b.status === 'active' && now >= new Date(b.slotEnd).getTime()) {
      completeBooking(state, b, new Date(b.slotEnd).getTime(), 'Scheduler (slot ended)');
      changed = true;
    }
  });
  return changed;
}

/** Called periodically by the UI. Writes only when the state actually changes. */
export function tick(now = Date.now()) {
  const current = load();
  const probe = structuredClone(current);
  const lifecycle = applyLifecycle(probe, now);
  const sampled = sampleAllocations(probe, now);
  if (lifecycle || sampled) {
    mutate((state) => {
      applyLifecycle(state, now);
      sampleAllocations(state, now);
    });
    return true;
  }
  return false;
}
