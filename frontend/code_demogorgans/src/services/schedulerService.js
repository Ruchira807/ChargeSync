/**
 * MOCK SCHEDULER API (stand-in for the FastAPI backend).
 *
 * The real scheduling (priority scheduler, MILP, fairness, feasibility) is a backend responsibility.
 * Everything returned here is a pre-baked, clearly labelled DEMO payload shaped like the data the
 * backend is expected to supply. The frontend only displays it and may ask for a refresh.
 * IDs match the Phase 5 demo sessions/requests.
 */
const LATENCY_MS = 400;
const REFRESH_COOLDOWN_MS = 60000;
const delay = (ms = LATENCY_MS) => new Promise((resolve) => setTimeout(resolve, ms));
const NOW = Date.now();
const at = (minutes) => new Date(NOW + minutes * 60000).toISOString();

export class SchedulerServiceError extends Error {
  constructor(message, { code = 'ERROR', retryAfterSec = null } = {}) {
    super(message);
    this.name = 'SchedulerServiceError';
    this.code = code;
    this.retryAfterSec = retryAfterSec;
  }
}

const state = {
  lastRefreshRequestAt: 0,
  status: { state: 'idle', lastRunAt: at(-6), nextRunAt: at(9), intervalMinutes: 15 },
  acknowledged: new Set(),
  refreshCount: 0,
};

const allocations = [
  { sessionId: 'S-2001', requestId: 'R-1001', vehicleLabel: 'Tata Nexon EV Max', unit: 'A-101', pointId: 'CP-01', sessionState: 'charging', priorityRank: 3, urgencyScore: 0.36, waitingMinutes: 200, tieBreakApplied: false, allocatedKw: 7.2, previousAllocatedKw: 7.2, maxUsableKw: 7.2, minOperatingKw: 1.4, feasibility: 'feasible', shortfallKwh: 0, achievableSoc: null, reason: 'Allocated at the lower of point and vehicle limit.' },
  { sessionId: 'S-2002', requestId: 'R-1002', vehicleLabel: 'MG ZS EV', unit: 'A-204', pointId: 'CP-02', sessionState: 'charging', priorityRank: 1, urgencyScore: 1.36, waitingMinutes: 260, tieBreakApplied: false, allocatedKw: 5.0, previousAllocatedKw: 7.4, maxUsableKw: 7.4, minOperatingKw: 1.4, feasibility: 'infeasible', shortfallKwh: 8.2, achievableSoc: 84, reason: 'Reduced to stay within planning headroom. Highest urgency, but headroom cannot cover its maximum.' },
  { sessionId: 'S-2003', requestId: 'R-1003', vehicleLabel: 'Hyundai Kona Electric', unit: 'B-302', pointId: 'CP-03', sessionState: 'paused', priorityRank: 2, urgencyScore: 0.42, waitingMinutes: 120, tieBreakApplied: false, allocatedKw: 0, previousAllocatedKw: 4.0, maxUsableKw: 7.2, minOperatingKw: 1.4, feasibility: 'at_risk', shortfallKwh: 0, achievableSoc: null, reason: 'Remaining headroom is below the 1.4 kW minimum operating power, so the session is paused.' },
  { sessionId: 'S-2004', requestId: 'R-1004', vehicleLabel: 'Tata Tiago EV', unit: 'B-105', pointId: 'CP-04', sessionState: 'queued', priorityRank: 4, urgencyScore: 0.36, waitingMinutes: 90, tieBreakApplied: true, allocatedKw: 0, previousAllocatedKw: 0, maxUsableKw: 3.3, minOperatingKw: 1.1, feasibility: 'feasible', shortfallKwh: 0, achievableSoc: null, reason: 'Equal urgency with S-2001; S-2001 has waited longer (tie-break), so this session stays queued.' },
];

const pendingRequests = [
  { requestId: 'R-1006', vehicleLabel: 'BYD Atto 3', unit: 'C-207', pointId: 'CP-06', priorityRank: null, feasibility: 'infeasible', shortfallKwh: 27.9, achievableSoc: 46, suggestion: 'Departure is too soon for the target. A target near 46% or a later departure would be feasible. The request is not changed automatically.' },
  { requestId: 'R-1005', vehicleLabel: 'Mahindra XUV400', unit: 'C-401', pointId: 'CP-05', priorityRank: null, feasibility: 'feasible', shortfallKwh: 0, achievableSoc: null, suggestion: null },
];

const reallocationHistory = [
  { id: 'RA-0412', at: at(-6), trigger: 'periodic', method: 'priority', changes: [], totalBeforeKw: 12.2, totalAfterKw: 12.2, headroomKw: 12.4, note: 'No change above the reallocation threshold.' },
  { id: 'RA-0411', at: at(-21), trigger: 'headroom_change', method: 'priority', changes: [{ sessionId: 'S-2002', fromKw: 7.4, toKw: 5.0 }, { sessionId: 'S-2003', fromKw: 4.0, toKw: 0 }], totalBeforeKw: 18.6, totalAfterKw: 12.2, headroomKw: 12.4, note: 'Building load rose; headroom fell from 18.6 kW to 12.4 kW.' },
  { id: 'RA-0410', at: at(-52), trigger: 'new_request', method: 'milp', changes: [{ sessionId: 'S-2003', fromKw: 0, toKw: 4.0 }, { sessionId: 'S-2001', fromKw: 7.2, toKw: 7.2 }], totalBeforeKw: 14.6, totalAfterKw: 18.6, headroomKw: 18.6, note: 'MILP result applied after the new request.' },
  { id: 'RA-0409', at: at(-95), trigger: 'new_request', method: 'priority', changes: [{ sessionId: 'S-2002', fromKw: 7.4, toKw: 7.4 }], totalBeforeKw: 7.2, totalAfterKw: 14.6, headroomKw: 18.0, note: 'Priority scheduler used because the MILP run did not finish (see run OPT-0207).' },
  { id: 'RA-0408', at: at(-150), trigger: 'session_ended', method: 'priority', changes: [{ sessionId: 'S-2001', fromKw: 3.6, toKw: 7.2 }], totalBeforeKw: 3.6, totalAfterKw: 7.2, headroomKw: 17.2, note: 'Power released by a finished session was redistributed.' },
];

const optimizationRuns = [
  { id: 'OPT-0209', startedAt: at(-52), trigger: 'new_request', status: 'success', durationSec: 2.4, objectiveValue: 14.8, fallbackUsed: false, summary: 'Optimal solution found; applied as RA-0410.', errorMessage: null },
  { id: 'OPT-0208', startedAt: at(-21), trigger: 'headroom_change', status: 'success', durationSec: 1.9, objectiveValue: 21.3, fallbackUsed: false, summary: 'Solution did not improve on the priority allocation; priority result kept.', errorMessage: null },
  { id: 'OPT-0207', startedAt: at(-95), trigger: 'new_request', status: 'timeout', durationSec: 10.0, objectiveValue: null, fallbackUsed: true, summary: 'Stopped at the solver time limit.', errorMessage: 'Solver time limit reached (10 s). No solution returned.' },
  { id: 'OPT-0206', startedAt: at(-188), trigger: 'periodic', status: 'failed', durationSec: 0.7, objectiveValue: null, fallbackUsed: true, summary: 'Model could not be built.', errorMessage: 'Infeasible model: no valid allocation satisfies charger minimum power limits.' },
];

const notificationsSeed = [
  { id: 'N-31', severity: 'warning', at: at(-95), runId: 'OPT-0207', title: 'MILP run timed out', message: 'Solver time limit reached (10 s). The backend reports that priority scheduling continued.', fallbackUsed: true },
  { id: 'N-30', severity: 'warning', at: at(-188), runId: 'OPT-0206', title: 'MILP run failed', message: 'Infeasible model: no valid allocation satisfies charger minimum power limits. The backend reports that priority scheduling continued.', fallbackUsed: true },
];

function snapshot() {
  return {
    generatedAt: new Date().toISOString(),
    source: 'simulated',
    capabilities: { refreshSupported: true, refreshCooldownSec: REFRESH_COOLDOWN_MS / 1000 },
    status: { ...state.status },
    priorityScheduler: {
      role: 'primary',
      planningHeadroomKw: 12.4,
      planningHeadroomBasis: 'forecast',
      totalAllocatedKw: allocations.reduce((s, a) => s + a.allocatedKw, 0),
      lastResult: 'Allocations published for the current 15-minute interval.',
    },
    milp: {
      role: 'secondary',
      status: 'standby',
      lastRunAt: optimizationRuns[0].startedAt,
      lastRunStatus: optimizationRuns[0].status,
      solver: 'PuLP + CBC (demo label)',
      timeLimitSec: 10,
      objective: 'Minimise weighted unmet charging demand',
      triggers: ['New charging request', 'Significant headroom change', 'Potential missed deadline', 'Periodic run, if feasible'],
    },
    allocations: allocations.map((a) => ({ ...a })),
    pendingRequests: pendingRequests.map((r) => ({ ...r })),
    notifications: notificationsSeed.map((n) => ({ ...n, acknowledged: state.acknowledged.has(n.id) })),
  };
}

export const schedulerService = {
  async getOverview() {
    await delay();
    return snapshot();
  },
  async getReallocationHistory() {
    await delay(300);
    return reallocationHistory.map((r) => ({ ...r, changes: r.changes.map((c) => ({ ...c })) }));
  },
  async getOptimizationRuns() {
    await delay(300);
    return optimizationRuns.map((r) => ({ ...r }));
  },
  /** Asks the backend to re-run scheduling. The frontend never runs the algorithm itself. */
  async requestSchedulingRefresh({ reason = '' } = {}) {
    await delay(500);
    const since = Date.now() - state.lastRefreshRequestAt;
    if (state.status.state !== 'idle') {
      throw new SchedulerServiceError('A scheduling run is already in progress.', { code: 'BUSY' });
    }
    if (since < REFRESH_COOLDOWN_MS) {
      const retryAfterSec = Math.ceil((REFRESH_COOLDOWN_MS - since) / 1000);
      throw new SchedulerServiceError(`A refresh was requested recently. Try again in ${retryAfterSec} s.`, { code: 'COOLDOWN', retryAfterSec });
    }
    state.lastRefreshRequestAt = Date.now();
    state.refreshCount += 1;
    state.status = { ...state.status, state: 'refresh_requested' };
    // Simulated backend completing the run; a real backend does this work itself.
    setTimeout(() => {
      const finished = new Date();
      state.status = { state: 'idle', lastRunAt: finished.toISOString(), nextRunAt: new Date(finished.getTime() + 15 * 60000).toISOString(), intervalMinutes: 15 };
      reallocationHistory.unshift({
        id: `RA-${String(412 + state.refreshCount).padStart(4, '0')}`,
        at: finished.toISOString(),
        trigger: 'manual_refresh',
        method: 'priority',
        changes: [],
        totalBeforeKw: 12.2,
        totalAfterKw: 12.2,
        headroomKw: 12.4,
        note: reason ? `Manager request: ${reason}` : 'Manager-requested refresh. No change above the reallocation threshold.',
      });
    }, 3000);
    return { accepted: true, requestId: `RF-${state.refreshCount}`, message: 'Refresh request accepted. The backend will run the scheduler and publish results when it completes.' };
  },
  async acknowledgeNotification(id) {
    await delay(250);
    if (!notificationsSeed.some((n) => n.id === id)) throw new SchedulerServiceError('Notification not found.', { code: 'NOT_FOUND' });
    state.acknowledged.add(id);
    return { id, acknowledged: true };
  },
};

export default schedulerService;