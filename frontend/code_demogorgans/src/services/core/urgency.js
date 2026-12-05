/* ==========================================================================
   Urgency analysis — documented points-based rules (see config/rules.js).
   This is a behavioural insight for charging management. It never changes a
   member's priority beyond what the scheduler already computes and never
   penalises anyone for frequent urgent charging.
   ========================================================================== */

export const URGENCY_LABELS = { normal: 'Normal', moderate: 'Moderate urgency', high: 'High urgency' };
export const URGENCY_TONES = { normal: 'success', moderate: 'warning', high: 'critical' };

/**
 * @param {object} input { currentSoc, targetSoc, batteryKwh, availableHours, urgencyRatio, feasibility }
 * @returns {{ points, category, factors: {label, points}[] }}
 */
export function classifyUrgency(input, rules) {
  const r = rules.urgency;
  const factors = [];
  const add = (label, points) => points > 0 && factors.push({ label, points });

  const soc = Number(input.currentSoc);
  if (soc <= r.veryLowSoc) add(`Very low starting SOC (${soc}% ≤ ${r.veryLowSoc}%)`, 2);
  else if (soc <= r.lowSoc) add(`Low starting SOC (${soc}% ≤ ${r.lowSoc}%)`, 1);

  const h = Number(input.availableHours);
  if (Number.isFinite(h)) {
    if (h < r.shortWindowH) add(`Short time before departure (${h.toFixed(1)} h < ${r.shortWindowH} h)`, 2);
    else if (h < r.mediumWindowH) add(`Limited time before departure (${h.toFixed(1)} h < ${r.mediumWindowH} h)`, 1);
  }

  const share = (Number(input.targetSoc) - soc) / 100;
  if (share >= r.highEnergyShare) add(`High energy requirement (${Math.round(share * 100)}% of battery)`, 1);

  const ratio = input.urgencyRatio;
  if (ratio === Infinity || (Number.isFinite(ratio) && ratio >= r.highRatio)) add(`High charging pressure (urgency ratio ${Number.isFinite(ratio) ? ratio.toFixed(2) : '∞'} ≥ ${r.highRatio})`, 2);
  else if (Number.isFinite(ratio) && ratio >= r.mediumRatio) add(`Moderate charging pressure (urgency ratio ${ratio.toFixed(2)} ≥ ${r.mediumRatio})`, 1);

  if (input.feasibility === 'infeasible') add('Target cannot be reached before departure', 1);

  const points = factors.reduce((s, f) => s + f.points, 0);
  const category = points >= r.highPoints ? 'high' : points >= r.moderatePoints ? 'moderate' : 'normal';
  return { points, category, factors };
}

/** Urgency history for one member's bookings (uses the classification stored at submission). */
export function summarizeUrgency(bookings, rules, now = Date.now()) {
  const day = 86400000;
  const withUrgency = bookings.filter((b) => b.urgency);
  const inLast = (days) => withUrgency.filter((b) => now - new Date(b.createdAt).getTime() <= days * day);
  const isUrgent = (b) => b.urgency.category !== 'normal';
  const last7 = inLast(7);
  const last30 = inLast(30);
  const urgentAll = withUrgency.filter(isUrgent).length;

  // Weekly trend for the last 12 weeks.
  const trend = Array.from({ length: 12 }, (_, i) => {
    const end = now - (11 - i) * 7 * day;
    const start = end - 7 * day;
    const inWeek = withUrgency.filter((b) => {
      const t = new Date(b.createdAt).getTime();
      return t > start && t <= end;
    });
    return {
      week: new Date(end).toLocaleDateString(undefined, { day: '2-digit', month: 'short' }),
      normal: inWeek.filter((b) => b.urgency.category === 'normal').length,
      moderate: inWeek.filter((b) => b.urgency.category === 'moderate').length,
      high: inWeek.filter((b) => b.urgency.category === 'high').length,
    };
  });

  const counts = {
    normal: withUrgency.filter((b) => b.urgency.category === 'normal').length,
    moderate: withUrgency.filter((b) => b.urgency.category === 'moderate').length,
    high: withUrgency.filter((b) => b.urgency.category === 'high').length,
  };
  const urgent30 = last30.filter(isUrgent).length;
  const dominant = counts.high >= Math.max(counts.moderate, 1) && counts.high > 0 && counts.high / Math.max(1, withUrgency.length) >= 0.3
    ? 'high'
    : (counts.high + counts.moderate) / Math.max(1, withUrgency.length) >= 0.3
      ? 'moderate'
      : 'normal';

  return {
    total: withUrgency.length,
    counts,
    urgent7: last7.filter(isUrgent).length,
    urgent30,
    total7: last7.length,
    total30: last30.length,
    urgentPct: withUrgency.length ? Math.round((urgentAll / withUrgency.length) * 100) : 0,
    repeatedUrgent: urgent30 >= rules.urgency.repeatedUrgentCount30d,
    profileCategory: dominant,
    trend,
  };
}
