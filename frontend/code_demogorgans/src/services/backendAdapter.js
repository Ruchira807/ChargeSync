/* ==========================================================================
   Backend Adapter for ChargeSync FastAPI (/api/v1/*)
   Bridges real FastAPI responses into the existing React dashboard views
   without running any client-side mock scheduling math.
   ========================================================================== */

import { api, ENDPOINTS } from './api.js';
import { DEFAULT_CONFIG } from '../config/rules.js';

const enc = encodeURIComponent;
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const LIVE_STATUSES = ['queued', 'charging', 'paused', 'active'];
const DEFAULT_CHARGERS = ['CH-01', 'CH-02', 'CH-03', 'CH-04', 'CH-05', 'CH-06'];

/* ------------------------------ HTTP calls ------------------------------- */

export const backendApi = {
  getHealth: (opts) => api.get(ENDPOINTS.health, opts),
  getStrategies: (opts) => api.get(ENDPOINTS.strategies, opts),
  getSiteConfig: (opts) => api.get(ENDPOINTS.siteConfig, opts),
  updateSiteConfig: (payload) => api.put(ENDPOINTS.siteConfig, payload),
  listUsers: (opts) => api.get(ENDPOINTS.users, opts),
  createUser: (payload) => api.post(ENDPOINTS.users, payload),
  getUser: (userCode, opts) => api.get(`${ENDPOINTS.users}/${enc(userCode)}`, opts),
  listSessions: (status, opts) =>
    api.get(ENDPOINTS.sessions, { ...opts, params: status ? { status } : undefined }),
  createSession: (payload) => api.post(ENDPOINTS.sessions, payload),
  getSession: (id, opts) => api.get(`${ENDPOINTS.sessions}/${enc(id)}`, opts),
  pauseSession: (id) => api.post(`${ENDPOINTS.sessions}/${enc(id)}/pause`, {}),
  resumeSession: (id) => api.post(`${ENDPOINTS.sessions}/${enc(id)}/resume`, {}),
  reviseDeadline: (id, payload) => api.patch(`${ENDPOINTS.sessions}/${enc(id)}/deadline`, payload),
  departSession: (id, payload) => api.post(`${ENDPOINTS.sessions}/${enc(id)}/depart`, payload || {}),
  cancelSession: (id) => api.post(`${ENDPOINTS.sessions}/${enc(id)}/cancel`, {}),
  runScheduleTick: (payload) => api.post(ENDPOINTS.scheduleTick, payload || {}),
  listScheduleLogs: (limit = 50, opts) =>
    api.get(ENDPOINTS.scheduleLogs, { ...opts, params: { limit } }),
  getDashboard: (opts) => api.get(ENDPOINTS.dashboard, opts),
  getSimulationPresets: (opts) => api.get(ENDPOINTS.simulationPresets, opts),
  runSimulation: (payload) => api.post(ENDPOINTS.simulationRun, payload),
};

export async function fetchBackendManagerRaw({ signal } = {}) {
  const [dashboard, sessions, users, logs] = await Promise.all([
    backendApi.getDashboard({ signal }),
    backendApi.listSessions(undefined, { signal }),
    backendApi.listUsers({ signal }),
    backendApi.listScheduleLogs(50, { signal }),
  ]);
  return { dashboard, sessions, users, logs };
}

export async function fetchBackendMemberRaw(userCode, { signal } = {}) {
  const [user, sessions, siteConfig, logs] = await Promise.all([
    backendApi.getUser(userCode, { signal }),
    backendApi.listSessions(undefined, { signal }),
    backendApi.getSiteConfig({ signal }),
    backendApi.listScheduleLogs(20, { signal }),
  ]);
  return { user, sessions, siteConfig, logs };
}

/* ----------------------------- helpers / maps ---------------------------- */

function sessionToBooking(s, userByCode, allocBySessionId) {
  const user = userByCode.get(s.user_code);
  const alloc = allocBySessionId.get(String(s.id));
  const totalRequested = r2((s.delivered_energy_kwh || 0) + (s.required_energy_kwh || 0));
  const progressPct =
    totalRequested > 0
      ? Math.min(100, Math.round(((s.delivered_energy_kwh || 0) / totalRequested) * 100))
      : 100;
  return {
    id: String(s.id),
    sessionIdNum: s.id,
    evId: s.ev_id || `EV-${s.id}`,
    memberId: s.user_code,
    name: user?.name || s.user_code,
    vehicleId: s.ev_id || `EV-${s.id}`,
    vehicleModel: user?.vehicle_model || 'EV',
    portId: s.charger_id,
    batteryKwh: s.battery_capacity_kwh ?? totalRequested,
    currentSoc: s.current_soc ?? 0,
    targetSoc: s.target_soc ?? 100,
    requiredEnergyKwh: s.required_energy_kwh,
    deliveredEnergyKwh: s.delivered_energy_kwh,
    totalRequestedKwh: totalRequested,
    progressPct,
    chargerLimitKw: s.max_power_kw,
    allocatedKw: s.allocated_power_kw,
    arrivalAt: s.arrival_at,
    deadlineAt: s.deadline_at,
    departureAt: s.deadline_at,
    departedAt: s.departed_at,
    slotStart: s.arrival_at,
    slotEnd: s.deadline_at,
    status: s.status,
    manualPause: Boolean(s.manual_pause),
    deadlineExpired: Boolean(s.deadline_expired),
    hadDeadlineExpiry: Boolean(s.had_deadline_expiry),
    deadlineRevisions: s.deadline_revisions || 0,
    waitingIntervals: s.waiting_intervals || 0,
    waitingHours: s.waiting_hours || 0,
    trustScore: s.trust_score ?? user?.trust_score ?? 0.5,
    preference: s.preference || 'FLEX',
    dataSource: s.data_source || 'user_input',
    departureOutcome: s.departure_outcome,
    createdAt: s.created_at,
    updatedAt: s.updated_at,
    backendAlloc: alloc || null,
    source: 'backend',
  };
}

function buildPriorityFromBackend(sessions, userByCode, latestTick) {
  const allocList = Array.isArray(latestTick?.allocations) ? latestTick.allocations : [];
  const allocById = new Map(allocList.map((a) => [String(a.ev_id), a]));
  const live = sessions.filter((s) => LIVE_STATUSES.includes(s.status));

  const ranked = live.map((s) => {
    const alloc = allocById.get(String(s.id)) || null;
    const booking = sessionToBooking(s, userByCode, allocById);
    const urgencyVal = alloc?.urgency ?? null;
    const priorityScore = alloc?.priority_score ?? null;
    const fairnessBonus = alloc?.fairness_bonus ?? r2(s.waiting_hours || 0);
    const feasibility =
      alloc == null
        ? 'incomplete'
        : alloc.is_feasible
          ? 'feasible'
          : 'infeasible';
    const remainingHours =
      alloc?.remaining_time_hours ??
      Math.max(0, (new Date(s.deadline_at).getTime() - Date.now()) / 3600000);

    return {
      bookingId: String(s.id),
      sessionIdNum: s.id,
      booking,
      vehicle: {
        id: s.ev_id || `EV-${s.id}`,
        model: userByCode.get(s.user_code)?.vehicle_model || 'EV',
        maxChargeKw: s.max_power_kw,
      },
      port: { id: s.charger_id, maxPowerKw: s.max_power_kw },
      memberName: booking.name,
      rank: null,
      tier: alloc?.tier ?? (s.deadline_expired ? 1 : 0),
      score: priorityScore ?? 0,
      urgencyKw: urgencyVal,
      fairnessBonus,
      trustScore: alloc?.trust_score ?? s.trust_score ?? 0.5,
      priorityScore,
      allocatedKw: alloc ? alloc.allocated_power_kw : s.allocated_power_kw,
      allocationReason: alloc?.reason || (s.manual_pause ? 'Manually paused by operator' : 'Awaiting next scheduling tick'),
      maxUsableKw: s.max_power_kw,
      waitingMinutes: Math.round((s.waiting_hours || 0) * 60),
      waitingHours: alloc?.new_waiting_hours ?? alloc?.waiting_hours ?? s.waiting_hours ?? 0,
      waitingIntervals: alloc?.new_waiting_intervals ?? s.waiting_intervals ?? 0,
      backendAlloc: alloc,
      assessment: {
        requiredBatteryKwh: s.required_energy_kwh,
        requiredGridKwh: s.required_energy_kwh,
        remainingHours,
        estimatedHours: s.max_power_kw > 0 ? s.required_energy_kwh / s.max_power_kw : null,
        urgencyRatio: urgencyVal ?? 0,
        feasibility,
        stationPowerKw: s.max_power_kw,
        reason: alloc?.reason || 'Calculated by backend scheduler on tick.',
      },
      explanation: {
        reasons: [
          alloc
            ? `Priority score ${Number(alloc.priority_score).toFixed(2)} = urgency ${Number(alloc.urgency).toFixed(2)} kW × (0.70 + 0.30 × trust ${Number(alloc.trust_score).toFixed(2)}) + fairness ${Number(alloc.fairness_bonus).toFixed(2)}`
            : 'Session queued — run a scheduling tick to compute priority and allocation.',
          `Tier ${alloc?.tier ?? (s.deadline_expired ? 1 : 0)} (${(alloc?.tier ?? 0) === 0 ? 'Valid deadline' : alloc?.tier === 1 ? 'Expired deadline demoted' : 'Target reached'}).`,
        ],
        delays: alloc?.deadline_expired
          ? ['Deadline expired — demoted to Tier 1 fallback.']
          : s.manual_pause
            ? ['Manually paused — skipped until resumed.']
            : (alloc?.allocated_power_kw ?? 0) <= 0 && alloc != null
              ? ['Available EV power exhausted by higher-priority EVs.']
              : [],
      },
      checklist: [
        { key: 'energy', label: 'Remaining required energy', value: `${Number(s.required_energy_kwh).toFixed(2)} kWh`, role: 'urgency', note: `Delivered ${Number(s.delivered_energy_kwh).toFixed(2)} kWh so far`, available: true },
        { key: 'urgency', label: 'Urgency (E / T_rem)', value: urgencyVal != null ? `${Number(urgencyVal).toFixed(2)} kW` : 'Run tick', role: 'urgency', note: `${remainingHours.toFixed(2)} h remaining to deadline`, available: urgencyVal != null },
        { key: 'trust', label: 'Driver trust score', value: Number(alloc?.trust_score ?? s.trust_score ?? 0.5).toFixed(2), role: 'urgency', note: 'Starts at 0.50; -0.10 per verified departure >15 min late', available: true },
        { key: 'fairness', label: 'Fairness bonus', value: `+${Number(fairnessBonus).toFixed(2)}`, role: 'tie-break', note: `${s.waiting_intervals || 0} intervals (${Number(s.waiting_hours || 0).toFixed(2)} h) waiting`, available: true },
        { key: 'feasible', label: 'Feasibility before deadline', value: feasibility, role: 'feasibility', note: `Max charger rate ${s.max_power_kw} kW`, available: alloc != null },
      ],
    };
  });

  // Sort using the exact backend allocation order when available
  ranked.sort((a, b) => {
    if (a.backendAlloc && b.backendAlloc) {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
      if (b.trustScore !== a.trustScore) return b.trustScore - a.trustScore;
      return (b.urgencyKw ?? 0) - (a.urgencyKw ?? 0);
    }
    if (a.backendAlloc && !b.backendAlloc) return -1;
    if (!a.backendAlloc && b.backendAlloc) return 1;
    return a.sessionIdNum - b.sessionIdNum;
  });
  ranked.forEach((item, idx) => {
    item.rank = idx + 1;
  });
  return ranked;
}

function buildBackendTimeline(ports, bookings, dayInput, siteConfig) {
  const d = new Date(dayInput);
  d.setHours(0, 0, 0, 0);
  const dayStart = d.getTime();
  const dayEnd = dayStart + 24 * 3600000;
  const hours = Array.from({ length: 24 }, (_, i) => i);

  const dayBookings = bookings.filter((b) => {
    if (['cancelled', 'rejected'].includes(b.status)) return false;
    const s = new Date(b.slotStart).getTime();
    const e = new Date(b.slotEnd).getTime();
    return e > dayStart && s < dayEnd;
  });

  let total = 0;
  let booked = 0;
  let available = 0;
  let unavailable = 0;
  const rows = ports.map((port) => {
    const cells = hours.map((hour) => {
      const start = dayStart + hour * 3600000;
      const end = start + 3600000;
      total += 1;
      const match = dayBookings.find(
        (b) =>
          b.portId === port.id &&
          new Date(b.slotStart).getTime() < end &&
          new Date(b.slotEnd).getTime() > start,
      );
      let state = 'available';
      if (port.status === 'fault') {
        state = 'unavailable';
        unavailable += 1;
      } else if (match) {
        state = 'booked';
        booked += 1;
      } else if (end <= Date.now()) {
        state = 'past';
      } else {
        available += 1;
      }
      return {
        hour,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        state,
        booking: match || null,
      };
    });
    return { port, cells };
  });

  const availKw = Math.max(
    0,
    (siteConfig.feeder_limit_kw || 0) -
      (siteConfig.safety_margin_kw || 0) -
      (siteConfig.default_building_load_kw || 0),
  );
  return {
    dayStart,
    hours,
    rows,
    bookings: dayBookings,
    totals: {
      total,
      booked,
      available,
      unavailable,
      freeFutureSlots: available,
      remainingKwh: Math.round(availKw * Math.max(0, (dayEnd - Math.max(Date.now(), dayStart)) / 3600000)),
    },
  };
}

export function buildManagerViewFromBackend(raw, now = Date.now()) {
  const { dashboard, sessions = [], users = [], logs = [] } = raw;
  const site = dashboard.site_config;
  const latestTick = logs[0] || dashboard.recent_ticks?.[0] || null;
  const userByCode = new Map(users.map((u) => [u.user_code, u]));
  const allocList = Array.isArray(latestTick?.allocations) ? latestTick.allocations : [];
  const allocById = new Map(allocList.map((a) => [String(a.ev_id), a]));

  const siteLimitKw = site.feeder_limit_kw;
  const reserveKw = site.safety_margin_kw;
  const effectiveLimitKw = Math.max(0, siteLimitKw - reserveKw);
  const buildingKw = latestTick ? latestTick.building_load_kw : site.default_building_load_kw;
  const headroomKw = latestTick
    ? latestTick.available_ev_power_kw
    : Math.max(0, effectiveLimitKw - buildingKw);
  const evLoadKw = r2(
    sessions
      .filter((s) => LIVE_STATUSES.includes(s.status))
      .reduce((sum, s) => sum + (s.allocated_power_kw || 0), 0),
  );
  const totalLoadKw = r2(buildingKw + evLoadKw);
  const overloadKw = r2(Math.max(0, totalLoadKw - effectiveLimitKw));
  const feederBreach = overloadKw > 1e-4 || Boolean(latestTick?.feeder_breach && latestTick.total_site_load_kw === totalLoadKw);
  const remainingKw = r2(Math.max(0, headroomKw - evLoadKw));
  const utilizationPct = siteLimitKw > 0 ? r2((totalLoadKw / siteLimitKw) * 100) : 0;

  const scheduler = {
    computedAt: latestTick?.tick_time || site.updated_at || new Date(now).toISOString(),
    strategyName: latestTick?.strategy_name || site.active_strategy,
    buildingKw,
    siteLimitKw,
    reserveKw,
    effectiveLimitKw,
    rawHeadroomKw: r2(effectiveLimitKw - buildingKw),
    headroomKw: r2(headroomKw),
    evLoadKw,
    remainingKw,
    totalLoadKw,
    overloadKw,
    feederBreach,
    utilizationPct,
  };

  const bookings = sessions.map((s) => sessionToBooking(s, userByCode, allocById));
  const priority = buildPriorityFromBackend(sessions, userByCode, latestTick);
  scheduler.results = priority;
  scheduler.byBooking = new Map(priority.map((p) => [p.bookingId, p]));

  // Build charger/port cards from known chargers + active session chargers
  const chargerIds = Array.from(
    new Set([...DEFAULT_CHARGERS, ...sessions.map((s) => s.charger_id)]),
  ).sort();
  const occupyingByCharger = new Map();
  sessions.forEach((s) => {
    if (['queued', 'charging', 'paused', 'completed', 'active'].includes(s.status)) {
      occupyingByCharger.set(s.charger_id, s);
    }
  });

  const ports = chargerIds.map((cid) => {
    const s = occupyingByCharger.get(cid) || null;
    const b = s ? bookings.find((x) => x.id === String(s.id)) : null;
    const user = s ? userByCode.get(s.user_code) : null;
    let completionAt = null;
    if (s && s.allocated_power_kw > 0 && s.required_energy_kwh > 0) {
      const remH = s.required_energy_kwh / s.allocated_power_kw;
      completionAt = new Date(now + remH * 3600000).toISOString();
    }
    return {
      id: cid,
      label: cid.replace(/^CH-0?/, 'Charger '),
      maxPowerKw: s?.max_power_kw ?? 11,
      connector: 'Type 2 AC',
      status: 'online',
      state: s ? 'occupied' : 'available',
      booking: b,
      memberName: user?.name || s?.user_code || null,
      vehicle: s
        ? {
            id: s.ev_id || `EV-${s.id}`,
            model: user?.vehicle_model || 'EV',
            maxChargeKw: s.max_power_kw,
          }
        : null,
      allocatedKw: s ? s.allocated_power_kw : null,
      chargingStatus: !s ? null : s.status === 'charging' ? 'charging' : s.status === 'completed' ? 'completed' : 'paused',
      allocationReason: b?.backendAlloc?.reason || null,
      estimatedSoc: s?.current_soc ?? null,
      completionAt,
      nextBooking: null,
    };
  });

  const members = users.map((u) => {
    const userSessions = bookings.filter((b) => b.memberId === u.user_code);
    const totalEnergy = r2(userSessions.reduce((sum, s) => sum + (s.deliveredEnergyKwh || 0), 0));
    const trustPct = Math.round((u.trust_score ?? 0.5) * 100);
    const band = trustPct >= 75 ? 'high' : trustPct >= 45 ? 'moderate' : 'verify';
    return {
      memberId: u.user_code,
      account: {
        id: String(u.id),
        memberId: u.user_code,
        name: u.name,
        email: `${u.user_code.toLowerCase()}@chargesync.local`,
        createdAt: u.created_at,
        verified: true,
      },
      userProfile: u,
      vehicles: u.vehicle_model
        ? [{ id: `EV-${u.user_code}`, model: u.vehicle_model, batteryKwh: 50, maxChargeKw: 11 }]
        : [],
      bookings: userSessions,
      sessions: userSessions.map((b) => ({
        id: `SES-${b.id}`,
        bookingId: b.id,
        memberId: b.memberId,
        portId: b.portId,
        startedAt: b.arrivalAt,
        endedAt: b.departedAt || b.updatedAt,
        startSoc: b.currentSoc,
        endSoc: b.currentSoc,
        targetSoc: b.targetSoc,
        batteryKwh: b.batteryKwh,
        requestedKw: b.chargerLimitKw,
        allocatedKw: b.allocatedKw,
        estimatedEnergyKwh: b.deliveredEnergyKwh,
        measuredEnergyKwh: null,
        costInr: 0,
        source: b.dataSource,
      })),
      findings: [],
      reliability: { overall: trustPct, band, params: [] },
      urgency: {
        profileCategory: 'normal',
        counts: { high: 0, moderate: 0, normal: userSessions.length },
        urgent7: 0,
        total7: userSessions.length,
        urgent30: 0,
        total30: userSessions.length,
        urgentPct: 0,
        repeatedUrgent: false,
        trend: [],
      },
      stats: {
        totalSessions: userSessions.length,
        lifetimeEnergyKwh: totalEnergy,
        totalHours: 0,
        avgHours: 0,
        avgEnergyKwh: userSessions.length ? r2(totalEnergy / userSessions.length) : 0,
        lastSession: userSessions[0] ? { startedAt: userSessions[0].arrivalAt } : null,
        completedBookings: userSessions.filter((s) => ['completed', 'departed'].includes(s.status)).length,
        cancelledBookings: userSessions.filter((s) => s.status === 'cancelled').length,
        rejectedBookings: 0,
        totalCostInr: 0,
        simulatedShare: 0,
        highPowerRequests: 0,
        validationWarnings: 0,
      },
      validationStatus: 'VALID',
    };
  });

  const config = {
    ...DEFAULT_CONFIG,
    siteLimitKw: site.feeder_limit_kw,
    reserveKw: site.safety_margin_kw,
    defaultBuildingLoadKw: site.default_building_load_kw,
    tickIntervalMinutes: site.tick_interval_minutes,
    activeStrategy: site.active_strategy,
    siteName: site.site_name,
    efficiency: 1.0,
  };

  const kpis = {
    totalPorts: ports.length,
    availablePorts: ports.filter((p) => p.state === 'available').length,
    occupiedPorts: ports.filter((p) => p.state === 'occupied').length,
    faultPorts: 0,
    remainingKw,
    evLoadKw,
    activeSessions: dashboard.active_sessions_count,
    queuedSessions: dashboard.queued_sessions_count ?? bookings.filter((b) => b.status === 'queued').length,
    chargingSessions: dashboard.charging_sessions_count ?? bookings.filter((b) => b.status === 'charging').length,
    pausedSessions: dashboard.paused_sessions_count ?? bookings.filter((b) => b.status === 'paused').length,
    completedSessions: dashboard.completed_sessions_count,
    departedSessions: dashboard.departed_sessions_count,
    pendingRequests: bookings.filter((b) => b.status === 'queued').length,
    unreadNotifications: feederBreach ? 1 : 0,
  };

  const notifications = logs.slice(0, 10).map((t) => ({
    id: `tick-${t.id}`,
    type: t.feeder_breach ? 'port_fault' : 'tick_log',
    title: `Tick #${t.id} (${t.strategy_name})`,
    body: `EV load ${r2(t.total_ev_load_kw)} kW · Building ${r2(t.building_load_kw)} kW · Site ${r2(t.total_site_load_kw)} / ${r2(t.site_feeder_limit_kw)} kW (${t.feeder_breach ? 'BREACH' : 'Safe'})`,
    at: t.tick_time,
    read: !t.feeder_breach,
  }));

  const audit = logs.map((t) => ({
    id: `TICK-${t.id}`,
    at: t.tick_time,
    actor: `Scheduler (${t.strategy_name})`,
    action: 'Schedule tick executed',
    target: `${t.charging_ev_count}/${t.active_ev_count} EVs charging`,
    before: { availableKw: t.available_ev_power_kw },
    after: { totalEvKw: t.total_ev_load_kw, siteKw: t.total_site_load_kw, breach: t.feeder_breach },
    outcome: t.feeder_breach ? 'warning' : 'success',
  }));

  return {
    now,
    rev: logs[0]?.id ?? 1,
    isBackend: true,
    siteConfig: site,
    strategies: dashboard.strategies || [],
    latestTick,
    logs,
    users,
    rawSessions: sessions,
    config,
    reading: { kw: buildingKw, source: 'backend', at: scheduler.computedAt },
    scheduler,
    ports,
    priority,
    pending: bookings.filter((b) => b.status === 'queued'),
    members,
    memberById: new Map(members.map((m) => [m.memberId, m])),
    bookings,
    sessions: bookings
      .filter((b) => ['completed', 'departed'].includes(b.status))
      .map((b) => ({
        id: `SES-${b.id}`,
        bookingId: b.id,
        memberId: b.memberId,
        portId: b.portId,
        startedAt: b.arrivalAt,
        endedAt: b.departedAt || b.updatedAt,
        estimatedEnergyKwh: b.deliveredEnergyKwh,
        measuredEnergyKwh: null,
        source: b.dataSource,
      })),
    vehicles: members.flatMap((m) => m.vehicles),
    notifications,
    audit,
    resolutions: {},
    kpis,
    timeline: (day) => buildBackendTimeline(ports, bookings, day, site),
    rawState: raw,
  };
}

export function buildMemberViewFromBackend(raw, userCode, now = Date.now()) {
  const { user, sessions = [], siteConfig, logs = [] } = raw;
  const userByCode = new Map([[user.user_code, user]]);
  const latestTick = logs[0] || null;
  const allocList = Array.isArray(latestTick?.allocations) ? latestTick.allocations : [];
  const allocById = new Map(allocList.map((a) => [String(a.ev_id), a]));

  const mySessions = sessions
    .filter((s) => s.user_code === userCode)
    .map((s) => sessionToBooking(s, userByCode, allocById))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const totalEnergy = r2(mySessions.reduce((sum, s) => sum + (s.deliveredEnergyKwh || 0), 0));
  const finished = mySessions.filter((s) => ['completed', 'departed'].includes(s.status));

  const occupiedChargers = new Set(
    sessions
      .filter((s) => ['queued', 'charging', 'paused', 'completed', 'active'].includes(s.status))
      .map((s) => s.charger_id),
  );
  const chargerIds = Array.from(new Set([...DEFAULT_CHARGERS, ...sessions.map((s) => s.charger_id)])).sort();
  const ports = chargerIds.map((cid) => ({
    id: cid,
    label: cid.replace(/^CH-0?/, 'Charger '),
    maxPowerKw: 11,
    connector: 'Type 2 AC',
    status: occupiedChargers.has(cid) ? 'occupied' : 'online',
    occupied: occupiedChargers.has(cid),
  }));

  return {
    now,
    rev: logs[0]?.id ?? 1,
    isBackend: true,
    siteConfig,
    userProfile: user,
    config: {
      ...DEFAULT_CONFIG,
      siteLimitKw: siteConfig.feeder_limit_kw,
      reserveKw: siteConfig.safety_margin_kw,
      efficiency: 1.0,
    },
    account: {
      id: String(user.id),
      memberId: user.user_code,
      name: user.name,
      email: `${user.user_code.toLowerCase()}@chargesync.local`,
      createdAt: user.created_at,
      verified: true,
      trustScore: user.trust_score,
    },
    vehicles: user.vehicle_model
      ? [{ id: `EV-${user.user_code}`, memberId: user.user_code, name: user.vehicle_model, model: user.vehicle_model, batteryKwh: 50, maxChargeKw: 11, currentSoc: null }]
      : [],
    bookings: mySessions,
    sessions: finished.map((b) => ({
      id: `SES-${b.id}`,
      bookingId: b.id,
      memberId: b.memberId,
      portId: b.portId,
      startedAt: b.arrivalAt,
      endedAt: b.departedAt || b.updatedAt,
      startSoc: b.currentSoc,
      endSoc: b.currentSoc,
      targetSoc: b.targetSoc,
      batteryKwh: b.batteryKwh,
      requestedKw: b.chargerLimitKw,
      allocatedKw: b.allocatedKw,
      estimatedEnergyKwh: b.deliveredEnergyKwh,
      measuredEnergyKwh: null,
      costInr: 0,
      source: b.dataSource,
    })),
    stats: {
      lifetimeEnergyKwh: totalEnergy,
      totalSessions: mySessions.length,
      totalHours: 0,
      totalCostInr: 0,
      lastSession: mySessions[0] ? { startedAt: mySessions[0].arrivalAt, estimatedEnergyKwh: mySessions[0].deliveredEnergyKwh } : null,
    },
    notifications: [],
    ports,
    findSlots: () => [],
  };
}
