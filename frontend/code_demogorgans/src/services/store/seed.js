/* ==========================================================================
   DEMO SEED DATA — everything here is SIMULATED and labelled as such.
   Dates are generated relative to the moment the store is first created so
   the demo always shows "today". Historical sessions carry source:'simulated'
   (their "measured" values are simulated meter readings, never real
   telemetry). A few anomalies are planted deliberately for member
   CS-2026-00104 so the validation and reliability screens can be reviewed.
   ========================================================================== */

import { DEFAULT_CONFIG } from '../../config/rules.js';
import { hashPassword } from '../../utils/sha256.js';
import { assessCharge } from '../../utils/chargingCalculations.js';
import { classifyUrgency } from '../core/urgency.js';
import { estimateCost } from '../core/tariff.js';

export const DEMO_MANAGER = { email: 'manager@chargesync.demo', password: 'Manager@123' };
export const DEMO_MEMBER_PASSWORD = 'Member@123';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatMemberId(year, n) {
  return `CS-${year}-${String(n).padStart(5, '0')}`;
}

export function createSeedState(now = Date.now()) {
  const config = structuredClone(DEFAULT_CONFIG);
  const year = new Date(now).getFullYear();
  const rand = rng(20260412);
  let bookingSeq = 1;
  let sessionSeq = 1;
  const nextBookingId = () => `BK-${String(bookingSeq++).padStart(5, '0')}`;
  const nextSessionId = () => `SES-${String(sessionSeq++).padStart(5, '0')}`;

  const ports = [
    { id: 'CP-01', label: 'Bay 1', maxPowerKw: 7.4, connector: 'Type 2 AC', status: 'online', note: null },
    { id: 'CP-02', label: 'Bay 2', maxPowerKw: 7.4, connector: 'Type 2 AC', status: 'online', note: null },
    { id: 'CP-03', label: 'Bay 3', maxPowerKw: 11, connector: 'Type 2 AC', status: 'online', note: null },
    { id: 'CP-04', label: 'Bay 4', maxPowerKw: 3.3, connector: '15A socket', status: 'online', note: null },
    { id: 'CP-05', label: 'Bay 5', maxPowerKw: 11, connector: 'Type 2 AC', status: 'online', note: null },
    { id: 'CP-06', label: 'Bay 6', maxPowerKw: 7.4, connector: 'Type 2 AC', status: 'fault', note: 'Connector damaged — awaiting technician (demo).' },
  ];

  const people = [
    { n: 101, name: 'Asha Verma', email: 'asha.verma@example.com', model: 'Tata Nexon EV', batteryKwh: 40.5, maxChargeKw: 7.2, sessions: 14, socRange: [25, 55], profile: 'steady' },
    { n: 102, name: 'Rohan Mehta', email: 'rohan.mehta@example.com', model: 'MG ZS EV', batteryKwh: 50.3, maxChargeKw: 7.4, sessions: 16, socRange: [6, 22], profile: 'urgent' },
    { n: 103, name: 'Priya Nair', email: 'priya.nair@example.com', model: 'Tata Tiago EV', batteryKwh: 24, maxChargeKw: 3.3, sessions: 11, socRange: [20, 50], profile: 'steady' },
    { n: 104, name: 'Vikram Singh', email: 'vikram.singh@example.com', model: 'Hyundai Kona Electric', batteryKwh: 39.2, maxChargeKw: 7.2, sessions: 10, socRange: [20, 45], profile: 'anomalous' },
    { n: 105, name: 'Neha Gupta', email: 'neha.gupta@example.com', model: 'Mahindra XUV400', batteryKwh: 39.4, maxChargeKw: 7.2, sessions: 4, socRange: [30, 60], profile: 'new' },
  ];

  const accounts = [
    {
      id: 'acc-mgr-1',
      role: 'manager',
      name: 'Facility Manager',
      email: DEMO_MANAGER.email,
      salt: 'demo-salt-manager',
      passwordHash: hashPassword(DEMO_MANAGER.password, 'demo-salt-manager'),
      facility: 'Green Meadows Residency',
      createdAt: new Date(now - 200 * DAY).toISOString(),
      verified: false,
    },
  ];
  const vehicles = [];
  const bookings = [];
  const sessions = [];

  people.forEach((p, idx) => {
    const memberId = formatMemberId(year, p.n);
    const salt = `demo-salt-${p.n}`;
    accounts.push({
      id: `acc-${p.n}`,
      role: 'ev_user',
      memberId,
      name: p.name,
      email: p.email,
      salt,
      passwordHash: hashPassword(DEMO_MEMBER_PASSWORD, salt),
      createdAt: new Date(now - (150 - idx * 20) * DAY).toISOString(),
      verified: false,
    });
    const vehicle = {
      id: `EV-${String(p.n).slice(-3)}`,
      memberId,
      name: p.model,
      model: p.model,
      registration: `DEMO-${p.n}`,
      batteryKwh: p.batteryKwh,
      maxChargeKw: p.maxChargeKw,
      currentSoc: null,
      registeredAt: new Date(now - (148 - idx * 20) * DAY).toISOString(),
      specChanges: [],
    };
    if (p.profile === 'anomalous') {
      // Registered capacity later changed to a value that does not match the model.
      vehicle.specChanges.push({ field: 'batteryKwh', from: 39.2, to: 64, at: new Date(now - 20 * DAY).toISOString() });
      vehicle.batteryKwh = 64;
    }
    vehicles.push(vehicle);

    // ---- Simulated charging history ----
    for (let i = 0; i < p.sessions; i += 1) {
      const daysAgo = Math.round(2 + (i / p.sessions) * (p.profile === 'new' ? 25 : 150) + rand() * 4);
      const dayStart = new Date(now - daysAgo * DAY);
      dayStart.setHours(0, 0, 0, 0);
      const startHour = p.profile === 'urgent' && rand() < 0.6 ? 7 + Math.floor(rand() * 2) : 18 + Math.floor(rand() * 4);
      const startMs = dayStart.getTime() + startHour * HOUR + (rand() < 0.5 ? 0 : 30 * 60000);
      const battery = p.profile === 'anomalous' ? 39.2 : p.batteryKwh;
      const startSoc = Math.round(p.socRange[0] + rand() * (p.socRange[1] - p.socRange[0]));
      const targetSoc = Math.min(100, Math.round((80 + rand() * 20) / 5) * 5);
      const requestedKw = p.maxChargeKw;
      const allocatedKw = r1(requestedKw * (0.72 + rand() * 0.28));
      const expectedGrid = (battery * (targetSoc - startSoc)) / 100 / config.efficiency;
      const hours = expectedGrid / allocatedKw;
      const endMs = startMs + hours * HOUR;
      const window = p.profile === 'urgent' ? hours + 0.3 + rand() * 0.7 : hours + 2 + rand() * 6;
      const slotEnd = startMs + Math.ceil((window * HOUR) / (30 * 60000)) * 30 * 60000;

      let measuredEnergy = r1(expectedGrid * (0.96 + rand() * 0.08));
      let measuredAvg = r2(allocatedKw * (0.95 + rand() * 0.05));
      let measuredPeak = r2(measuredAvg * (1.02 + rand() * 0.03));
      let endSoc = targetSoc;
      let bookedBattery = battery;
      let requestKw = requestedKw;

      if (p.profile === 'anomalous') {
        if (i === 2) measuredEnergy = 58.4; // impossible for a 39.2 kWh pack
        if (i === 4 || i === 7) measuredPeak = 12.6; // above the 7.4 kW port rating
        if (i === 5) measuredAvg = r2(allocatedKw * 1.32); // drew more than allocated
        if (i >= 8) bookedBattery = 64; // bookings after the spec change
        if (i === 6) requestKw = 11; // above the vehicle's 7.2 kW on-board charger
      }
      if (p.profile === 'urgent' && i === 3) measuredEnergy = r1(expectedGrid * 1.24); // warning-level deviation
      const noTelemetry = p.profile === 'new' && i === 0;

      const bookingId = nextBookingId();
      const sessionId = nextSessionId();
      const assessment = assessCharge({ capacityKwh: bookedBattery, currentSoc: startSoc, targetSoc, departureTime: new Date(slotEnd).toISOString(), stationPowerKw: Math.min(requestKw, 7.4), efficiency: config.efficiency, now: startMs });
      const urgency = classifyUrgency({ currentSoc: startSoc, targetSoc, batteryKwh: bookedBattery, availableHours: assessment.remainingHours, urgencyRatio: assessment.urgencyRatio, feasibility: assessment.feasibility }, config);
      const portId = p.maxChargeKw <= 3.3 ? 'CP-04' : ['CP-01', 'CP-02', 'CP-03', 'CP-05'][i % 4];

      bookings.push({
        id: bookingId,
        memberId,
        vehicleId: vehicle.id,
        name: p.name,
        batteryKwh: bookedBattery,
        vehicleMaxKw: p.maxChargeKw,
        currentSoc: startSoc,
        targetSoc,
        arrivalAt: new Date(startMs - 15 * 60000).toISOString(),
        departureAt: new Date(slotEnd + 30 * 60000).toISOString(),
        chargerLimitKw: requestKw,
        portId,
        slotStart: new Date(startMs).toISOString(),
        slotEnd: new Date(slotEnd).toISOString(),
        status: 'completed',
        createdAt: new Date(startMs - (2 + rand() * 20) * HOUR).toISOString(),
        reviewedAt: new Date(startMs - HOUR).toISOString(),
        reviewedBy: 'Facility Manager',
        managerNote: null,
        urgency,
        sessionId,
        source: 'simulated',
      });

      sessions.push({
        id: sessionId,
        bookingId,
        memberId,
        vehicleId: vehicle.id,
        portId,
        startedAt: new Date(startMs).toISOString(),
        endedAt: new Date(endMs).toISOString(),
        startSoc,
        endSoc,
        targetSoc,
        batteryKwh: bookedBattery,
        requestedKw: requestKw,
        allocatedKw,
        measuredEnergyKwh: noTelemetry ? null : measuredEnergy,
        measuredAvgKw: noTelemetry ? null : measuredAvg,
        measuredPeakKw: noTelemetry ? null : measuredPeak,
        estimatedEnergyKwh: r1(expectedGrid),
        costInr: estimateCost(config.tariff, new Date(startMs).toISOString(), hours, noTelemetry ? expectedGrid : measuredEnergy),
        source: 'simulated',
      });
    }

    // A couple of cancelled / rejected bookings in the history.
    if (idx % 2 === 0) {
      const t = now - (10 + idx * 3) * DAY;
      bookings.push({
        id: nextBookingId(), memberId, vehicleId: vehicle.id, name: p.name, batteryKwh: p.batteryKwh, vehicleMaxKw: p.maxChargeKw,
        currentSoc: 40, targetSoc: 80, arrivalAt: new Date(t).toISOString(), departureAt: new Date(t + 6 * HOUR).toISOString(),
        chargerLimitKw: p.maxChargeKw, portId: 'CP-02', slotStart: new Date(t + HOUR).toISOString(), slotEnd: new Date(t + 4 * HOUR).toISOString(),
        status: idx === 2 ? 'rejected' : 'cancelled', createdAt: new Date(t - DAY).toISOString(), reviewedAt: idx === 2 ? new Date(t - 20 * HOUR).toISOString() : null,
        reviewedBy: idx === 2 ? 'Facility Manager' : null, managerNote: idx === 2 ? 'Site maintenance window (demo).' : null,
        urgency: { points: 0, category: 'normal', factors: [] }, sessionId: null, source: 'simulated',
      });
    }
  });

  // ---- Today's live bookings ----
  const half = 30 * 60000;
  const h0 = Math.floor(now / half) * half;
  const today = [
    { n: 101, portId: 'CP-01', start: h0 - 2 * half, end: h0 + 6 * half, soc: 35, target: 80, limit: 7.2, status: 'active', createdAgoH: 5 },
    { n: 103, portId: 'CP-04', start: h0 - half, end: h0 + 12 * half, soc: 20, target: 90, limit: 3.3, status: 'active', createdAgoH: 4 },
    { n: 105, portId: 'CP-02', start: h0 - 3 * half, end: h0 + 4 * half, soc: 50, target: 70, limit: 3.3, status: 'active', createdAgoH: 6 },
    { n: 102, portId: 'CP-03', start: h0 + 2 * half, end: h0 + 13 * half, soc: 12, target: 80, limit: 7.4, status: 'pending', createdAgoH: 0.6 },
    { n: 104, portId: 'CP-05', start: h0 + 8 * half, end: h0 + 16 * half, soc: 30, target: 90, limit: 7.2, status: 'pending', createdAgoH: 0.3, battery: 64 },
  ];
  const tomorrow7 = new Date(now + DAY);
  tomorrow7.setHours(7, 0, 0, 0);
  today.push({ n: 101, portId: 'CP-02', start: tomorrow7.getTime(), end: tomorrow7.getTime() + 6 * half, soc: 40, target: 85, limit: 7.2, status: 'approved', createdAgoH: 1 });

  today.forEach((t) => {
    const p = people.find((x) => x.n === t.n);
    const memberId = formatMemberId(year, t.n);
    const vehicle = vehicles.find((v) => v.memberId === memberId);
    const battery = t.battery ?? vehicle.batteryKwh;
    const createdAt = now - t.createdAgoH * HOUR;
    const assessment = assessCharge({ capacityKwh: battery, currentSoc: t.soc, targetSoc: t.target, departureTime: new Date(t.end).toISOString(), stationPowerKw: Math.min(t.limit, ports.find((x) => x.id === t.portId).maxPowerKw), efficiency: config.efficiency, now: Math.max(createdAt, t.start) });
    bookings.push({
      id: nextBookingId(),
      memberId,
      vehicleId: vehicle.id,
      name: p.name,
      batteryKwh: battery,
      vehicleMaxKw: vehicle.maxChargeKw,
      currentSoc: t.soc,
      targetSoc: t.target,
      arrivalAt: new Date(t.start - 10 * 60000).toISOString(),
      departureAt: new Date(t.end + half).toISOString(),
      chargerLimitKw: t.limit,
      portId: t.portId,
      slotStart: new Date(t.start).toISOString(),
      slotEnd: new Date(t.end).toISOString(),
      status: t.status,
      createdAt: new Date(createdAt).toISOString(),
      reviewedAt: t.status === 'pending' ? null : new Date(createdAt + 20 * 60000).toISOString(),
      reviewedBy: t.status === 'pending' ? null : 'Facility Manager',
      managerNote: null,
      startedAt: t.status === 'active' ? new Date(t.start).toISOString() : null,
      urgency: classifyUrgency({ currentSoc: t.soc, targetSoc: t.target, batteryKwh: battery, availableHours: assessment.remainingHours, urgencyRatio: assessment.urgencyRatio, feasibility: assessment.feasibility }, config),
      sessionId: null,
      source: 'simulated',
      // Simulated progress for sessions already running when the demo starts.
      ...(t.status === 'active'
        ? (() => {
            const kw = Math.min(t.limit, ports.find((x) => x.id === t.portId).maxPowerKw);
            const required = (battery * (t.target - t.soc)) / 100 / config.efficiency;
            return { allocKwSum: kw, allocSamples: 1, lastAllocatedKw: kw, deliveredGridKwh: r2(Math.min(required, (kw * (now - t.start)) / HOUR)), accruedAt: new Date(now).toISOString() };
          })()
        : { allocKwSum: 0, allocSamples: 0 }),
    });
  });

  const pendingToday = bookings.filter((b) => b.status === 'pending');
  const notifications = pendingToday.map((b, i) => ({
    id: `NTF-${String(i + 1).padStart(5, '0')}`,
    audience: 'manager',
    type: 'new_booking',
    bookingId: b.id,
    memberId: b.memberId,
    title: `New booking ${b.id}`,
    body: `${b.name} (${b.memberId}) requested ${b.portId}.`,
    at: b.createdAt,
    read: false,
  }));
  notifications.push({
    id: 'NTF-00010', audience: 'manager', type: 'port_fault', bookingId: null, memberId: null,
    title: 'CP-06 reported unavailable', body: 'Connector damaged — awaiting technician (demo).', at: new Date(now - 3 * HOUR).toISOString(), read: true,
  });

  const audit = [
    { id: 'AUD-00001', at: new Date(now - 3 * HOUR).toISOString(), actor: 'Facility Manager', action: 'Port status change', target: 'CP-06', before: { status: 'online' }, after: { status: 'fault' }, outcome: 'success' },
  ];

  return {
    version: 1,
    rev: 1,
    createdAt: new Date(now).toISOString(),
    seq: { member: 125, booking: bookingSeq, session: sessionSeq, notification: 11, audit: 2, vehicle: 200 },
    config,
    ports,
    accounts,
    vehicles,
    bookings,
    sessions,
    notifications,
    audit,
    resolutions: {},
  };
}
