/* ==========================================================================
   Validation engine + Vehicle Reliability (charging-data trust) score.

   Status meanings
     VALID              parameters are within expected limits
     WARNING            unusual value; review recommended
     FLAGGED            technical inconsistency needing manager verification
     INSUFFICIENT_DATA  not enough measured information to validate
   An unusual value is NOT proof of misuse. Missing telemetry is reported as
   INSUFFICIENT_DATA and is never counted against the score.

   Hard safety limits (checked at booking time) BLOCK a request; everything
   else here is advisory and goes to the manager for review.
   ========================================================================== */

export const STATUS = {
  VALID: 'VALID',
  WARNING: 'WARNING',
  FLAGGED: 'FLAGGED',
  INSUFFICIENT: 'INSUFFICIENT_DATA',
};
export const STATUS_LABELS = { VALID: 'Valid', WARNING: 'Warning', FLAGGED: 'Flagged', INSUFFICIENT_DATA: 'Insufficient data' };
export const STATUS_TONES = { VALID: 'success', WARNING: 'warning', FLAGGED: 'critical', INSUFFICIENT_DATA: 'neutral' };

const pct = (a, b) => (b ? Math.abs(a - b) / b * 100 : Infinity);
const r1 = (v) => Math.round(v * 10) / 10;

/* -------------------------- Hard safety limits -------------------------- */

/** Returns blocking errors (keyed by field) for a booking request. */
export function hardLimitErrors(input, { vehicle, port, config }) {
  const e = {};
  const hl = config.hardLimits;
  const battery = Number(input.batteryKwh);
  const cur = Number(input.currentSoc);
  const tgt = Number(input.targetSoc);
  const limit = Number(input.chargerLimitKw);
  if (!Number.isFinite(battery) || battery <= 0) e.batteryKwh = 'Battery capacity must be greater than 0 kWh.';
  else if (battery < hl.minBatteryKwh || battery > hl.maxBatteryKwh) e.batteryKwh = `Battery capacity must be between ${hl.minBatteryKwh} and ${hl.maxBatteryKwh} kWh (safety limit).`;
  if (!Number.isFinite(cur) || cur < 0 || cur > 100) e.currentSoc = 'Current SOC must be between 0 and 100%.';
  if (!Number.isFinite(tgt) || tgt < 0 || tgt > 100) e.targetSoc = 'Target SOC must be between 0 and 100%.';
  else if (Number.isFinite(cur) && tgt <= cur) e.targetSoc = 'Target SOC must be greater than current SOC.';
  if (!Number.isFinite(limit) || limit <= 0) e.chargerLimitKw = 'Choose a charger limit.';
  else if (limit > hl.maxChargerKw) e.chargerLimitKw = `Charger limit cannot exceed ${hl.maxChargerKw} kW (safety limit).`;
  else if (vehicle && limit > vehicle.maxChargeKw) e.chargerLimitKw = `Your vehicle supports at most ${vehicle.maxChargeKw} kW.`;
  else if (port && limit > port.maxPowerKw) e.chargerLimitKw = `This port is rated at ${port.maxPowerKw} kW.`;
  else if (limit > config.siteLimitKw) e.chargerLimitKw = 'Charger limit exceeds the site capacity.';
  return e;
}

/** Advisory (non-blocking) warnings shown to the member before booking. */
export function advisoryWarnings(input, { vehicle, config }) {
  const w = [];
  const battery = Number(input.batteryKwh);
  if (vehicle && Number.isFinite(battery) && battery > 0) {
    const dev = pct(battery, vehicle.batteryKwh);
    if (dev > config.validation.batteryChangeWarnPct) {
      w.push(`Battery capacity ${battery} kWh differs from your registered ${vehicle.batteryKwh} kWh by ${r1(dev)}%. The booking will be marked for manager verification.`);
    }
  }
  return w;
}

/* ----------------------------- Engine ----------------------------------- */

function finding(base) {
  return { ...base, key: `${base.check}:${base.recordId}:${base.parameter}` };
}

/** Run every validation check for one member. */
export function validateMember({ memberId, bookings, sessions, vehicles, ports, config }) {
  const v = config.validation;
  const out = [];
  const vehicleById = new Map(vehicles.map((x) => [x.id, x]));
  const portById = new Map(ports.map((p) => [p.id, p]));

  /* A. Battery capacity — bookings vs registered spec, and spec changes */
  bookings.forEach((b) => {
    const veh = vehicleById.get(b.vehicleId);
    const common = { memberId, recordType: 'booking', recordId: b.id, sessionId: null, bookingId: b.id, check: 'A', parameter: 'Battery capacity' };
    if (!(b.batteryKwh > 0)) {
      out.push(finding({ ...common, status: STATUS.FLAGGED, submitted: `${b.batteryKwh} kWh`, expected: '> 0 kWh', reason: 'Battery capacity must be greater than zero.', action: 'Correct the vehicle record before the next booking.' }));
      return;
    }
    if (!veh) {
      out.push(finding({ ...common, status: STATUS.INSUFFICIENT, submitted: `${b.batteryKwh} kWh`, expected: 'Registered vehicle spec', reason: 'No registered vehicle to compare against.', action: 'Ask the member to register the vehicle.' }));
      return;
    }
    const dev = pct(b.batteryKwh, veh.batteryKwh);
    const status = dev > v.batteryChangeFlagPct ? STATUS.FLAGGED : dev > v.batteryChangeWarnPct ? STATUS.WARNING : STATUS.VALID;
    out.push(finding({ ...common, status, submitted: `${b.batteryKwh} kWh`, expected: `${veh.batteryKwh} kWh (registered, ±${v.batteryChangeWarnPct}%)`, reason: status === STATUS.VALID ? 'Matches the registered vehicle.' : `Differs from the registered capacity by ${r1(dev)}%.`, action: status === STATUS.VALID ? null : 'Confirm the vehicle model and battery capacity with the member.' }));
  });
  vehicles.forEach((veh) => {
    (veh.specChanges || []).forEach((c, i) => {
      if (c.field !== 'batteryKwh') return;
      const dev = pct(c.to, c.from);
      const status = dev > v.batteryChangeFlagPct ? STATUS.FLAGGED : dev > v.batteryChangeWarnPct ? STATUS.WARNING : STATUS.VALID;
      out.push(finding({ memberId, recordType: 'vehicle', recordId: `${veh.id}#${i}`, sessionId: null, bookingId: null, check: 'A', parameter: 'Battery capacity', status, submitted: `${c.from} → ${c.to} kWh`, expected: 'Stable capacity for the same vehicle', reason: status === STATUS.VALID ? 'Minor change to the registered capacity.' : `Registered capacity changed by ${r1(dev)}% on ${new Date(c.at).toLocaleDateString()}.`, action: status === STATUS.VALID ? null : 'Verify whether the vehicle was replaced or the earlier value was wrong.' }));
    });
  });

  /* B. State of charge — booking values and session progression */
  bookings.forEach((b) => {
    const ok = b.currentSoc >= 0 && b.currentSoc <= 100 && b.targetSoc >= 0 && b.targetSoc <= 100 && b.targetSoc > b.currentSoc;
    out.push(finding({ memberId, recordType: 'booking', recordId: b.id, sessionId: null, bookingId: b.id, check: 'B', parameter: 'State of charge', status: ok ? STATUS.VALID : STATUS.FLAGGED, submitted: `${b.currentSoc}% → ${b.targetSoc}%`, expected: '0–100%, target above current', reason: ok ? 'SOC values are valid.' : 'SOC values are out of range or the target is not above the current SOC.', action: ok ? null : 'Review the request with the member.' }));
  });

  sessions.forEach((s) => {
    const veh = vehicleById.get(s.vehicleId);
    const port = portById.get(s.portId);
    const base = { memberId, recordType: 'session', recordId: s.id, sessionId: s.id, bookingId: s.bookingId, simulated: s.source === 'simulated' };
    const measured = s.measuredEnergyKwh;
    const hasTelemetry = measured != null;
    const expectedGrid = s.batteryKwh > 0 && s.endSoc != null ? (s.batteryKwh * (s.endSoc - s.startSoc)) / 100 / config.efficiency : null;

    // B. SOC progression vs measured energy
    if (!hasTelemetry || s.endSoc == null) {
      out.push(finding({ ...base, check: 'B', parameter: 'SOC progression', status: STATUS.INSUFFICIENT, submitted: s.endSoc != null ? `${s.startSoc}% → ${s.endSoc}%` : 'End SOC not reported', expected: 'Needs measured energy', reason: 'No measured energy for this session, so SOC progression cannot be checked.', action: null }));
    } else {
      const impliedGain = (measured * config.efficiency / s.batteryKwh) * 100;
      const reportedGain = s.endSoc - s.startSoc;
      const gap = Math.abs(impliedGain - reportedGain);
      const status = s.endSoc < s.startSoc || gap > 30 ? STATUS.FLAGGED : gap > 15 ? STATUS.WARNING : STATUS.VALID;
      out.push(finding({ ...base, check: 'B', parameter: 'SOC progression', status, submitted: `+${r1(reportedGain)} SOC points`, expected: `≈ +${r1(impliedGain)} points from ${measured} kWh measured`, reason: status === STATUS.VALID ? 'SOC gain is consistent with measured energy.' : `Reported SOC gain differs from the energy-based estimate by ${r1(gap)} points.`, action: status === STATUS.VALID ? null : 'Check the SOC readings reported for this session.' }));
    }

    // C. Charger limit vs vehicle and port
    if (s.requestedKw != null) {
      const overVehicle = veh && s.requestedKw > veh.maxChargeKw;
      const overPort = port && s.requestedKw > port.maxPowerKw;
      const status = overVehicle ? STATUS.FLAGGED : overPort ? STATUS.WARNING : STATUS.VALID;
      out.push(finding({ ...base, check: 'C', parameter: 'Charger limit', status, submitted: `${s.requestedKw} kW requested`, expected: `≤ ${veh?.maxChargeKw ?? '—'} kW vehicle · ≤ ${port?.maxPowerKw ?? '—'} kW port`, reason: overVehicle ? 'Requested power exceeds the vehicle’s supported charging limit.' : overPort ? 'Requested power exceeds the port rating (allocation was capped).' : 'Within vehicle and port limits.', action: status === STATUS.VALID ? null : 'Confirm the vehicle’s on-board charger rating.' }));
    }

    // D. Power: measured average vs allocated, peak vs equipment/site limits
    if (s.measuredAvgKw == null || s.allocatedKw == null) {
      out.push(finding({ ...base, check: 'D', parameter: 'Power consumption', status: STATUS.INSUFFICIENT, submitted: s.allocatedKw != null ? `${s.allocatedKw} kW allocated` : '—', expected: 'Needs measured power', reason: 'No measured power telemetry for this session.', action: null }));
    } else {
      const over = ((s.measuredAvgKw - s.allocatedKw) / s.allocatedKw) * 100;
      const status = over > v.powerFlagPct ? STATUS.FLAGGED : over > v.powerWarnPct ? STATUS.WARNING : STATUS.VALID;
      out.push(finding({ ...base, check: 'D', parameter: 'Power consumption', status, submitted: `${s.measuredAvgKw} kW average`, expected: `≤ ${s.allocatedKw} kW allocated (+${v.powerWarnPct}%)`, reason: status === STATUS.VALID ? 'Average power is within the allocation.' : `Average power was ${r1(over)}% above the allocation.`, action: status === STATUS.VALID ? null : 'Inspect the port meter and the vehicle’s charging behaviour.' }));
    }
    if (s.measuredPeakKw != null) {
      const limits = [port?.maxPowerKw, veh?.maxChargeKw, config.siteLimitKw].filter((x) => x > 0);
      const cap = Math.min(...limits);
      const over = s.measuredPeakKw > cap * 1.05;
      out.push(finding({ ...base, check: 'D', parameter: 'Peak load reading', status: over ? STATUS.FLAGGED : STATUS.VALID, submitted: `${s.measuredPeakKw} kW peak`, expected: `≤ ${cap} kW (equipment/site limit)`, reason: over ? 'Peak reading exceeds the equipment or site limit — physically unexpected.' : 'Peak within equipment limits.', action: over ? 'Check the meter calibration and the port hardware.' : null }));
    }

    // E. Energy: measured vs expected
    if (!hasTelemetry || expectedGrid == null) {
      out.push(finding({ ...base, check: 'E', parameter: 'Energy consumption', status: STATUS.INSUFFICIENT, submitted: s.estimatedEnergyKwh != null ? `${s.estimatedEnergyKwh} kWh (estimate)` : '—', expected: expectedGrid != null ? `${r1(expectedGrid)} kWh` : '—', reason: 'No measured energy for this session; only a schedule-based estimate exists.', action: null }));
    } else {
      const dev = pct(measured, expectedGrid);
      const impossible = measured > (s.batteryKwh / config.efficiency) * 1.05;
      const status = impossible || dev > v.energyFlagPct ? STATUS.FLAGGED : dev > v.energyWarnPct ? STATUS.WARNING : STATUS.VALID;
      out.push(finding({ ...base, check: 'E', parameter: 'Energy consumption', status, submitted: `${measured} kWh measured`, expected: `${r1(expectedGrid)} kWh from SOC change`, reason: impossible ? 'Measured energy exceeds what the battery can hold — impossible reading.' : status === STATUS.VALID ? 'Measured energy matches the SOC change.' : `Measured energy deviates ${r1(dev)}% from the expected value.`, action: status === STATUS.VALID ? null : 'Review the meter reading and the reported SOC values.' }));
    }

    // F. Duration: actual vs calculated
    const actualH = s.endedAt && s.startedAt ? (new Date(s.endedAt) - new Date(s.startedAt)) / 3600000 : null;
    if (!hasTelemetry || actualH == null || !(s.allocatedKw > 0) || expectedGrid == null) {
      out.push(finding({ ...base, check: 'F', parameter: 'Charging duration', status: STATUS.INSUFFICIENT, submitted: actualH != null ? `${r1(actualH)} h` : '—', expected: '—', reason: 'Charging duration needs measured telemetry to compare.', action: null }));
    } else {
      const calcH = expectedGrid / s.allocatedKw;
      const dev = pct(actualH, calcH);
      const status = dev > v.durationFlagPct ? STATUS.FLAGGED : dev > v.durationWarnPct ? STATUS.WARNING : STATUS.VALID;
      out.push(finding({ ...base, check: 'F', parameter: 'Charging duration', status, submitted: `${r1(actualH)} h`, expected: `${r1(calcH)} h at ${s.allocatedKw} kW`, reason: status === STATUS.VALID ? 'Duration is consistent with energy and power.' : `Duration deviates ${r1(dev)}% from the calculated time.`, action: status === STATUS.VALID ? null : 'Check for pauses, taper or an incorrect power reading.' }));
    }
  });

  return out;
}

/* ----------------------- Reliability score ------------------------------ */

export const RELIABILITY_PARAMS = [
  { key: 'battery', label: 'Battery capacity consistency', match: (f) => f.check === 'A' },
  { key: 'soc', label: 'SOC value validity', match: (f) => f.check === 'B' },
  { key: 'vehicleLimit', label: 'Requested power vs vehicle limit', match: (f) => f.check === 'C' },
  { key: 'allocated', label: 'Requested/allocated vs measured power', match: (f) => f.check === 'D' && f.parameter === 'Power consumption' },
  { key: 'energy', label: 'Expected vs measured energy', match: (f) => f.check === 'E' },
  { key: 'duration', label: 'Duration vs calculated duration', match: (f) => f.check === 'F' },
  { key: 'load', label: 'Repeated unusual load readings', match: (f) => f.check === 'D' && f.parameter === 'Peak load reading' },
  { key: 'completeness', label: 'Completeness of session records', match: (f) => f.check === 'G' },
];

const DEDUCT = { WARNING: 10, FLAGGED: 25 };

/** Completeness of session records (administrative fields only — not telemetry). */
export function completenessFindings(memberId, sessions) {
  return sessions.map((s) => {
    const missing = [];
    if (!s.startedAt) missing.push('start time');
    if (!s.endedAt) missing.push('end time');
    if (s.startSoc == null) missing.push('start SOC');
    if (!s.bookingId) missing.push('booking link');
    if (!s.portId) missing.push('port');
    const status = missing.length === 0 ? STATUS.VALID : missing.length > 1 ? STATUS.FLAGGED : STATUS.WARNING;
    return finding({ memberId, recordType: 'session', recordId: s.id, sessionId: s.id, bookingId: s.bookingId, check: 'G', parameter: 'Record completeness', simulated: s.source === 'simulated', status, submitted: missing.length ? `Missing: ${missing.join(', ')}` : 'All fields present', expected: 'Start/end time, start SOC, booking and port', reason: missing.length ? 'Session record is incomplete.' : 'Record is complete.', action: missing.length ? 'Complete the record from the booking and port logs.' : null });
  });
}

/**
 * Explainable 0–100 score. Each parameter starts at 100; every unresolved
 * WARNING deducts 10 and every FLAGGED deducts 25 (a manager marking a
 * finding "verified correct" removes its deduction). Repeated unusual load
 * readings deduct an extra 10 when there is more than one. Parameters with
 * no checkable data are "not scored" and excluded from the average.
 */
export function reliabilityScore(findings, resolutions, config) {
  const params = RELIABILITY_PARAMS.map((p) => {
    const relevant = findings.filter(p.match);
    const checkable = relevant.filter((f) => f.status !== STATUS.INSUFFICIENT);
    const deductions = [];
    checkable.forEach((f) => {
      if (f.status === STATUS.VALID) return;
      const res = resolutions[f.key];
      if (res?.outcome === 'verified') return;
      deductions.push({ points: DEDUCT[f.status], reason: `${f.status === 'FLAGGED' ? 'Flagged' : 'Warning'} — ${f.reason} (${f.recordId})${res ? ' · reviewed: issue confirmed' : ''}` });
    });
    if (p.key === 'load' && deductions.length > 1) deductions.push({ points: 10, reason: `Repeated unusual load readings (${deductions.length}).` });
    const score = checkable.length ? Math.max(0, 100 - deductions.reduce((s, d) => s + d.points, 0)) : null;
    return { ...p, score, checked: checkable.length, insufficient: relevant.length - checkable.length, deductions };
  });
  const scored = params.filter((p) => p.score != null);
  const overall = scored.length ? Math.round(scored.reduce((s, p) => s + p.score, 0) / scored.length) : null;
  const band = overall == null
    ? 'none'
    : overall >= config.reliability.highThreshold
      ? 'high'
      : overall >= config.reliability.moderateThreshold
        ? 'moderate'
        : 'verify';
  return { overall, band, params };
}

export const BAND_LABELS = { high: 'High data consistency', moderate: 'Moderate data consistency', verify: 'Needs verification', none: 'Not enough data' };
export const BAND_TONES = { high: 'success', moderate: 'warning', verify: 'critical', none: 'neutral' };

/** Overall validation status for a member: worst unresolved finding. */
export function overallValidationStatus(findings, resolutions) {
  const open = findings.filter((f) => !resolutions[f.key]);
  if (open.some((f) => f.status === STATUS.FLAGGED)) return STATUS.FLAGGED;
  if (open.some((f) => f.status === STATUS.WARNING)) return STATUS.WARNING;
  if (findings.length && findings.every((f) => f.status === STATUS.INSUFFICIENT)) return STATUS.INSUFFICIENT;
  return STATUS.VALID;
}
