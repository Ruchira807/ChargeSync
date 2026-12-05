import { useMemo, useState } from 'react';
import { Car, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import Button from '../components/common/Button';
import ConfirmDialog from '../components/common/ConfirmDialog';
import Modal from '../components/common/Modal';
import { SelectField, TextField } from '../components/common/FormField';
import { Notice, DemoDataNotice } from '../components/common/Notice';
import PageHeader, { StatStrip } from '../components/common/PageHeader';
import DataTable from '../components/tables/DataTable';
import TableFilters, { matchesSearch, useTableFilters } from '../components/tables/TableFilters';
import { useAsyncData } from '../hooks/useAsyncData';
import { chargingService, ServiceError, validateEV } from '../services/chargingService';
import { formatKw, formatKwh } from '../utils/chargingCalculations';

const INITIAL_FILTERS = { usage: 'all' };
const USAGE_OPTIONS = [
  { value: 'all', label: 'All EVs' },
  { value: 'in_use', label: 'Open session / request' },
  { value: 'idle', label: 'No open activity' },
];

function EVFormModal({ ev, residents, onClose, onSaved }) {
  const isEdit = Boolean(ev);
  const [values, setValues] = useState({
    vehicleLabel: ev?.vehicleLabel ?? '',
    batteryCapacityKwh: ev?.batteryCapacityKwh ?? '',
    maxChargePowerKw: ev?.maxChargePowerKw ?? '',
    residentId: ev?.residentId ?? '',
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
    const found = validateEV(values);
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const saved = isEdit ? await chargingService.updateEV(ev.id, values) : await chargingService.createEV(values);
      onSaved(saved, isEdit);
    } catch (err) {
      if (err instanceof ServiceError) {
        setFormError(err.message);
        setErrors(err.fieldErrors ?? {});
      } else {
        setFormError('Could not save the EV. Please try again.');
      }
      setSaving(false);
    }
  }

  return (
    <Modal isOpen onClose={saving ? () => {} : onClose} title={isEdit ? `Edit ${ev.vehicleLabel}` : 'Register EV'} size="md">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField
          id="ev-label"
          label="Vehicle make and model"
          required
          value={values.vehicleLabel}
          onChange={change('vehicleLabel')}
          error={errors.vehicleLabel}
          hint="Registration plates are not stored."
          maxLength={60}
          autoComplete="off"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="ev-capacity"
            label="Battery capacity (kWh)"
            required
            type="number"
            inputMode="decimal"
            step="0.1"
            min="5"
            max="250"
            value={values.batteryCapacityKwh}
            onChange={change('batteryCapacityKwh')}
            error={errors.batteryCapacityKwh}
          />
          <TextField
            id="ev-maxpower"
            label="Max charging power (kW)"
            required
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0.5"
            max="50"
            value={values.maxChargePowerKw}
            onChange={change('maxChargePowerKw')}
            error={errors.maxChargePowerKw}
            hint="Highest power the vehicle accepts."
          />
        </div>
        <SelectField
          id="ev-resident"
          label="Assigned resident"
          required
          value={values.residentId}
          onChange={change('residentId')}
          error={errors.residentId}
          placeholder="Select a resident"
          options={residents.map((r) => ({ value: r.id, label: `${r.displayName} · ${r.unit}` }))}
        />
        {formError && <Notice tone="danger">{formError}</Notice>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {isEdit ? 'Save changes' : 'Register EV'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function EVManagement() {
  const evs = useAsyncData(() => chargingService.listEVs(), []);
  const residents = useAsyncData(() => chargingService.listResidents(), []);
  const [formState, setFormState] = useState(null); // { ev } | null
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [notice, setNotice] = useState(null);
  const { search, setSearch, filters, setFilter, reset, isFiltered } = useTableFilters(INITIAL_FILTERS);

  const rows = evs.data ?? [];
  const residentList = residents.data ?? [];

  const filtered = useMemo(
    () =>
      rows.filter(
        (e) =>
          matchesSearch([e.id, e.vehicleLabel, e.resident?.displayName, e.resident?.unit], search) &&
          (filters.usage === 'all' || (filters.usage === 'in_use' ? e.inUse : !e.inUse)),
      ),
    [rows, search, filters],
  );

  const columns = useMemo(
    () => [
      {
        key: 'vehicle',
        header: 'Vehicle',
        mobilePrimary: true,
        sortable: true,
        sortValue: (e) => e.vehicleLabel,
        render: (e) => (
          <div>
            <div className="font-medium text-[#11261F]">{e.vehicleLabel}</div>
            <div className="text-xs text-slate-500">{e.id}</div>
          </div>
        ),
      },
      { key: 'capacity', header: 'Battery capacity', sortable: true, sortValue: (e) => e.batteryCapacityKwh, render: (e) => formatKwh(e.batteryCapacityKwh) },
      { key: 'power', header: 'Max charging power', sortable: true, sortValue: (e) => e.maxChargePowerKw, render: (e) => formatKw(e.maxChargePowerKw) },
      {
        key: 'resident',
        header: 'Assigned resident',
        sortable: true,
        sortValue: (e) => e.resident?.displayName ?? null,
        render: (e) =>
          e.resident ? (
            <div>
              <div className="text-[#11261F]">{e.resident.displayName}</div>
              <div className="text-xs text-slate-500">{e.resident.unit}</div>
            </div>
          ) : (
            <span className="text-slate-400">Unassigned</span>
          ),
      },
      {
        key: 'activity',
        header: 'Open activity',
        sortable: true,
        sortValue: (e) => e.liveSessions + e.pendingRequests,
        render: (e) =>
          e.inUse ? (
            <span className="text-xs">
              {e.liveSessions} session{e.liveSessions === 1 ? '' : 's'}, {e.pendingRequests} pending
            </span>
          ) : (
            <span className="text-xs text-slate-400">None</span>
          ),
      },
      {
        key: 'actions',
        header: 'Actions',
        isActions: true,
        render: (e) => (
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setFormState({ ev: e })} aria-label={`Edit ${e.vehicleLabel}`}>
              <Pencil className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Edit
            </Button>
            <Button size="sm" variant="secondary" onClick={() => { setDeleteError(null); setDeleteTarget(e); }} aria-label={`Delete ${e.vehicleLabel}`}>
              <Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Delete
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const handleSaved = (saved, wasEdit) => {
    setFormState(null);
    setNotice({ tone: 'success', text: wasEdit ? `${saved.vehicleLabel} updated.` : `${saved.vehicleLabel} registered (${saved.id}).` });
    evs.refetch();
    residents.refetch();
  };

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await chargingService.deleteEV(deleteTarget.id);
      setNotice({ tone: 'success', text: `${deleteTarget.vehicleLabel} deleted.` });
      setDeleteTarget(null);
      evs.refetch();
    } catch (err) {
      setDeleteError(err instanceof ServiceError ? err.message : 'Could not delete the EV. Please try again.');
    } finally {
      setDeleting(false);
    }
  }

  const missingResidents = !residents.loading && residentList.length === 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title="EV management"
        description="Vehicle profiles supply the battery capacity and power limits the scheduler needs. A request cannot be scheduled without them."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={evs.refetch} loading={evs.loading && rows.length > 0}>
              <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
            <Button size="sm" variant="primary" onClick={() => setFormState({ ev: null })} disabled={residents.loading || missingResidents}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Register EV
            </Button>
          </>
        }
      />
      <DemoDataNotice />
      {residents.error && <Notice tone="danger">Residents could not be loaded, so new EVs cannot be assigned right now.</Notice>}
      {missingResidents && !residents.error && <Notice tone="warning">Add a resident first; every EV must be assigned to one.</Notice>}
      {notice && (
        <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}
      <StatStrip
        items={[
          { label: 'Registered EVs', value: rows.length },
          { label: 'With open activity', value: rows.filter((e) => e.inUse).length },
          { label: 'Total battery (kWh)', value: rows.reduce((s, e) => s + e.batteryCapacityKwh, 0).toFixed(0) },
          { label: 'Residents', value: residentList.length },
        ]}
      />
      <TableFilters
        search={{ value: search, onChange: setSearch, label: 'Search EVs', placeholder: 'Vehicle, resident, unit or EV ID' }}
        filters={[{ key: 'usage', label: 'Activity', value: filters.usage, onChange: (v) => setFilter('usage', v), options: USAGE_OPTIONS }]}
        onReset={reset}
        isFiltered={isFiltered}
        resultLabel={rows.length ? `${filtered.length} of ${rows.length} EVs` : undefined}
      />
      <DataTable
        caption="Registered electric vehicles"
        rows={filtered}
        columns={columns}
        getRowId={(e) => e.id}
        loading={evs.loading}
        error={evs.error}
        onRetry={evs.refetch}
        isFiltered={isFiltered}
        defaultSort={{ key: 'vehicle', direction: 'asc' }}
        emptyState={{
          icon: Car,
          title: 'No EVs registered',
          description: 'Register a vehicle to record its battery capacity and maximum charging power.',
          action: !missingResidents ? (
            <Button size="sm" variant="primary" onClick={() => setFormState({ ev: null })}>
              Register EV
            </Button>
          ) : undefined,
        }}
      />
      {formState && <EVFormModal key={formState.ev?.id ?? 'new'} ev={formState.ev} residents={residentList} onClose={() => setFormState(null)} onSaved={handleSaved} />}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.vehicleLabel ?? 'EV'}?`}
        message="The vehicle profile will be removed. Past request and session records stay in the system. This cannot be undone."
        confirmLabel="Delete EV"
        loading={deleting}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}