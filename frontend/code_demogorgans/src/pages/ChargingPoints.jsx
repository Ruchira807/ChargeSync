import { useMemo, useState } from 'react';
import { Pencil, Plug, Plus, RefreshCw } from 'lucide-react';
import Button from '../components/common/Button';
import Modal from '../components/common/Modal';
import { SelectField, TextField } from '../components/common/FormField';
import { Notice, DemoDataNotice } from '../components/common/Notice';
import PageHeader, { StatStrip } from '../components/common/PageHeader';
import { AVAILABILITY_LABELS, AvailabilityBadge, POINT_STATUS_LABELS, PointStatusBadge } from '../components/common/StatusBadges';
import DataTable from '../components/tables/DataTable';
import TableFilters, { matchesSearch, useTableFilters } from '../components/tables/TableFilters';
import { useAsyncData } from '../hooks/useAsyncData';
import { chargingService, ServiceError, validatePoint } from '../services/chargingService';
import { formatKw } from '../utils/chargingCalculations';

const INITIAL_FILTERS = { availability: 'all', status: 'all' };
const AVAILABILITY_OPTIONS = [{ value: 'all', label: 'All availability' }, ...Object.entries(AVAILABILITY_LABELS).map(([value, label]) => ({ value, label }))];
const STATUS_FILTER_OPTIONS = [{ value: 'all', label: 'All statuses' }, ...Object.entries(POINT_STATUS_LABELS).map(([value, label]) => ({ value, label }))];
const STATUS_FORM_OPTIONS = Object.entries(POINT_STATUS_LABELS).map(([value, label]) => ({ value, label }));

function PointFormModal({ point, onClose, onSaved }) {
  const isEdit = Boolean(point);
  const [values, setValues] = useState({
    pointId: point?.id ?? '',
    maxPowerKw: point?.maxPowerKw ?? '',
    minPowerKw: point?.minPowerKw ?? '',
    status: point?.status ?? 'in_service',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const change = (key) => (e) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    setErrors((er) => ({ ...er, [key]: undefined }));
  };

  async function handleSubmit(e) {
    e.preventDefault();
    const found = validatePoint(values, { isEdit });
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const saved = isEdit ? await chargingService.updateChargingPoint(point.id, values) : await chargingService.createChargingPoint(values);
      onSaved(saved, isEdit);
    } catch (err) {
      if (err instanceof ServiceError) {
        setFormError(err.message);
        setErrors(err.fieldErrors ?? {});
      } else {
        setFormError('Could not save the charging point. Please try again.');
      }
      setSaving(false);
    }
  }

  return (
    <Modal isOpen onClose={saving ? () => {} : onClose} title={isEdit ? `Edit ${point.id}` : 'Add charging point'} size="md">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField
          id="cp-id"
          label="Charging point ID"
          required
          value={values.pointId}
          onChange={change('pointId')}
          error={errors.pointId}
          disabled={isEdit}
          placeholder="CP-09"
          hint={isEdit ? 'The ID cannot be changed.' : 'Format: CP-01'}
          autoComplete="off"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="cp-max" label="Maximum power (kW)" required type="number" inputMode="decimal" step="0.1" min="0.5" max="50" value={values.maxPowerKw} onChange={change('maxPowerKw')} error={errors.maxPowerKw} />
          <TextField
            id="cp-min"
            label="Minimum operating power (kW)"
            required
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            value={values.minPowerKw}
            onChange={change('minPowerKw')}
            error={errors.minPowerKw}
            hint="Below this the point is paused rather than throttled."
          />
        </div>
        <SelectField id="cp-status" label="Configured status" required value={values.status} onChange={change('status')} error={errors.status} options={STATUS_FORM_OPTIONS} />
        {formError && <Notice tone="danger">{formError}</Notice>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {isEdit ? 'Save changes' : 'Add point'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function ChargingPoints() {
  const points = useAsyncData(() => chargingService.listChargingPoints(), []);
  const [formState, setFormState] = useState(null);
  const [notice, setNotice] = useState(null);
  const { search, setSearch, filters, setFilter, reset, isFiltered } = useTableFilters(INITIAL_FILTERS);

  const rows = points.data ?? [];
  const filtered = useMemo(
    () =>
      rows.filter(
        (p) =>
          matchesSearch([p.id, p.assignedEv?.vehicleLabel, p.assignedEv?.unit], search) &&
          (filters.availability === 'all' || p.availability === filters.availability) &&
          (filters.status === 'all' || p.status === filters.status),
      ),
    [rows, search, filters],
  );

  const columns = useMemo(
    () => [
      { key: 'id', header: 'Point', mobilePrimary: true, sortable: true, render: (p) => <span className="font-medium text-[#11261F]">{p.id}</span> },
      {
        key: 'max',
        header: 'Power limits',
        sortable: true,
        sortValue: (p) => p.maxPowerKw,
        render: (p) => (
          <div>
            <div className="whitespace-nowrap">{formatKw(p.maxPowerKw)} max</div>
            <div className="text-xs text-slate-500">{formatKw(p.minPowerKw)} min operating</div>
          </div>
        ),
      },
      { key: 'availability', header: 'Availability', sortable: true, render: (p) => <AvailabilityBadge value={p.availability} /> },
      {
        key: 'ev',
        header: 'Assigned EV',
        sortable: true,
        sortValue: (p) => p.assignedEv?.vehicleLabel ?? null,
        render: (p) =>
          p.assignedEv ? (
            <div>
              <div className="text-[#11261F]">{p.assignedEv.vehicleLabel}</div>
              <div className="text-xs text-slate-500">{p.assignedEv.unit ?? '—'}</div>
            </div>
          ) : (
            <span className="text-slate-400">None</span>
          ),
      },
      {
        key: 'allocation',
        header: 'Current allocation',
        sortable: true,
        sortValue: (p) => p.allocationKw,
        render: (p) => {
          const pct = p.maxPowerKw > 0 ? Math.min(100, (p.allocationKw / p.maxPowerKw) * 100) : 0;
          return (
            <div className="space-y-1">
              <div className="whitespace-nowrap">{formatKw(p.allocationKw)}</div>
              <div
                role="progressbar"
                aria-label={`${p.id} allocation as share of maximum power`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(pct)}
                className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200"
              >
                <div className="h-full rounded-full bg-[#10B981]" style={{ width: `${pct}%` }} />
              </div>
              <div className="text-xs text-slate-500">Demo allocation</div>
            </div>
          );
        },
      },
      { key: 'status', header: 'Status', sortable: true, render: (p) => <PointStatusBadge value={p.status} /> },
      {
        key: 'actions',
        header: 'Actions',
        isActions: true,
        render: (p) => (
          <Button size="sm" variant="secondary" onClick={() => setFormState({ point: p })} aria-label={`Edit ${p.id}`}>
            <Pencil className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Edit
          </Button>
        ),
      },
    ],
    [],
  );

  const handleSaved = (saved, wasEdit) => {
    setFormState(null);
    setNotice({ tone: 'success', text: wasEdit ? `${saved.id} updated.` : `${saved.id} added.` });
    points.refetch();
  };

  const totalAllocation = rows.reduce((s, p) => s + p.allocationKw, 0);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Charging points"
        description="Configured limits, availability and current allocation per point. Availability is derived from session records, not read from hardware."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={points.refetch} loading={points.loading && rows.length > 0}>
              <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
            <Button size="sm" variant="primary" onClick={() => setFormState({ point: null })}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Add point
            </Button>
          </>
        }
      />
      <DemoDataNotice>Allocations are simulated and are not metered charger output. </DemoDataNotice>
      {notice && (
        <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}
      <StatStrip
        items={[
          { label: 'Charging points', value: rows.length },
          { label: 'Available', value: rows.filter((p) => p.availability === 'available').length, tone: 'success' },
          { label: 'Occupied / reserved', value: rows.filter((p) => ['occupied', 'reserved'].includes(p.availability)).length },
          { label: 'Total allocation (demo)', value: formatKw(totalAllocation) },
        ]}
      />
      <TableFilters
        search={{ value: search, onChange: setSearch, label: 'Search points', placeholder: 'Point ID, vehicle or unit' }}
        filters={[
          { key: 'availability', label: 'Availability', value: filters.availability, onChange: (v) => setFilter('availability', v), options: AVAILABILITY_OPTIONS },
          { key: 'status', label: 'Status', value: filters.status, onChange: (v) => setFilter('status', v), options: STATUS_FILTER_OPTIONS },
        ]}
        onReset={reset}
        isFiltered={isFiltered}
        resultLabel={rows.length ? `${filtered.length} of ${rows.length} points` : undefined}
      />
      <DataTable
        caption="Charging points"
        rows={filtered}
        columns={columns}
        getRowId={(p) => p.id}
        loading={points.loading}
        error={points.error}
        onRetry={points.refetch}
        isFiltered={isFiltered}
        defaultSort={{ key: 'id', direction: 'asc' }}
        emptyState={{
          icon: Plug,
          title: 'No charging points',
          description: 'Add a charging point with its maximum and minimum power so requests can be scheduled.',
          action: (
            <Button size="sm" variant="primary" onClick={() => setFormState({ point: null })}>
              Add point
            </Button>
          ),
        }}
      />
      {formState && <PointFormModal key={formState.point?.id ?? 'new'} point={formState.point} onClose={() => setFormState(null)} onSaved={handleSaved} />}
    </div>
  );
}