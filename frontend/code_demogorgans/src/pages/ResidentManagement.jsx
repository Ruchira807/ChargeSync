import { useMemo, useState } from 'react';
import { Eye, EyeOff, FileText, Pencil, Plus, RefreshCw, Users } from 'lucide-react';
import Button from '../components/common/Button';
import Modal from '../components/common/Modal';
import { TextField } from '../components/common/FormField';
import { Notice, DemoDataNotice } from '../components/common/Notice';
import PageHeader, { StatStrip } from '../components/common/PageHeader';
import { ReviewBadge, SessionStateBadge } from '../components/common/StatusBadges';
import DataTable from '../components/tables/DataTable';
import TableFilters, { matchesSearch, useTableFilters } from '../components/tables/TableFilters';
import { useAsyncData } from '../hooks/useAsyncData';
import { chargingService, ServiceError, validateResident } from '../services/chargingService';
import { formatDateTime, formatKwh } from '../utils/chargingCalculations';

const INITIAL_FILTERS = { ev: 'all' };
const EV_OPTIONS = [
  { value: 'all', label: 'All residents' },
  { value: 'with', label: 'Has an EV' },
  { value: 'without', label: 'No EV registered' },
];

function ResidentForm({ resident, onClose, onSaved }) {
  const isEdit = Boolean(resident);
  const [values, setValues] = useState({
    displayName: resident?.displayName ?? '',
    unit: resident?.unit ?? '',
    email: resident?.email ?? '',
    phone: resident?.phone ?? '',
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
    const found = validateResident(values);
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const saved = isEdit ? await chargingService.updateResident(resident.id, values) : await chargingService.createResident(values);
      onSaved(saved, isEdit);
    } catch (err) {
      if (err instanceof ServiceError) {
        setFormError(err.message);
        setErrors(err.fieldErrors ?? {});
      } else {
        setFormError('Could not save the resident. Please try again.');
      }
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="res-name" label="Display name" required value={values.displayName} onChange={change('displayName')} error={errors.displayName} maxLength={60} autoComplete="off" />
        <TextField id="res-unit" label="Flat / unit" required value={values.unit} onChange={change('unit')} error={errors.unit} maxLength={20} autoComplete="off" />
      </div>
      <TextField
        id="res-email"
        label="Email"
        required
        type="email"
        value={values.email}
        onChange={change('email')}
        error={errors.email}
        hint="Used only for charging notifications and facility administration."
        autoComplete="off"
      />
      <TextField id="res-phone" label="Phone (optional)" type="tel" value={values.phone} onChange={change('phone')} error={errors.phone} autoComplete="off" />
      {formError && <Notice tone="danger">{formError}</Notice>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {isEdit ? 'Save changes' : 'Add resident'}
        </Button>
      </div>
    </form>
  );
}

/** Loads the full record (an audit-logged contact access) before showing the edit form. */
function ResidentFormModal({ residentId, onClose, onSaved }) {
  const isEdit = Boolean(residentId);
  const record = useAsyncData(() => (isEdit ? chargingService.getResidentForEdit(residentId) : Promise.resolve(null)), [residentId]);
  return (
    <Modal isOpen onClose={onClose} title={isEdit ? 'Edit resident' : 'Add resident'} size="md">
      {record.loading && !record.data && !record.error ? (
        <p role="status" className="py-6 text-center text-sm text-slate-600">
          Loading record…
        </p>
      ) : record.error ? (
        <div className="space-y-3">
          <Notice tone="danger">{record.error.message || 'Could not load the resident record.'}</Notice>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button variant="primary" onClick={record.refetch}>
              Retry
            </Button>
          </div>
        </div>
      ) : (
        <ResidentForm resident={record.data} onClose={onClose} onSaved={onSaved} />
      )}
    </Modal>
  );
}

function ResidentDetailModal({ residentId, onClose }) {
  const detail = useAsyncData(() => chargingService.getResidentDetail(residentId), [residentId]);
  const d = detail.data;
  return (
    <Modal isOpen onClose={onClose} title={d ? `${d.displayName} · ${d.unit}` : 'Resident details'} size="lg">
      {detail.loading && !d ? (
        <p role="status" className="py-6 text-center text-sm text-slate-600">
          Loading details…
        </p>
      ) : detail.error ? (
        <div className="space-y-3">
          <Notice tone="danger">{detail.error.message || 'Could not load details.'}</Notice>
          <Button variant="primary" onClick={detail.refetch}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-5">
          <section aria-labelledby="det-evs">
            <h3 id="det-evs" className="text-sm font-semibold text-[#11261F]">
              Registered EVs
            </h3>
            {d.evs.length ? (
              <ul className="mt-1 list-inside list-disc text-sm text-slate-700">{d.evs.map((e) => <li key={e.id}>{e.vehicleLabel}</li>)}</ul>
            ) : (
              <p className="mt-1 text-sm text-slate-500">No EV registered.</p>
            )}
          </section>

          <section aria-labelledby="det-req">
            <h3 id="det-req" className="text-sm font-semibold text-[#11261F]">
              Request history ({d.requests.length})
            </h3>
            {d.requests.length ? (
              <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                {d.requests.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span>
                      <span className="font-medium text-[#11261F]">{r.id}</span> · {r.currentSoc}% → {r.targetSoc}%
                      <span className="block text-xs text-slate-500">
                        Submitted {formatDateTime(r.createdAt)} · departure {formatDateTime(r.departureTime)}
                      </span>
                    </span>
                    <ReviewBadge value={r.reviewStatus} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-slate-500">No requests yet.</p>
            )}
          </section>

          <section aria-labelledby="det-ses">
            <h3 id="det-ses" className="text-sm font-semibold text-[#11261F]">
              Sessions ({d.sessions.length})
            </h3>
            {d.sessions.length ? (
              <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                {d.sessions.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span>
                      <span className="font-medium text-[#11261F]">{s.id}</span> · {s.pointId}
                      <span className="block text-xs text-slate-500">
                        {formatDateTime(s.startTime)} – {formatDateTime(s.endTime)} · ~{formatKwh(s.deliveredKwh)} delivered (est.)
                      </span>
                    </span>
                    <SessionStateBadge value={s.state} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-slate-500">No sessions yet.</p>
            )}
          </section>
          <p className="text-xs text-slate-500">Only operational information needed for charging is shown. Contact details stay masked in the table until explicitly revealed.</p>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function ResidentManagement() {
  const residents = useAsyncData(() => chargingService.listResidents(), []);
  const [formState, setFormState] = useState(null); // { id } | { id: null }
  const [detailId, setDetailId] = useState(null);
  const [revealed, setRevealed] = useState({});
  const [revealing, setRevealing] = useState(null);
  const [notice, setNotice] = useState(null);
  const { search, setSearch, filters, setFilter, reset, isFiltered } = useTableFilters(INITIAL_FILTERS);

  const rows = residents.data ?? [];

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          // Search covers name, unit and EV only; masked contact data is never searched.
          matchesSearch([r.id, r.displayName, r.unit, ...r.evs.map((e) => e.vehicleLabel)], search) &&
          (filters.ev === 'all' || (filters.ev === 'with' ? r.evs.length > 0 : r.evs.length === 0)),
      ),
    [rows, search, filters],
  );

  async function toggleReveal(resident) {
    if (revealed[resident.id]) {
      setRevealed(({ [resident.id]: _removed, ...rest }) => rest);
      return;
    }
    setRevealing(resident.id);
    try {
      const contact = await chargingService.revealResidentContact(resident.id);
      setRevealed((r) => ({ ...r, [resident.id]: contact }));
    } catch (err) {
      setNotice({ tone: 'danger', text: err instanceof ServiceError ? err.message : 'Could not reveal contact details.' });
    } finally {
      setRevealing(null);
    }
  }

  const columns = useMemo(
    () => [
      {
        key: 'name',
        header: 'Resident',
        mobilePrimary: true,
        sortable: true,
        sortValue: (r) => r.displayName,
        render: (r) => (
          <div>
            <div className="font-medium text-[#11261F]">{r.displayName}</div>
            <div className="text-xs text-slate-500">
              {r.unit} · {r.id}
            </div>
          </div>
        ),
      },
      {
        key: 'contact',
        header: 'Contact',
        render: (r) => {
          const full = revealed[r.id];
          return (
            <div className="space-y-1">
              <div className="break-all text-xs">{full ? full.email : r.contact.emailMasked}</div>
              <div className="text-xs">{full ? full.phone || '—' : r.contact.phoneMasked}</div>
              <button
                type="button"
                onClick={() => toggleReveal(r)}
                disabled={revealing === r.id}
                aria-label={`${full ? 'Hide' : 'Reveal'} contact details for ${r.displayName}`}
                className="inline-flex items-center gap-1 rounded text-xs font-medium text-[#059669] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] disabled:text-slate-400"
              >
                {full ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                {revealing === r.id ? 'Revealing…' : full ? 'Hide' : 'Reveal'}
              </button>
            </div>
          );
        },
      },
      {
        key: 'ev',
        header: 'Associated EV',
        sortable: true,
        sortValue: (r) => r.evs.length,
        render: (r) => (r.evs.length ? <div className="text-sm">{r.evs.map((e) => <div key={e.id}>{e.vehicleLabel}</div>)}</div> : <span className="text-slate-400">None</span>),
      },
      { key: 'requests', header: 'Requests', sortable: true, sortValue: (r) => r.requestCount, render: (r) => r.requestCount },
      { key: 'sessions', header: 'Sessions', sortable: true, sortValue: (r) => r.sessionCount, render: (r) => r.sessionCount },
      {
        key: 'actions',
        header: 'Actions',
        isActions: true,
        render: (r) => (
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setDetailId(r.id)} aria-label={`View history for ${r.displayName}`}>
              <FileText className="mr-1.5 h-4 w-4" aria-hidden="true" />
              History
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setFormState({ id: r.id })} aria-label={`Edit ${r.displayName}`}>
              <Pencil className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Edit
            </Button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [revealed, revealing],
  );

  const handleSaved = (saved, wasEdit) => {
    setFormState(null);
    setRevealed((r) => ({ ...r, [saved.id]: undefined }));
    setNotice({ tone: 'success', text: wasEdit ? `${saved.displayName} updated.` : `${saved.displayName} added (${saved.id}).` });
    residents.refetch();
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Resident management"
        description="Resident records limited to what charging operations need. Contact details are masked until a manager reveals them."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={residents.refetch} loading={residents.loading && rows.length > 0}>
              <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
            <Button size="sm" variant="primary" onClick={() => setFormState({ id: null })}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Add resident
            </Button>
          </>
        }
      />
      <DemoDataNotice>Revealing or editing contact details is recorded in the audit log (mock). </DemoDataNotice>
      {notice && (
        <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}
      <StatStrip
        items={[
          { label: 'Residents', value: rows.length },
          { label: 'With an EV', value: rows.filter((r) => r.evs.length > 0).length },
          { label: 'Requests on record', value: rows.reduce((s, r) => s + r.requestCount, 0) },
          { label: 'Sessions on record', value: rows.reduce((s, r) => s + r.sessionCount, 0) },
        ]}
      />
      <TableFilters
        search={{ value: search, onChange: setSearch, label: 'Search residents', placeholder: 'Name, unit or vehicle' }}
        filters={[{ key: 'ev', label: 'EV', value: filters.ev, onChange: (v) => setFilter('ev', v), options: EV_OPTIONS }]}
        onReset={reset}
        isFiltered={isFiltered}
        resultLabel={rows.length ? `${filtered.length} of ${rows.length} residents` : undefined}
      />
      <DataTable
        caption="Residents"
        rows={filtered}
        columns={columns}
        getRowId={(r) => r.id}
        loading={residents.loading}
        error={residents.error}
        onRetry={residents.refetch}
        isFiltered={isFiltered}
        defaultSort={{ key: 'name', direction: 'asc' }}
        emptyState={{
          icon: Users,
          title: 'No residents yet',
          description: 'Add a resident so an EV and charging requests can be linked to them.',
          action: (
            <Button size="sm" variant="primary" onClick={() => setFormState({ id: null })}>
              Add resident
            </Button>
          ),
        }}
      />
      {formState && <ResidentFormModal key={formState.id ?? 'new'} residentId={formState.id} onClose={() => setFormState(null)} onSaved={handleSaved} />}
      {detailId && <ResidentDetailModal key={detailId} residentId={detailId} onClose={() => setDetailId(null)} />}
    </div>
  );
}