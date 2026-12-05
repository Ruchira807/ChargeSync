/**
 * MOCK SITE-LOAD API (stand-in for backend-supplied snapshots).
 *
 * The values are SIMULATED and labelled so (PRD 8.2). The backend, not the UI, computes headroom,
 * utilization and warnings; this mock plays that role. `setDemoScenario` lets you exercise the
 * stale / unavailable / over-limit UI states during development. Remove it when a real API exists.
 */
const LATENCY_MS = 350;
const delay = (ms = LATENCY_MS) => new Promise((resolve) => setTimeout(resolve, ms));
const STEP_MS = 5 * 60000;
const POINTS = 25; // 2 hours of 5-minute history

export const DEMO_SCENARIOS = [
  { value: 'normal', label: 'Normal (fresh data)' },
  { value: 'high_load', label: 'High building load (capacity warning)' },
  { value: 'stale', label: 'Stale readings' },
  { value: 'unavailable', label: 'Data unavailable' },
];
let scenario = 'normal';
export const setDemoScenario = (value) => {
  scenario = value;
};

const SAFE_LIMIT_KW = 150;
const RESERVE_KW = 10;
const WARN_UTIL_PCT = 85;

function baseLoadAt(ms, boost = 0) {
  const hours = new Date(ms).getHours() + new Date(ms).getMinutes() / 60;
  return 127 + boost + 7 * Math.sin(((hours - 14) / 24) * 2 * Math.PI) + 2.2 * Math.sin(ms / 900000);
}
const evLoadAt = (ms) => 11.6 + 0.9 * Math.sin(ms / 600000);
const round1 = (v) => Math.round(v * 10) / 10;

function buildSeries(endMs, boost) {
  const series = [];
  for (let i = POINTS - 1; i >= 0; i -= 1) {
    const t = endMs - i * STEP_MS;
    const building = baseLoadAt(t, boost);
    const ev = evLoadAt(t);
    series.push({ t, buildingKw: round1(building), evKw: round1(ev), totalKw: round1(building + ev) });
  }
  return series;
}

export const monitoringService = {
  async getSnapshot() {
    await delay();
    const nowMs = Date.now();
    const base = {
      facility: 'Demo campus',
      source: 'simulated',
      safeLimitKw: SAFE_LIMIT_KW,
      reserveKw: RESERVE_KW,
      warningUtilizationPct: WARN_UTIL_PCT,
      freshnessThresholdSec: 120,
    };

    if (scenario === 'unavailable') {
      return {
        ...base,
        dataStatus: 'unavailable',
        timestamp: null,
        lastSuppliedAt: new Date(nowMs - 40 * 60000).toISOString(),
        readings: null,
        series: buildSeries(nowMs - 40 * 60000, 0),
        allocatedVsMeasured: [],
        warnings: [{ id: 'W-DATA', severity: 'critical', at: new Date(nowMs - 40 * 60000).toISOString(), message: 'No site-load readings received from the upstream data source.' }],
      };
    }

    const stale = scenario === 'stale';
    const readingMs = stale ? nowMs - 12 * 60000 : nowMs - 20000;
    const boost = scenario === 'high_load' ? 17 : 0;
    const building = baseLoadAt(readingMs, boost);
    const ev = evLoadAt(readingMs);
    const total = building + ev;
    const rawHeadroom = SAFE_LIMIT_KW - building - RESERVE_KW;
    const utilization = (total / SAFE_LIMIT_KW) * 100;

    const warnings = [];
    if (stale) {
      warnings.push({ id: 'W-STALE', severity: 'warning', at: new Date(readingMs).toISOString(), message: 'Site-load readings are older than the freshness threshold. Values below are the last supplied readings.' });
    }
    if (rawHeadroom <= 0) {
      warnings.push({ id: 'W-HEADROOM', severity: 'critical', at: new Date(readingMs).toISOString(), message: `Headroom before the zero clamp is ${round1(rawHeadroom)} kW. EV headroom is 0 kW and charging is deferred by the backend policy.` });
    }
    if (utilization >= WARN_UTIL_PCT) {
      warnings.push({ id: 'W-UTIL', severity: utilization >= 100 ? 'critical' : 'warning', at: new Date(readingMs).toISOString(), message: `Total site load is ${round1(utilization)}% of the configured safe limit (warning threshold ${WARN_UTIL_PCT}%).` });
    }

    const mismatch = scenario === 'high_load';
    const allocatedVsMeasured = [
      { sessionId: 'S-2001', pointId: 'CP-01', allocatedKw: 7.2, measuredKw: 7.0, toleranceKw: 0.5, status: 'within_tolerance' },
      { sessionId: 'S-2002', pointId: 'CP-02', allocatedKw: 5.0, measuredKw: mismatch ? 6.1 : 5.3, toleranceKw: 0.5, status: mismatch ? 'exceeds_tolerance' : 'within_tolerance' },
      { sessionId: 'S-2003', pointId: 'CP-03', allocatedKw: 0, measuredKw: 0.1, toleranceKw: null, status: null },
      { sessionId: 'S-2004', pointId: 'CP-04', allocatedKw: 0, measuredKw: null, toleranceKw: null, status: null },
    ];
    if (mismatch) {
      warnings.push({ id: 'W-MISMATCH', severity: 'warning', at: new Date(readingMs).toISOString(), message: 'Measured EV power on CP-02 exceeds its allocation by more than the configured tolerance.' });
    }

    return {
      ...base,
      dataStatus: stale ? 'stale' : 'fresh',
      timestamp: new Date(readingMs).toISOString(),
      lastSuppliedAt: new Date(readingMs).toISOString(),
      readings: {
        buildingLoadKw: round1(building),
        evLoadKw: round1(ev),
        totalSiteLoadKw: round1(total),
        availableHeadroomKw: round1(Math.max(0, rawHeadroom)),
        headroomBeforeClampKw: round1(rawHeadroom),
        feederUtilizationPct: round1(utilization),
      },
      series: buildSeries(readingMs, boost),
      allocatedVsMeasured,
      warnings,
    };
  },
};

export default monitoringService;