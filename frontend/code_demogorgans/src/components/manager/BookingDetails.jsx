import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, PlayCircle, StopCircle, XCircle } from 'lucide-react';
import Modal from '../common/Modal.jsx';
import Button from '../common/Button.jsx';
import { BookingStatus, Feasibility, StatusBadge, ErrorNotice, fmtDT, kw, kwh, hrs, inr } from '../cs/ui.jsx';
import { URGENCY_LABELS, URGENCY_TONES } from '../../services/core/urgency.js';
import { STATUS_LABELS, STATUS_TONES } from '../../services/core/validation.js';
import { chargeSync } from '../../services/chargeSyncService.js';
import { useAction } from '../../hooks/useChargeSync.js';
import { Explanation } from './PriorityTable.jsx';

function Row({ label, children }) {
  return (
    <div>
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="text-sm font-medium">{children}</dd>
    </div>
  );
}

/** Booking review panel used from requests, schedule, toasts and member profiles. */
export default function BookingDetails({ bookingId, view, user, onClose }) {
  const [note, setNote] = useState('');
  const [mode, setMode] = useState(null); // 'reject'
  const { run, pending, error, setError } = useAction();
  const [done, setDone] = useState(null);

  const b = view.bookings.find((x) => x.id === bookingId);
  if (!b) return null;
  const member = view.memberById.get(b.memberId);
  const vehicle = view.vehicles.find((v) => v.id === b.vehicleId);
  const prio = view.priority.find((p) => p.bookingId === b.id);
  const findings = (member?.findings || []).filter((f) => f.bookingId === b.id && f.status !== 'VALID');
  const energy = (b.batteryKwh * (b.targetSoc - b.currentSoc)) / 100;
  const session = b.sessionId ? view.sessions.find((s) => s.id === b.sessionId) : null;
  const canStart = b.status === 'approved' && new Date(b.slotStart).getTime() - Date.now() <= 3600000 && new Date(b.slotEnd).getTime() > Date.now();

  const act = async (fn, msg) => {
    const res = await run(fn);
    if (res.ok) {
      setDone(msg);
      setMode(null);
      setNote('');
    }
  };

  const footer = (
    <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
      <Link to={`/manager/members/${b.memberId}`} className="btn btn-ghost btn-sm" onClick={onClose}>Open member profile</Link>
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        {b.status === 'pending' && mode !== 'reject' && (
          <>
            <Button variant="secondary" leftIcon={XCircle} onClick={() => { setMode('reject'); setError(null); }}>Reject</Button>
            <Button leftIcon={CheckCircle2} loading={pending} onClick={() => act(() => chargeSync.reviewBooking(user.id, b.id, { decision: 'approved', note }), 'Booking approved. The member has been notified.')}>Approve</Button>
          </>
        )}
        {b.status === 'pending' && mode === 'reject' && (
          <>
            <Button variant="secondary" onClick={() => setMode(null)}>Back</Button>
            <Button variant="danger" leftIcon={XCircle} loading={pending} onClick={() => act(() => chargeSync.reviewBooking(user.id, b.id, { decision: 'rejected', note }), 'Booking rejected. The member has been notified.')}>Confirm rejection</Button>
          </>
        )}
        {canStart && <Button leftIcon={PlayCircle} loading={pending} onClick={() => act(() => chargeSync.startSession(user.id, b.id), 'Session started. The scheduler is now allocating power.')}>Start charging now</Button>}
        {b.status === 'active' && <Button variant="danger" leftIcon={StopCircle} loading={pending} onClick={() => act(() => chargeSync.completeSession(user.id, b.id), 'Session completed and added to the member’s history.')}>Complete session</Button>}
        {!['pending', 'active'].includes(b.status) && !canStart && <Button variant="secondary" onClick={onClose}>Close</Button>}
      </div>
    </div>
  );

  return (
    <Modal open onClose={onClose} size="lg" title={`Booking ${b.id}`} description={`${b.name} · ${b.memberId}`} footer={footer}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <BookingStatus status={b.status} />
          {prio && <Feasibility value={prio.assessment.feasibility} />}
          {b.urgency && <StatusBadge tone={URGENCY_TONES[b.urgency.category]}>{URGENCY_LABELS[b.urgency.category]} at submission</StatusBadge>}
          {prio?.rank != null && <span className="badge badge-info">Priority rank {prio.rank}</span>}
        </div>

        {done && <p className="rounded-lg bg-success-tint px-3 py-2 text-sm text-success-ink" role="status">{done}</p>}
        <ErrorNotice error={error} />

        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-line p-3 sm:grid-cols-3">
          <Row label="Member ID"><Link to={`/manager/members/${b.memberId}`} onClick={onClose} className="font-mono">{b.memberId}</Link></Row>
          <Row label="Customer">{b.name}</Row>
          <Row label="Vehicle">{b.vehicleId}{vehicle ? ` · ${vehicle.model}` : ''}</Row>
          <Row label="Battery capacity">{kwh(b.batteryKwh)}{vehicle && Math.abs(vehicle.batteryKwh - b.batteryKwh) > 0.01 ? <span className="block text-xs text-warning-ink">Registered: {kwh(vehicle.batteryKwh)}</span> : null}</Row>
          <Row label="Current → target SOC">{b.currentSoc}% → {b.targetSoc}%</Row>
          <Row label="Requested energy">{kwh(energy)}</Row>
          <Row label="Arrival">{fmtDT(b.arrivalAt)}</Row>
          <Row label="Departure">{fmtDT(b.departureAt)}</Row>
          <Row label="Charger limit">{kw(b.chargerLimitKw)}</Row>
          <Row label="Booked slot">{fmtDT(b.slotStart)} – {fmtDT(b.slotEnd)}</Row>
          <Row label="Port">{b.portId}</Row>
          <Row label="Allocated power">{prio?.allocatedKw != null ? kw(prio.allocatedKw) : 'Assigned when charging runs'}</Row>
          {b.estimate && <Row label="Estimated duration / cost">{hrs(b.estimate.hours)} · {inr(b.estimate.costInr)}</Row>}
          <Row label="Submitted">{fmtDT(b.createdAt)}</Row>
          {b.reviewedAt && <Row label="Reviewed">{fmtDT(b.reviewedAt)} by {b.reviewedBy}</Row>}
          {b.managerNote && <Row label="Manager note">{b.managerNote}</Row>}
          {session && <Row label="Session">{session.id} · {kwh(session.measuredEnergyKwh ?? session.estimatedEnergyKwh)} ({session.source})</Row>}
        </dl>

        {prio && (
          <div>
            <p className="mb-2 text-sm font-semibold">Scheduler assessment</p>
            <Explanation item={prio} />
          </div>
        )}

        {findings.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-semibold">Validation notes for this booking</p>
            <ul className="space-y-2">
              {findings.map((f) => (
                <li key={f.key} className="flex flex-wrap items-start gap-2 rounded-lg border border-line p-2.5 text-sm">
                  <StatusBadge tone={STATUS_TONES[f.status]}>{STATUS_LABELS[f.status]}</StatusBadge>
                  <span><strong>{f.parameter}:</strong> {f.submitted} (expected {f.expected}). {f.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {b.status === 'pending' && (
          <label className="block">
            <span className="field-label">{mode === 'reject' ? 'Reason for rejection (sent to the member)' : 'Note to member (optional)'}</span>
            <textarea className="input min-h-[4.5rem]" value={note} onChange={(e) => setNote(e.target.value)} placeholder={mode === 'reject' ? 'e.g. Port maintenance during this slot' : 'e.g. Please plug in at Bay 3'} />
          </label>
        )}
        <p className="text-xs text-ink-muted">Approving confirms the booking. Power is allocated separately by the priority scheduler while the slot runs, within the site's headroom.</p>
      </div>
    </Modal>
  );
}
