/* ==========================================================================
   Priority scheduler (shared by every dashboard).

   This does NOT invent a new algorithm. It runs the scheduling logic that
   already existed in utils/chargingCalculations.js:
     • assessCharge()          – energy needed, estimated hours, remaining hours,
                                 urgency ratio = estimated hours / available hours,
                                 feasibility (feasible / at_risk / infeasible)
     • rankRequests()          – highest urgency ratio first, longest waiting
                                 time breaks ties (PRD 7.3)
     • effectiveStationLimit() – lower of point and vehicle limit (PRD 4.3)
   and applies the allocation rules described by the original scheduler data
   (schedulerService.js): power goes down the ranked list at the lower of
   point/vehicle limit, is reduced to fit the remaining headroom, and a
   session is paused when the remaining headroom is below the minimum
   operating power.

   Headroom (PRD 4.1) = max(0, site limit − building load − reserve).
   ========================================================================== */

import {
  assessCharge,
  effectiveStationLimit,
  isRankable,
  rankRequests,
} from '../../utils/chargingCalculations.js';

const round2 = (v) => Math.round(v * 100) / 100;
const HOUR = 3600000;

export const OPEN_BOOKING_STATUSES = ['pending', 'approved', 'active'];

/** Power the booking may draw: lower of port, vehicle and the requested charger limit. */
export function bookingStationLimit(booking, port, vehicle) {
  const vehicleMax = Math.min(
    Number(vehicle?.maxChargeKw ?? booking.chargerLimitKw) || 0,
    Number(booking.chargerLimitKw) || 0,
  );
  return effectiveStationLimit({ maxPowerKw: port?.maxPowerKw }, { maxChargePowerKw: vehicleMax });
}

/**
 * Estimated SOC of an active session: start SOC plus the energy the scheduler
 * has allocated so far (an ESTIMATE — no meter telemetry is connected).
 */
export function estimatedCurrentSoc(booking, config) {
  const delivered = Number(booking.deliveredGridKwh) || 0;
  if (!(delivered > 0) || !(booking.batteryKwh > 0)) return Number(booking.currentSoc);
  const gained = ((delivered * config.efficiency) / booking.batteryKwh) * 100;
  return Math.min(Number(booking.targetSoc), Math.round((Number(booking.currentSoc) + gained) * 10) / 10);
}

/** Run the existing feasibility assessment for one booking at time `now`. */
export function assessBooking(booking, { port, vehicle, config, now = Date.now() }) {
  const slotStart = new Date(booking.slotStart).getTime();
  // Charging can only happen inside the reserved slot, so the available time
  // is measured from max(now, slot start) to the slot end.
  const from = Math.max(now, slotStart);
  const stationPowerKw = bookingStationLimit(booking, port, vehicle);
  return assessCharge({
    capacityKwh: Number(booking.batteryKwh),
    currentSoc: booking.status === 'active' ? estimatedCurrentSoc(booking, config) : Number(booking.currentSoc),
    targetSoc: Number(booking.targetSoc),
    departureTime: booking.slotEnd,
    stationPowerKw,
    efficiency: config.efficiency,
    now: from,
  });
}

/**
 * Run the scheduler over the shared state.
 * Returns ranking + allocation for every open booking and the site power picture.
 */
export function runScheduler(state, { now = Date.now(), buildingKw }) {
  const { config } = state;
  const portById = new Map(state.ports.map((p) => [p.id, p]));
  const vehicleById = new Map(state.vehicles.map((v) => [v.id, v]));

  const open = state.bookings.filter(
    (b) => OPEN_BOOKING_STATUSES.includes(b.status) && new Date(b.slotEnd).getTime() > now,
  );

  const items = open.map((b) => {
    const port = portById.get(b.portId);
    const vehicle = vehicleById.get(b.vehicleId);
    const assessment = assessBooking(b, { port, vehicle, config, now });
    return { id: b.id, booking: b, port, vehicle, assessment, createdAt: b.createdAt };
  });

  // Existing ranking function: urgency ratio desc, then longest waiting time.
  const ranks = rankRequests(items);

  // Detect ties that were broken by waiting time.
  const ratioGroups = new Map();
  items.forEach((it) => {
    if (!ranks.has(it.id)) return;
    const key = Number.isFinite(it.assessment.urgencyRatio) ? it.assessment.urgencyRatio.toFixed(4) : 'inf';
    ratioGroups.set(key, (ratioGroups.get(key) || 0) + 1);
  });

  const building = Number.isFinite(buildingKw) ? buildingKw : null;
  const rawHeadroom = building == null ? 0 : config.siteLimitKw - building - config.reserveKw;
  const headroomKw = Math.max(0, rawHeadroom);
  let remaining = headroomKw;

  // Only sessions that are charging right now receive power, in rank order.
  const charging = items
    .filter((it) => it.booking.status === 'active')
    .sort((a, b) => (ranks.get(a.id) ?? 1e9) - (ranks.get(b.id) ?? 1e9));

  const allocation = new Map();
  charging.forEach((it) => {
    const maxUsable = it.assessment.stationPowerKw;
    let allocatedKw = 0;
    let allocationReason;
    if (!isRankable(it.assessment.feasibility)) {
      allocationReason = it.assessment.reason || 'Request cannot be ranked, so no power is allocated.';
    } else if (it.port?.status === 'fault') {
      allocationReason = 'Charging port is reported as faulty; no power allocated.';
    } else if (remaining >= maxUsable) {
      allocatedKw = maxUsable;
      allocationReason = 'Allocated at the lower of port, vehicle and requested charger limit.';
    } else if (remaining >= config.minOperatingKw) {
      allocatedKw = round2(remaining);
      allocationReason = `Reduced from ${maxUsable} kW to stay within the remaining headroom.`;
    } else {
      allocationReason = `Remaining headroom (${round2(remaining)} kW) is below the ${config.minOperatingKw} kW minimum operating power, so the session is paused.`;
    }
    remaining = round2(remaining - allocatedKw);
    allocation.set(it.id, { allocatedKw, allocationReason, maxUsableKw: maxUsable });
  });

  const evLoadKw = round2([...allocation.values()].reduce((s, a) => s + a.allocatedKw, 0));

  const results = items.map((it) => {
    const rank = ranks.get(it.id) ?? null;
    const key = Number.isFinite(it.assessment.urgencyRatio) ? it.assessment.urgencyRatio.toFixed(4) : 'inf';
    const alloc = allocation.get(it.id) ?? null;
    return {
      bookingId: it.id,
      rank,
      score: it.assessment.urgencyRatio,
      assessment: it.assessment,
      tieBreakApplied: rank != null && (ratioGroups.get(key) || 0) > 1,
      waitingMinutes: Math.max(0, Math.round((now - new Date(it.booking.createdAt).getTime()) / 60000)),
      allocatedKw: alloc ? alloc.allocatedKw : null,
      allocationReason: alloc ? alloc.allocationReason : null,
      maxUsableKw: it.assessment.stationPowerKw,
    };
  });
  results.sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));

  return {
    computedAt: new Date(now).toISOString(),
    buildingKw: building,
    siteLimitKw: config.siteLimitKw,
    reserveKw: config.reserveKw,
    rawHeadroomKw: round2(rawHeadroom),
    headroomKw: round2(headroomKw),
    evLoadKw,
    remainingKw: round2(Math.max(0, headroomKw - evLoadKw)),
    totalLoadKw: building == null ? null : round2(building + evLoadKw),
    utilizationPct: building == null ? null : round2(((building + evLoadKw) / config.siteLimitKw) * 100),
    results,
    byBooking: new Map(results.map((r) => [r.bookingId, r])),
  };
}

/** Human-readable explanation of why a booking sits where it does in the queue. */
export function explainRank(result, booking, ordered, config) {
  const a = result.assessment;
  const reasons = [];
  const delays = [];
  const urgencyCfg = config.urgency;
  const availableH = a.remainingHours;

  if (result.rank == null) {
    delays.push(a.reason || 'Request details are incomplete, so it cannot be ranked.');
    return { reasons, delays };
  }

  if (booking.currentSoc <= urgencyCfg.lowSoc) reasons.push(`Low current battery level (${booking.currentSoc}%).`);
  if (Number.isFinite(availableH) && availableH < urgencyCfg.mediumWindowH) {
    reasons.push(`Departure deadline is approaching (${availableH.toFixed(1)} h of charging time left).`);
  }
  if (Number.isFinite(a.urgencyRatio) && a.urgencyRatio >= urgencyCfg.highRatio) {
    reasons.push(`High charging urgency (needs ${(a.urgencyRatio * 100).toFixed(0)}% of the available time).`);
  } else if (Number.isFinite(a.urgencyRatio) && a.urgencyRatio >= urgencyCfg.mediumRatio) {
    reasons.push(`Moderate charging urgency (needs ${(a.urgencyRatio * 100).toFixed(0)}% of the available time).`);
  }
  if (a.feasibility === 'feasible') reasons.push('Request is feasible before departure at the requested power.');
  if (a.feasibility === 'at_risk') reasons.push('Request is feasible but at risk if power is reduced.');
  if (result.tieBreakApplied) reasons.push(`Equal urgency with another request; waiting time (${result.waitingMinutes} min) decided the order.`);

  // Compare with the request ranked directly above.
  const above = ordered.find((r) => r.rank === result.rank - 1);
  if (above) {
    const ab = above.booking;
    if (booking.currentSoc > ab.currentSoc) delays.push(`Higher current SOC than ${ab.id} (${booking.currentSoc}% vs ${ab.currentSoc}%).`);
    if (Number.isFinite(availableH) && Number.isFinite(above.assessment.remainingHours) && availableH > above.assessment.remainingHours) {
      delays.push(`More time remaining before departure than ${ab.id}.`);
    }
    if (Number.isFinite(a.urgencyRatio) && Number.isFinite(above.score) && a.urgencyRatio < above.score) {
      delays.push(`Lower urgency ratio (${a.urgencyRatio.toFixed(2)} vs ${above.score.toFixed(2)}).`);
    }
  }
  if (a.feasibility === 'infeasible') {
    delays.push(`Cannot reach ${booking.targetSoc}% before the slot ends; about ${a.achievableSoc}% is achievable (shortfall ${a.shortfallKwh} kWh).`);
  }
  if (booking.status === 'pending') delays.push('Awaiting manager approval — no power is allocated until approved.');
  if (booking.status === 'approved' && new Date(booking.slotStart).getTime() > Date.now()) {
    delays.push('Booked slot has not started yet; power is allocated when charging begins.');
  }
  if (result.allocatedKw != null && result.allocatedKw < result.maxUsableKw) delays.push(result.allocationReason);
  return { reasons, delays };
}

/** Parameter checklist for the priority table. role: urgency | feasibility | tie-break */
export function priorityChecklist(result, booking, vehicle, port) {
  const a = result.assessment;
  const val = (v, fmt) => (v == null || (typeof v === 'number' && !Number.isFinite(v)) ? null : fmt(v));
  return [
    { key: 'soc', label: 'Current State of Charge (SOC)', value: val(booking.currentSoc, (v) => `${v}%`), role: 'urgency', note: 'Lower SOC → more energy needed → higher urgency ratio.' },
    { key: 'target', label: 'Target SOC', value: val(booking.targetSoc, (v) => `${v}%`), role: 'urgency', note: 'Sets the energy required.' },
    { key: 'battery', label: 'Battery capacity', value: val(booking.batteryKwh, (v) => `${v} kWh`), role: 'urgency', note: 'Energy = capacity × (target − current) / 100.' },
    { key: 'energy', label: 'Energy required', value: val(a.requiredBatteryKwh, (v) => `${v} kWh (grid ${a.requiredGridKwh} kWh)`), role: 'urgency', note: 'Numerator of the urgency ratio (as charging hours).' },
    { key: 'deadline', label: 'Departure deadline', value: val(booking.departureAt, (v) => new Date(v).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })), role: 'urgency', note: 'Charging must finish inside the booked slot before departure.' },
    { key: 'window', label: 'Available charging time', value: val(a.remainingHours, (v) => `${v.toFixed(2)} h`), role: 'urgency', note: 'Denominator of the urgency ratio.' },
    { key: 'power', label: 'Charging power limit', value: val(a.stationPowerKw, (v) => `${v} kW (port ${port?.maxPowerKw ?? '—'} · vehicle ${vehicle?.maxChargeKw ?? '—'} · requested ${booking.chargerLimitKw})`), role: 'feasibility', note: 'Lower of port, vehicle and requested limit; sets charging time and max allocation.' },
    { key: 'waiting', label: 'Waiting time', value: val(result.waitingMinutes, (v) => `${v} min`), role: 'tie-break', note: 'Breaks ties between equal urgency ratios (longest wait first).' },
    { key: 'feasible', label: 'Feasibility of charging request', value: a.feasibility, role: 'feasibility', note: a.reason || 'feasible / at risk / infeasible from the urgency ratio.' },
  ].map((p) => ({ ...p, available: p.value != null && p.value !== 'incomplete' }));
}

export { HOUR };
