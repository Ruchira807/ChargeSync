/* Time-of-use tariff estimate (INR). Estimates only; actual billing is a backend concern. */

export function rateAtHour(tariff, hour) {
  if (hour >= 22 || hour < 6) return tariff.offPeakRate;
  if (hour >= 18) return tariff.peakRate;
  return tariff.standardRate;
}

/**
 * Cost of drawing `gridKwh` evenly over `hours` starting at `startIso`.
 * Splits into 15-minute chunks so a charge that crosses a rate boundary is priced correctly.
 */
export function estimateCost(tariff, startIso, hours, gridKwh) {
  if (!(gridKwh > 0) || !(hours > 0)) return 0;
  const chunks = Math.max(1, Math.round(hours * 4));
  const perChunk = gridKwh / chunks;
  const start = new Date(startIso).getTime();
  let cost = 0;
  for (let i = 0; i < chunks; i += 1) {
    const hour = new Date(start + i * 15 * 60000).getHours();
    cost += perChunk * rateAtHour(tariff, hour);
  }
  return Math.round(cost * 100) / 100;
}
