/* ==========================================================================
   ChargeSync rules: the single, documented source for every threshold used by
   the scheduler display, urgency analysis, validation engine and reliability
   score. Managers can change the editable values in Settings → Rules; the
   saved values live in the shared store (`state.config`).

   These are DEMONSTRATION defaults, not engineering limits. A real site must
   use values approved by its electrical engineer and enforce them on the
   backend.
   ========================================================================== */

export const DEFAULT_CONFIG = {
  /* ---- Site power (kW). Headroom = max(0, siteLimit − building − reserve) ---- */
  siteLimitKw: 25,
  reserveKw: 0,
  /** Charging efficiency used by the existing assessCharge() calculation. */
  efficiency: 0.92,
  /** Below this, a session cannot run and is paused (same rule as the original scheduler data). */
  minOperatingKw: 1.4,

  /* ---- Slot booking ---- */
  slotStepMinutes: 30, // booking start/end times snap to this step
  maxBookingHours: 14, // longest single booking
  bookingHorizonDays: 7, // how far ahead a member can book

  /* ---- Tariff (INR per kWh drawn from the grid), time-of-use ---- */
  tariff: {
    currency: 'INR',
    offPeakRate: 6, // 22:00 – 06:00
    standardRate: 8, // 06:00 – 18:00
    peakRate: 9.5, // 18:00 – 22:00
  },

  /* ---- Hard safety limits: requests that break these are BLOCKED ---- */
  hardLimits: {
    maxBatteryKwh: 200,
    minBatteryKwh: 5,
    maxChargerKw: 22,
  },

  /* ---- Urgency analysis (points; documented in README) ----
     Low SOC        : start SOC ≤ veryLowSoc → 2 pts, ≤ lowSoc → 1 pt
     Short window   : available hours < shortWindowH → 2 pts, < mediumWindowH → 1 pt
     High energy    : energy needed ≥ highEnergyShare of battery → 1 pt
     Charge pressure: scheduler urgency ratio ≥ highRatio → 2 pts, ≥ mediumRatio → 1 pt
     Not feasible   : request cannot finish before departure → 1 pt
     Category       : ≥ highPoints → High, ≥ moderatePoints → Moderate, else Normal  */
  urgency: {
    veryLowSoc: 15,
    lowSoc: 30,
    shortWindowH: 2,
    mediumWindowH: 4,
    highEnergyShare: 0.6,
    highRatio: 0.85,
    mediumRatio: 0.5,
    highPoints: 4,
    moderatePoints: 2,
    repeatedUrgentCount30d: 3,
  },

  /* ---- Validation engine tolerances ---- */
  validation: {
    batteryChangeWarnPct: 5, // booking capacity vs registered vehicle
    batteryChangeFlagPct: 20,
    energyWarnPct: 20, // measured vs expected energy
    energyFlagPct: 50,
    durationWarnPct: 40, // actual vs calculated duration
    durationFlagPct: 100,
    powerWarnPct: 10, // measured average power above allocated
    powerFlagPct: 30,
  },

  /* ---- Vehicle reliability (data consistency) score bands ---- */
  reliability: {
    highThreshold: 85,
    moderateThreshold: 65,
  },
};

export const EDITABLE_RULES = [
  { path: 'siteLimitKw', label: 'Site power limit', unit: 'kW', min: 1, max: 5000, step: 0.1 },
  { path: 'reserveKw', label: 'Reserve kept free of EV load', unit: 'kW', min: 0, max: 5000, step: 0.1 },
  { path: 'minOperatingKw', label: 'Minimum operating power', unit: 'kW', min: 0.5, max: 7, step: 0.1 },
  { path: 'efficiency', label: 'Charging efficiency', unit: '0–1', min: 0.5, max: 1, step: 0.01 },
  { path: 'reliability.highThreshold', label: 'High data-consistency band from', unit: 'score', min: 1, max: 100, step: 1 },
  { path: 'reliability.moderateThreshold', label: 'Moderate data-consistency band from', unit: 'score', min: 0, max: 99, step: 1 },
  { path: 'urgency.highPoints', label: 'High-urgency points', unit: 'pts', min: 1, max: 9, step: 1 },
  { path: 'urgency.moderatePoints', label: 'Moderate-urgency points', unit: 'pts', min: 1, max: 9, step: 1 },
  { path: 'validation.energyWarnPct', label: 'Energy deviation → warning', unit: '%', min: 1, max: 500, step: 1 },
  { path: 'validation.energyFlagPct', label: 'Energy deviation → flagged', unit: '%', min: 1, max: 500, step: 1 },
];

export const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);

export function setPath(obj, path, value) {
  const keys = path.split('.');
  const copy = structuredClone(obj);
  let cursor = copy;
  keys.slice(0, -1).forEach((k) => {
    cursor[k] = { ...(cursor[k] || {}) };
    cursor = cursor[k];
  });
  cursor[keys.at(-1)] = value;
  return copy;
}

/** Deep-merge saved config over defaults so new rule keys still get a value. */
export function withDefaults(config = {}) {
  const out = structuredClone(DEFAULT_CONFIG);
  Object.entries(config || {}).forEach(([k, v]) => {
    if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') {
      out[k] = { ...out[k], ...v };
    } else if (v !== undefined) {
      out[k] = v;
    }
  });
  return out;
}
