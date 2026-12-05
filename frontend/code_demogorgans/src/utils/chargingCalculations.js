/**
 * Charging calculations and formatters (PRD sections 4.4, 4.7, 4.8).
 *
 * IMPORTANT: these are display-side ESTIMATES for the demo. They assume constant
 * power (no taper profile) and a configurable efficiency. The backend scheduler
 * remains the source of truth for allocations and feasibility.
 */

export const DEFAULT_EFFICIENCY = 0.92; // configurable charging-efficiency factor (demo default)
export const AT_RISK_RATIO = 0.85; // display band only; not a PRD-defined threshold

const FEASIBILITY_STATES = ['feasible', 'at_risk', 'infeasible'];
export const isRankable = (feasibility) => FEASIBILITY_STATES.includes(feasibility);

const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;
export const isValidSoc = (value) => Number.isFinite(value) && value >= 0 && value <= 100;

/** Lower of the charging-point maximum and the vehicle maximum (PRD 4.3). */
export function effectiveStationLimit(point, ev) {
  const pointMax = Number(point?.maxPowerKw);
  const evMax = Number(ev?.maxChargePowerKw);
  if (!(pointMax > 0) || !(evMax > 0)) return 0;
  return Math.min(pointMax, evMax);
}

/**
 * Core feasibility assessment.
 * feasibility: feasible | at_risk | infeasible | no_charge_needed | invalid | incomplete
 */
export function assessCharge({
  capacityKwh,
  currentSoc,
  targetSoc,
  departureTime,
  stationPowerKw,
  efficiency = DEFAULT_EFFICIENCY,
  now = Date.now(),
}) {
  const base = {
    requiredBatteryKwh: 0,
    requiredGridKwh: 0,
    estimatedHours: null,
    remainingHours: null,
    urgencyRatio: null,
    shortfallKwh: 0,
    achievableSoc: null,
    stationPowerKw: stationPowerKw > 0 ? stationPowerKw : 0,
    efficiency,
    feasibility: 'incomplete',
    reason: null,
  };

  if (!(capacityKwh > 0)) return { ...base, reason: 'EV profile has no valid battery capacity.' };
  if (!(stationPowerKw > 0)) {
    return { ...base, reason: 'Charging point or vehicle power limit is missing or invalid.' };
  }
  if (!isValidSoc(currentSoc) || !isValidSoc(targetSoc)) {
    return { ...base, reason: 'SOC values must be between 0% and 100%.' };
  }
  if (targetSoc < currentSoc) {
    return { ...base, feasibility: 'invalid', reason: 'Target SOC is lower than current SOC.' };
  }
  if (targetSoc === currentSoc) {
    return { ...base, feasibility: 'no_charge_needed', reason: 'Target equals current SOC; no additional charging required.' };
  }

  const requiredBatteryKwh = round((capacityKwh * (targetSoc - currentSoc)) / 100, 2);
  const requiredGridKwh = round(requiredBatteryKwh / efficiency, 2);
  const batteryPowerKw = stationPowerKw * efficiency;
  const estimatedHours = requiredBatteryKwh / batteryPowerKw;
  const remainingHours = (new Date(departureTime).getTime() - now) / 3600000;

  const result = { ...base, requiredBatteryKwh, requiredGridKwh, estimatedHours, remainingHours };

  if (!Number.isFinite(remainingHours)) return { ...result, reason: 'Departure time is missing or invalid.' };
  if (remainingHours <= 0) {
    return {
      ...result,
      urgencyRatio: Infinity,
      shortfallKwh: requiredBatteryKwh,
      achievableSoc: currentSoc,
      feasibility: 'infeasible',
      reason: 'Departure time has passed.',
    };
  }

  const urgencyRatio = estimatedHours / remainingHours;
  let feasibility = 'feasible';
  if (urgencyRatio > 1) feasibility = 'infeasible';
  else if (urgencyRatio >= AT_RISK_RATIO) feasibility = 'at_risk';

  let shortfallKwh = 0;
  let achievableSoc = targetSoc;
  if (urgencyRatio > 1) {
    const deliverable = batteryPowerKw * remainingHours;
    shortfallKwh = round(requiredBatteryKwh - deliverable, 2);
    achievableSoc = round(Math.min(targetSoc, currentSoc + (deliverable / capacityKwh) * 100), 0);
  }
  return { ...result, urgencyRatio, shortfallKwh, achievableSoc, feasibility };
}

/** Assess a charging request against its EV profile and selected point. */
export function assessRequest({ request, ev, point, now = Date.now() }) {
  const stationPowerKw = effectiveStationLimit(point, ev);
  const assessment = assessCharge({
    capacityKwh: Number(ev?.batteryCapacityKwh),
    currentSoc: request.currentSoc,
    targetSoc: request.targetSoc,
    departureTime: request.departureTime,
    stationPowerKw,
    now,
  });
  if (!point && assessment.feasibility === 'incomplete') {
    return { ...assessment, reason: 'No charging point selected. Assign one before approval.' };
  }
  return assessment;
}

/** Provisional ranking: highest urgency ratio first, then longest waiting time (PRD 7.3 tie-break). */
export function rankRequests(items) {
  const rankable = items.filter((item) => isRankable(item.assessment.feasibility));
  rankable.sort((a, b) => {
    const ra = a.assessment.urgencyRatio;
    const rb = b.assessment.urgencyRatio;
    if (ra !== rb) return rb > ra ? 1 : -1;
    return new Date(a.createdAt) - new Date(b.createdAt);
  });
  const ranks = new Map();
  rankable.forEach((item, index) => ranks.set(item.id, index + 1));
  return ranks;
}

/* ------------------------------ Formatters ------------------------------ */

export function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDuration(hours) {
  if (hours == null || !Number.isFinite(hours)) return '—';
  const minutes = Math.max(0, Math.round(hours * 60));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function formatRemaining(iso, now = Date.now()) {
  if (!iso) return '—';
  const diff = (new Date(iso).getTime() - now) / 3600000;
  if (!Number.isFinite(diff)) return '—';
  return diff >= 0 ? `in ${formatDuration(diff)}` : `${formatDuration(-diff)} ago`;
}

export const formatKwh = (value, digits = 1) =>
  value == null || !Number.isFinite(value) ? '—' : `${value.toFixed(digits)} kWh`;

export const formatKw = (value, digits = 1) =>
  value == null || !Number.isFinite(value) ? '—' : `${value.toFixed(digits)} kW`;

export function formatRatio(ratio) {
  if (ratio == null) return '—';
  if (!Number.isFinite(ratio)) return 'Deadline passed';
  return ratio.toFixed(2);
}

export const SOC_SOURCE_LABELS = {
  resident_entered: 'Resident-entered (unverified)',
  manager_entered: 'Manager-entered (unverified)',
};

/* ------------------------- Privacy masking helpers ------------------------ */

export function maskEmail(email) {
  if (!email || !email.includes('@')) return '—';
  const [local, domain] = email.split('@');
  return `${local.charAt(0)}•••@${domain}`;
}

export function maskPhone(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '');
  return digits.length < 2 ? '—' : `•••• ••${digits.slice(-2)}`;
}