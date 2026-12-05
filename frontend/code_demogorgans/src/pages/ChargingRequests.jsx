import { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, Eye, RefreshCw, XCircle } from 'lucide-react';
import Button from '../components/common/Button';
import Modal from '../components/common/Modal';
import { SelectField, TextAreaField } from '../components/common/FormField';
import { Notice, DemoDataNotice } from '../components/common/Notice';
import PageHeader, { StatStrip } from '../components/common/PageHeader';
import { AVAILABILITY_LABELS, FeasibilityBadge, FEASIBILITY_LABELS, ReviewBadge } from '../components/common/StatusBadges';
import DataTable from '../components/tables/DataTable';
import TableFilters, { matchesSearch, useTableFilters } from '../components/tables/TableFilters';
import { useAsyncData } from '../hooks/useAsyncData';
import { chargingService, ServiceError } from '../services/chargingService';
import {
  DEFAULT_EFFICIENCY,
  SOC_SOURCE_LABELS,
  assessRequest,
  formatDateTime,
  formatDuration,
  formatKw,
  formatKwh,
  formatRatio,
  formatRemaining,
} from '../utils/chargingCalculations';

const INITIAL_FILTERS = { review: 'all', feasibility: 'all' };

const REVIEW_OPTIONS = [
  { value: 'all', label: 'All reviews' },
  { value: 'pending', label: 'Pending review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];
const FEASIBILITY_OPTIONS = [
  { value: 'all', label: 'All feasibility' },
  ...Object.entries(FEASIBILITY_LABELS).map(([value, label]) => ({ value, label })),
];

function Detail({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-[#11261F]">{children}</dd>
    </div>
  );
}

function RequestReviewModal({ request, points, onClose, onDone }) {
  const canReview = request.reviewStatus === 'pending';
  const [pointId, setPointId] = useState(request.pointId ?? '');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(null);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const selectedPoint = points.find((p) => p.id === pointId) ?? null;
  // Live preview so the manager sees the effect of changing the point before approving.
  const preview = canReview
    ? assessRequest({ request: { ...request, pointId: pointId || null }, ev: request.ev, point: selectedPoint })
    : request.assessment;
  const blocked = ['incomplete', 'invalid', 'no_charge_needed'].includes(preview.feasibility);

  const pointOptions = points
    .filter((p) => p.status === 'in_service')
    .map((p) => ({
      value: p.id,
      label: `${p.id} · ${formatKw(p.maxPowerKw)} max · ${AVAILABILITY_LABELS[p.availability]}`,
    }));

  async function submit(decision) {
    setError(null);
    setFieldErrors({});
    if (decision === 'rejected' && note.trim().length < 5) {
      setFieldErrors({ note: 'Add a short reason (at least 5 characters) when rejecting.' });
      return;
    }
    setSubmitting(decision);
    try {
      const result = await chargingService.reviewRequest(request.id, { decision, note, pointId: pointId || null });
      onDone(decision, result);
    } catch (err) {
      if (err instanceof ServiceError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else {
        setError('Something went wrong while saving the review. Please try again.');
      }
      setSubmitting(null);
    }
  }

  return (
    <Modal isOpen onClose={submitting ? () => {} : onClose} title={`${canReview ? 'Review' : 'Request'} ${request.id}`} size="lg">
      <div className="space-y-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <Detail label="Resident">
            {request.resident?.displayName ?? '—'} <span className="text-slate-500">· {request.resident?.unit ?? '—'}</span>
          </Detail>
          <Detail label="Vehicle">{request.ev?.vehicleLabel ?? 'Removed EV'}</Detail>
          <Detail label="Battery capacity">{formatKwh(request.ev?.batteryCapacityKwh)}</Detail>
          <Detail label="Current → target SOC">
            {request.currentSoc}% → {request.targetSoc}%
          </Detail>
          <Detail label="SOC source">{SOC_SOURCE_LABELS[request.socSource] ?? 'Unknown'}</Detail>
          <Detail label="Departure">
            {formatDateTime(request.departureTime)} <span className="text-slate-500">({formatRemaining(request.departureTime)})</span>
          </Detail>
        </dl>

        {canReview && (
          <SelectField
            id="review-point"
            label="Charging point"
            required
            value={pointId}
            onChange={(e) => setPointId(e.target.value)}
            options={pointOptions}
            placeholder="Select a charging point"
            error={fieldErrors.pointId}
            hint="Only points that are in service are listed. Power limits come from the point and the EV profile."
          />
        )}

        <section aria-labelledby="calc-heading" className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="calc-heading" className="text-sm font-semibold text-[#11261F]">
              Calculated estimate
            </h3>
            <FeasibilityBadge value={preview.feasibility} />
          </div>
          {blocked ? (
            <p className="mt-2 text-sm text-slate-700">{preview.reason}</p>
          ) : (
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <Detail label="Battery-side energy">{formatKwh(preview.requiredBatteryKwh)}</Detail>
              <Detail label={`Grid-side energy (η ${DEFAULT_EFFICIENCY})`}>{formatKwh(preview.requiredGridKwh)}</Detail>
              <Detail label="Usable station power">{formatKw(preview.stationPowerKw)}</Detail>
              <Detail label="Estimated time needed">{formatDuration(preview.estimatedHours)}</Detail>
              <Detail label="Time remaining">{formatDuration(preview.remainingHours)}</Detail>
              <Detail label="Urgency ratio">{formatRatio(preview.urgencyRatio)}</Detail>
              {preview.shortfallKwh > 0 && (
                <>
                  <Detail label="Estimated shortfall">{formatKwh(preview.shortfallKwh)}</Detail>
                  <Detail label="Achievable SOC (est.)">~{preview.achievableSoc}%</Detail>
                </>
              )}
            </dl>
          )}
          <p className="mt-3 text-xs text-slate-500">
            Estimate only: constant power at the lower of the point and EV limits, no charging-taper profile. Urgency ratio = time needed ÷ time remaining.
            The priority rank is a provisional demo ordering (highest ratio first, then longest wait); the approved project priority formula replaces it
            when the backend is connected.
          </p>
        </section>

        {canReview && ['infeasible', 'at_risk'].includes(preview.feasibility) && (
          <Notice tone="warning" title={preview.feasibility === 'infeasible' ? 'Target is not expected to be reached' : 'Little time buffer'}>
            You can still approve. The request will be queued with its deadline risk visible, and the target SOC is not guaranteed.
          </Notice>
        )}

        {!canReview && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <ReviewBadge value={request.reviewStatus} />
            <span className="text-slate-600">Reviewed {formatDateTime(request.reviewedAt)}</span>
            {request.reviewNote && <span className="text-slate-700">· “{request.reviewNote}”</span>}
          </div>
        )}

        {canReview && (
          <TextAreaField
            id="review-note"
            label="Review note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            error={fieldErrors.note}
            hint="Required when rejecting. Shared with the resident if resident notifications are enabled."
            maxLength={240}
          />
        )}

        {error && <Notice tone="danger">{error}</Notice>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={Boolean(submitting)}>
            {canReview ? 'Cancel' : 'Close'}
          </Button>
          {canReview && (
            <>
              <Button variant="danger" onClick={() => submit('rejected')} loading={submitting === 'rejected'} disabled={Boolean(submitting)}>
                <XCircle className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Reject
              </Button>
              <Button
                variant="primary"
                onClick={() => submit('approved')}
                loading={submitting === 'approved'}
                disabled={Boolean(submitting) || blocked || !pointId}
              >
                <CheckCircle2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Approve
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default function ChargingRequests() {
  const requests = useAsyncData(() => chargingService.listRequests(), []);
  const points = useAsyncData(() => chargingService.listChargingPoints(), []);
  const [selectedId, setSelectedId] = useState(null);
  const [notice, setNotice] = useState(null);
  const { search, setSearch, filters, setFilter, reset, isFiltered } = useTableFilters(INITIAL_FILTERS);

  const rows = requests.data ?? [];
  const selected = rows.find((r) => r.id === selectedId) ?? null;

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          matchesSearch([r.id, r.resident?.displayName, r.resident?.unit, r.ev?.vehicleLabel, r.pointId], search) &&
          (filters.review === 'all' || r.reviewStatus === filters.review) &&
          (filters.feasibility === 'all' || r.assessment.feasibility === filters.feasibility),
      ),
    [rows, search, filters],
  );

  const stats = useMemo(
    () => [
      { label: 'Total requests', value: rows.length },
      { label: 'Pending review', value: rows.filter((r) => r.reviewStatus === 'pending').length, tone: 'warning' },
      {
        label: 'Open with deadline risk',
        value: rows.filter((r) => ['at_risk', 'infeasible'].includes(r.assessment.feasibility) && r.reviewStatus !== 'rejected').length,
        tone: 'danger',
      },
      { label: 'Approved', value: rows.filter((r) => r.reviewStatus === 'approved').length, tone: 'success' },
    ],
    [rows],
  );

  const columns = useMemo(
    () => [
      {
        key: 'id',
        header: 'Request',
        mobilePrimary: true,
        sortable: true,
        sortValue: (r) => r.createdAt,
        render: (r) => (
          <div>
            <div className="font-medium text-[#11261F]">{r.id}</div>
            <div className="text-xs text-slate-500">Submitted {formatDateTime(r.createdAt)}</div>
          </div>
        ),
      },
      {
        key: 'resident',
        header: 'Resident / EV',
        sortable: true,
        sortValue: (r) => r.resident?.displayName ?? null,
        render: (r) => (
          <div>
            <div className="text-[#11261F]">{r.resident?.displayName ?? '—'}</div>
            <div className="text-xs text-slate-500">
              {r.resident?.unit ?? '—'} · {r.ev?.vehicleLabel ?? 'Removed EV'}
            </div>
          </div>
        ),
      },
      {
        key: 'soc',
        header: 'SOC',
        render: (r) => (
          <div>
            <div className="whitespace-nowrap">
              {r.currentSoc}% → {r.targetSoc}%
            </div>
            <div className="text-xs text-slate-500">{SOC_SOURCE_LABELS[r.socSource]}</div>
          </div>
        ),
      },
      {
        key: 'departure',
        header: 'Departure',
        sortable: true,
        sortValue: (r) => r.departureTime,
        render: (r) => (
          <div>
            <div className="whitespace-nowrap">{formatDateTime(r.departureTime)}</div>
            <div className="text-xs text-slate-500">{formatRemaining(r.departureTime)}</div>
          </div>
        ),
      },
      {
        key: 'energy',
        header: 'Required energy',
        sortable: true,
        sortValue: (r) => r.assessment.requiredBatteryKwh || null,
        render: (r) =>
          r.assessment.requiredBatteryKwh ? (
            <div>
              <div className="whitespace-nowrap">{formatKwh(r.assessment.requiredBatteryKwh)} battery</div>
              <div className="text-xs text-slate-500">{formatKwh(r.assessment.requiredGridKwh)} grid</div>
            </div>
          ) : (
            '—'
          ),
      },
      {
        key: 'priority',
        header: 'Urgency / priority',
        sortable: true,
        sortValue: (r) => r.priorityRank,
        render: (r) => (
          <div>
            <div className="whitespace-nowrap" title="Urgency ratio = estimated charging time ÷ time remaining">
              {formatRatio(r.assessment.urgencyRatio)}
            </div>
            <div className="text-xs text-slate-500">{r.priorityRank ? `Rank #${r.priorityRank} (provisional)` : 'Not ranked'}</div>
          </div>
        ),
      },
      {
        key: 'feasibility',
        header: 'Feasibility',
        sortable: true,
        sortValue: (r) => r.assessment.feasibility,
        render: (r) => {
          const a = r.assessment;
          return (
            <div className="space-y-1">
              <FeasibilityBadge value={a.feasibility} />
              {a.estimatedHours != null && a.feasibility !== 'closed' && (
                <div className="text-xs text-slate-500">
                  Needs ~{formatDuration(a.estimatedHours)} · {formatDuration(Math.max(a.remainingHours ?? 0, 0))} left
                  {a.shortfallKwh > 0 && ` · short ~${formatKwh(a.shortfallKwh)}`}
                </div>
              )}
              {['incomplete', 'invalid'].includes(a.feasibility) && <div className="max-w-[14rem] text-xs text-slate-500">{a.reason}</div>}
            </div>
          );
        },
      },
      {
        key: 'review',
        header: 'Review',
        sortable: true,
        sortValue: (r) => r.reviewStatus,
        render: (r) => <ReviewBadge value={r.reviewStatus} />,
      },
      {
        key: 'actions',
        header: 'Actions',
        isActions: true,
        render: (r) => (
          <Button
            size="sm"
            variant={r.reviewStatus === 'pending' ? 'primary' : 'secondary'}
            onClick={() => setSelectedId(r.id)}
            aria-label={`${r.reviewStatus === 'pending' ? 'Review' : 'View'} request ${r.id}`}
          >
            {r.reviewStatus === 'pending' ? 'Review' : (
              <>
                <Eye className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Details
              </>
            )}
          </Button>
        ),
      },
    ],
    [],
  );

  const handleDone = (decision, result) => {
    setSelectedId(null);
    setNotice({
      tone: 'success',
      text:
        decision === 'approved'
          ? `Request ${result.id} approved and queued. Power allocation is decided by the backend scheduler.`
          : `Request ${result.id} rejected.`,
    });
    requests.refetch();
    points.refetch();
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Charging requests"
        description="Review SOC-based requests, check the calculated energy, urgency and deadline feasibility, then approve or reject."
        actions={
          <Button variant="secondary" size="sm" onClick={requests.refetch} loading={requests.loading && rows.length > 0}>
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        }
      />
      <DemoDataNotice>SOC values are user-provided and are not verified vehicle telemetry. </DemoDataNotice>
      {notice && (
        <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}
      <StatStrip items={stats} />
      <TableFilters
        search={{
          value: search,
          onChange: setSearch,
          label: 'Search requests',
          placeholder: 'Request ID, resident, unit, vehicle or point',
        }}
        filters={[
          { key: 'review', label: 'Review status', value: filters.review, onChange: (v) => setFilter('review', v), options: REVIEW_OPTIONS },
          { key: 'feasibility', label: 'Feasibility', value: filters.feasibility, onChange: (v) => setFilter('feasibility', v), options: FEASIBILITY_OPTIONS },
        ]}
        onReset={reset}
        isFiltered={isFiltered}
        resultLabel={rows.length ? `${filtered.length} of ${rows.length} requests` : undefined}
      />
      <DataTable
        caption="Charging requests"
        rows={filtered}
        columns={columns}
        getRowId={(r) => r.id}
        loading={requests.loading}
        error={requests.error}
        onRetry={requests.refetch}
        isFiltered={isFiltered}
        defaultSort={{ key: 'priority', direction: 'asc' }}
        emptyState={{
          icon: ClipboardList,
          title: 'No charging requests',
          description: 'Requests submitted by residents or entered by managers will appear here.',
        }}
      />
      {selected && (
        <RequestReviewModal
          key={selected.id}
          request={selected}
          points={points.data ?? []}
          onClose={() => setSelectedId(null)}
          onDone={handleDone}
        />
      )}
    </div>
  );
}