import { useMemo, useState } from 'react';
import { Activity, Plug, PlugZap, RefreshCw, XCircle } from 'lucide-react';
import Button from '../components/common/Button';
import ConfirmDialog from '../components/common/ConfirmDialog';
import { Notice, DemoDataNotice } from '../components/common/Notice';
import PageHeader, { StatStrip } from '../components/common/PageHeader';
import { SESSION_RISK_LABELS, SessionRiskBadge, SessionStateBadge } from '../components/common/StatusBadges';
import DataTable from '../components/tables/DataTable';
import TableFilters, { matchesSearch, useTableFilters } from '../components/tables/TableFilters';
import { useAsyncData } from '../hooks/useAsyncData';
import { chargingService, ServiceError } from '../services/chargingService';
import { formatDateTime, formatDuration, formatKw, formatKwh } from '../utils/chargingCalculations';

const TABS = [
  { key: 'all', label: 'All', states: null },
  { key: 'active', label: 'Active', states: ['charging'] },
  { key: 'queued', label: 'Queued', states: ['queued'] },
  { key: 'paused', label: 'Paused', states: ['paused'] },
  { key: 'completed', label: 'Completed', states: ['target_reached', 'completed'] },
  { key: 'cancelled', label: 'Cancelled', states: ['cancelled'] },
];
const CANCELLABLE = ['queued', 'charging', 'paused'];
const INITIAL_FILTERS = { risk: 'all' };
const RISK_OPTIONS = [
  { value: 'all', label: 'All outcomes' },
  ...['feasible', 'at_risk', 'infeasible', 'target_reached', 'target_met', 'ended_below_target'].map((value) => ({
    value,
    label: SESSION_RISK_LABELS[value] ?? value,
  })),
];

function ProgressBar({ value, label }) {
  const pct = Math.round(value);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className="h-2 w-28 overflow-hidden rounded-full bg-slate-200"
    >
      <div className="h-full rounded-full bg-[#059669] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${pct}%` }} />
    </div>
  );
}

function RiskDetail({ risk }) {
  if (risk.assessment && ['feasible', 'at_risk', 'infeasible'].includes(risk.kind)) {
    const a = risk.assessment;
    return (
      <p className="mt-1 max-w-[15rem] text-xs text-slate-500">
        Needs ~{formatDuration(a.estimatedHours)} · {formatDuration(Math.max(a.remainingHours ?? 0, 0))} left
        {a.shortfallKwh > 0 && ` · short ~${formatKwh(a.shortfallKwh)}`}
        <br />
        Estimated at {risk.powerBasis === 'allocated' ? 'current allocation' : 'maximum usable power'}
      </p>
    );
  }
  if (risk.kind === 'ended_below_target') return <p className="mt-1 text-xs text-slate-500">Unmet ~{formatKwh(risk.unmetKwh)}</p>;
  return null;
}

export default function ChargingSessions() {
  const sessions = useAsyncData(() => chargingService.listSessions(), []);
  const [tab, setTab] = useState('all');
  const [notice, setNotice] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState(null);
  const { search, setSearch, filters, setFilter, reset, isFiltered } = useTableFilters(INITIAL_FILTERS);

  const rows = sessions.data ?? [];
  const activeTab = TABS.find((t) => t.key === tab) ?? TABS[0];
  const counts = useMemo(
    () => Object.fromEntries(TABS.map((t) => [t.key, t.states ? rows.filter((r) => t.states.includes(r.state)).length : rows.length])),
    [rows],
  );
  const totalAllocated = rows.filter((r) => r.state === 'charging').reduce((sum, r) => sum + r.allocatedKw, 0);

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!activeTab.states || activeTab.states.includes(r.state)) &&
          matchesSearch([r.id, r.requestId, r.pointId, r.resident?.displayName, r.resident?.unit, r.ev?.vehicleLabel], search) &&
          (filters.risk === 'all' || r.risk.kind === filters.risk),
      ),
    [rows, activeTab, search, filters],
  );

  const columns = useMemo(
    () => [
      {
        key: 'id',
        header: 'Session',
        mobilePrimary: true,
        sortable: true,
        render: (s) => (
          <div>
            <div className="font-medium text-[#11261F]">{s.id}</div>
            <div className="text-xs text-slate-500">Request {s.requestId}</div>
          </div>
        ),
      },
      {
        key: 'vehicle',
        header: 'Vehicle / resident',
        sortable: true,
        sortValue: (s) => s.ev?.vehicleLabel ?? null,
        render: (s) => (
          <div>
            <div className="text-[#11261F]">{s.ev?.vehicleLabel ?? 'Removed EV'}</div>
            <div className="text-xs text-slate-500">
              {s.resident?.displayName ?? '—'} · {s.resident?.unit ?? '—'}
            </div>
          </div>
        ),
      },
      {
        key: 'point',
        header: 'Point / connection',
        sortable: true,
        sortValue: (s) => s.pointId,
        render: (s) => (
          <div>
            <div className="text-[#11261F]">{s.pointId}</div>
            <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
              {s.connected ? <PlugZap className="h-3 w-3" aria-hidden="true" /> : <Plug className="h-3 w-3" aria-hidden="true" />}
              {s.connected ? 'Plugged in' : 'Not plugged in'}
            </div>
          </div>
        ),
      },
      { key: 'state', header: 'State', sortable: true, render: (s) => <SessionStateBadge value={s.state} /> },
      {
        key: 'progress',
        header: 'Progress',
        sortable: true,
        sortValue: (s) => s.progressPct,
        render: (s) => (
          <div className="space-y-1">
            <ProgressBar value={s.progressPct} label={`Session ${s.id} progress`} />
            <div className="whitespace-nowrap text-xs text-slate-500">
              {s.currentSoc}% → {s.targetSoc}% · {Math.round(s.progressPct)}%
            </div>
          </div>
        ),
      },
      {
        key: 'power',
        header: 'Allocated power',
        sortable: true,
        sortValue: (s) => s.allocatedKw,
        render: (s) => (
          <div>
            <div className="whitespace-nowrap">{formatKw(s.allocatedKw)}</div>
            <div className="text-xs text-slate-500">Demo allocation</div>
          </div>
        ),
      },
      {
        key: 'energy',
        header: 'Energy (est.)',
        sortable: true,
        sortValue: (s) => s.deliveredKwh,
        render: (s) => (
          <div>
            <div className="whitespace-nowrap">{formatKwh(s.deliveredKwh)} delivered</div>
            {!['completed', 'cancelled'].includes(s.state) && (
              <div className="text-xs text-slate-500">~{formatKwh(s.remainingGridKwh)} grid to go</div>
            )}
          </div>
        ),
      },
      {
        key: 'times',
        header: 'Start / end',
        sortable: true,
        sortValue: (s) => s.startTime ?? s.endTime,
        render: (s) => (
          <div className="whitespace-nowrap text-xs">
            <div>Start: {formatDateTime(s.startTime)}</div>
            <div className="text-slate-500">End: {formatDateTime(s.endTime)}</div>
          </div>
        ),
      },
      {
        key: 'risk',
        header: 'Target / deadline',
        sortable: true,
        sortValue: (s) => s.risk.kind,
        render: (s) => (
          <div>
            <SessionRiskBadge value={s.risk.kind} />
            <RiskDetail risk={s.risk} />
            <div className="mt-1 text-xs text-slate-500">Departs {formatDateTime(s.departureTime)}</div>
          </div>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        isActions: true,
        render: (s) =>
          CANCELLABLE.includes(s.state) ? (
            <Button size="sm" variant="secondary" onClick={() => { setCancelError(null); setCancelTarget(s); }} aria-label={`Cancel session ${s.id}`}>
              <XCircle className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Cancel
            </Button>
          ) : (
            <span className="text-xs text-slate-400">—</span>
          ),
      },
    ],
    [],
  );

  async function confirmCancel() {
    setCancelling(true);
    setCancelError(null);
    try {
      await chargingService.cancelSession(cancelTarget.id);
      setNotice({ tone: 'success', text: `Session ${cancelTarget.id} marked as cancelled.` });
      setCancelTarget(null);
      sessions.refetch();
    } catch (err) {
      setCancelError(err instanceof ServiceError ? err.message : 'Could not cancel the session. Please try again.');
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Charging sessions"
        description="Queued, active, paused and finished sessions with progress, allocation and deadline status."
        actions={
          <Button variant="secondary" size="sm" onClick={sessions.refetch} loading={sessions.loading && rows.length > 0}>
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        }
      />
      <DemoDataNotice>
        Allocated power and SOC progress are simulated values. Cancelling records a software state only; releasing power is the backend scheduler’s job.{' '}
      </DemoDataNotice>
      {notice && (
        <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}
      <StatStrip
        items={[
          { label: 'Charging now', value: counts.active, tone: 'success' },
          { label: 'Queued / paused', value: counts.queued + counts.paused, tone: 'warning' },
          { label: 'Total allocated (demo)', value: formatKw(totalAllocated) },
          { label: 'Finished', value: counts.completed + counts.cancelled },
        ]}
      />

      <div role="tablist" aria-label="Session state" className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls="sessions-panel"
            onClick={() => setTab(t.key)}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] ${
              tab === t.key ? 'border-[#059669] text-[#059669]' : 'border-transparent text-slate-600 hover:text-[#11261F]'
            }`}
          >
            {t.label} <span className="ml-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{counts[t.key]}</span>
          </button>
        ))}
      </div>

      <div id="sessions-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="space-y-4">
        <TableFilters
          search={{ value: search, onChange: setSearch, label: 'Search sessions', placeholder: 'Session, request, point, resident or vehicle' }}
          filters={[{ key: 'risk', label: 'Target / deadline', value: filters.risk, onChange: (v) => setFilter('risk', v), options: RISK_OPTIONS }]}
          onReset={reset}
          isFiltered={isFiltered}
          resultLabel={rows.length ? `${filtered.length} of ${rows.length} sessions` : undefined}
        />
        <DataTable
          caption="Charging sessions"
          rows={filtered}
          columns={columns}
          getRowId={(s) => s.id}
          loading={sessions.loading}
          error={sessions.error}
          onRetry={sessions.refetch}
          isFiltered={isFiltered || tab !== 'all'}
          defaultSort={{ key: 'id', direction: 'asc' }}
          emptyState={{ icon: Activity, title: 'No charging sessions', description: 'Sessions are created when a charging request is approved.' }}
        />
      </div>

      <ConfirmDialog
        isOpen={Boolean(cancelTarget)}
        title={`Cancel session ${cancelTarget?.id ?? ''}?`}
        message="This records the session as cancelled in ChargeSync and cannot be undone. This interface does not switch chargers; releasing the allocation is handled by the backend scheduler."
        confirmLabel="Cancel session"
        cancelLabel="Keep session"
        loading={cancelling}
        error={cancelError}
        onConfirm={confirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}