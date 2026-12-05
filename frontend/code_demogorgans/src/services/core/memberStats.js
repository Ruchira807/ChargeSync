/* Member statistics and chart series — every value is calculated from stored records. */

const r1 = (v) => Math.round(v * 10) / 10;
const HOUR = 3600000;

/** Energy actually delivered: measured when available, otherwise the estimate. */
export const sessionEnergy = (s) => (s.measuredEnergyKwh != null ? s.measuredEnergyKwh : s.estimatedEnergyKwh ?? 0);
export const sessionHours = (s) => (s.startedAt && s.endedAt ? (new Date(s.endedAt) - new Date(s.startedAt)) / HOUR : 0);
export const sessionSourceLabel = (s) => (s.source === 'simulated' ? 'Simulated' : s.measuredEnergyKwh != null ? 'Measured' : 'Estimated');

export function memberStats({ bookings, sessions, findings = [], config }) {
  const done = sessions.filter((s) => s.endedAt).sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt));
  const energy = done.reduce((s, x) => s + sessionEnergy(x), 0);
  const hours = done.reduce((s, x) => s + sessionHours(x), 0);
  const cost = done.reduce((s, x) => s + (x.costInr || 0), 0);
  const gaps = done.slice(1).map((s, i) => (new Date(s.startedAt) - new Date(done[i].startedAt)) / 86400000);
  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);

  // "Unusually high" = requested charger limit above the vehicle's registered maximum.
  const highPower = bookings.filter((b) => b.vehicleMaxKw && b.chargerLimitKw > b.vehicleMaxKw);
  const warnings = findings.filter((f) => f.status === 'WARNING' || f.status === 'FLAGGED');

  return {
    lifetimeEnergyKwh: r1(energy),
    totalSessions: done.length,
    totalHours: r1(hours),
    avgHours: done.length ? r1(hours / done.length) : null,
    avgEnergyKwh: done.length ? r1(energy / done.length) : null,
    totalCostInr: Math.round(cost),
    lastSession: done.at(-1) ?? null,
    completedBookings: bookings.filter((b) => b.status === 'completed').length,
    cancelledBookings: bookings.filter((b) => b.status === 'cancelled').length,
    rejectedBookings: bookings.filter((b) => b.status === 'rejected').length,
    expiredBookings: bookings.filter((b) => b.status === 'expired').length,
    avgDaysBetweenSessions: gaps.length ? r1(avg(gaps)) : null,
    avgStartSoc: bookings.length ? Math.round(avg(bookings.map((b) => b.currentSoc))) : null,
    avgTargetSoc: bookings.length ? Math.round(avg(bookings.map((b) => b.targetSoc))) : null,
    highPowerRequests: highPower.length,
    highPowerPct: bookings.length ? Math.round((highPower.length / bookings.length) * 100) : 0,
    validationWarnings: warnings.length,
    simulatedShare: done.length ? done.filter((s) => s.source === 'simulated').length / done.length : 0,
  };
}

/** Last `months` calendar months of energy and session counts. */
export function monthlySeries(sessions, months = 6, now = new Date()) {
  const out = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const inMonth = sessions.filter((s) => {
      const t = new Date(s.startedAt);
      return s.endedAt && `${t.getFullYear()}-${t.getMonth()}` === key;
    });
    out.push({
      month: d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
      energyKwh: r1(inMonth.reduce((s, x) => s + sessionEnergy(x), 0)),
      sessions: inMonth.length,
    });
  }
  return out;
}

export function socTrend(sessions) {
  return sessions
    .filter((s) => s.endedAt)
    .sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt))
    .slice(-20)
    .map((s) => ({
      date: new Date(s.startedAt).toLocaleDateString(undefined, { day: '2-digit', month: 'short' }),
      startSoc: s.startSoc,
      endSoc: s.endSoc,
    }));
}

export function powerComparison(sessions) {
  return sessions
    .filter((s) => s.endedAt)
    .sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt))
    .slice(-15)
    .map((s) => ({
      date: new Date(s.startedAt).toLocaleDateString(undefined, { day: '2-digit', month: 'short' }),
      requestedKw: s.requestedKw ?? null,
      allocatedKw: s.allocatedKw ?? null,
      measuredKw: s.measuredAvgKw ?? null,
    }));
}
