import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleOff, Plug, PlugZap, Wrench, Zap } from 'lucide-react';
import { PortState, StatusBadge, fmtTime, fmtDT, kw } from '../cs/ui.jsx';
import Modal from '../common/Modal.jsx';
import Button from '../common/Button.jsx';
import { chargeSync } from '../../services/chargeSyncService.js';
import { useAction } from '../../hooks/useChargeSync.js';

const ICON = { available: Plug, occupied: PlugZap, fault: CircleOff };

function PortStatusAction({ port, user, compact = false }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const { run, pending, error } = useAction();
  const toFault = port.state !== 'fault';
  const submit = async () => {
    const res = await run(() => chargeSync.setPortStatus(user.id, port.id, toFault ? 'fault' : 'online', note));
    if (res.ok) setOpen(false);
  };
  return (
    <>
      <button type="button" className={`btn btn-ghost ${compact ? 'btn-sm !px-2' : 'btn-sm'}`} onClick={() => setOpen(true)} disabled={toFault && port.state === 'occupied'} title={toFault && port.state === 'occupied' ? 'End the active session before marking this port unavailable' : undefined}>
        <Wrench size={14} aria-hidden="true" /> {toFault ? 'Mark unavailable' : 'Mark online'}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="sm"
        title={toFault ? `Mark ${port.id} unavailable?` : `Bring ${port.id} back online?`}
        description={toFault ? 'New bookings will not be offered on this port until it is back online.' : 'The port will be offered for bookings again.'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant={toFault ? 'danger' : 'primary'} loading={pending} onClick={submit}>{toFault ? 'Mark unavailable' : 'Mark online'}</Button>
          </>
        }
      >
        {toFault && (
          <label className="block text-sm">
            <span className="field-label">Reason</span>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Connector damaged" />
          </label>
        )}
        {error && <p className="mt-2 text-sm text-critical-ink" role="alert">{error.message}</p>}
      </Modal>
    </>
  );
}

export function PortGrid({ ports, user, showActions = true, gridClass = 'sm:grid-cols-2 xl:grid-cols-3' }) {
  return (
    <ul className={`grid list-none gap-4 p-0 ${gridClass}`}>
      {ports.map((p) => {
        const Icon = ICON[p.state];
        const progress = p.booking ? Math.max(0, Math.min(100, ((p.estimatedSoc - p.booking.currentSoc) / Math.max(1, p.booking.targetSoc - p.booking.currentSoc)) * 100)) : 0;
        return (
          <li key={p.id} className={`card port-card port-${p.state} card-hover flex flex-col p-4`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className={`icon-chip ${p.state === 'occupied' ? 'icon-chip-warning' : p.state === 'fault' ? 'icon-chip-critical' : ''}`} aria-hidden="true"><Icon size={18} /></span>
                <div>
                  <p className="font-mono text-base font-bold">{p.id}</p>
                  <p className="text-xs text-ink-muted">{p.label} · {p.connector} · {kw(p.maxPowerKw)}</p>
                </div>
              </div>
              <PortState state={p.state} />
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <div><dt className="text-xs text-ink-muted">Connection</dt><dd className="font-medium">{p.state === 'occupied' ? 'Vehicle connected' : p.state === 'fault' ? 'Unavailable' : 'Free'}</dd></div>
              <div><dt className="text-xs text-ink-muted">Vehicle</dt><dd className="font-medium">{p.booking ? <>{p.booking.vehicleId}<span className="block text-xs font-normal text-ink-muted">{p.vehicle?.model}</span></> : '—'}</dd></div>
              <div><dt className="text-xs text-ink-muted">Allocated power</dt><dd className="font-semibold tabular">{p.booking ? kw(p.allocatedKw) : '—'}</dd></div>
              <div><dt className="text-xs text-ink-muted">Charging status</dt><dd>{p.booking ? <StatusBadge tone={p.chargingStatus === 'charging' ? 'success' : 'warning'}>{p.chargingStatus === 'charging' ? 'Charging' : 'Paused'}</StatusBadge> : '—'}</dd></div>
              <div className="col-span-2"><dt className="text-xs text-ink-muted">Estimated completion</dt><dd className="font-medium">{p.booking ? (p.completionAt ? `${fmtTime(p.completionAt)} (estimate)` : 'Waiting for power') : '—'}</dd></div>
            </dl>

            {p.booking && (
              <div className="mt-3">
                <div className="flex justify-between text-xs text-ink-muted"><span>{p.booking.currentSoc}% start</span><span>≈{Math.round(p.estimatedSoc)}% est.</span><span>{p.booking.targetSoc}% target</span></div>
                <div className="progress mt-1" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label={`Estimated charging progress for ${p.id}`}><span style={{ width: `${progress}%` }} /></div>
              </div>
            )}
            {p.state === 'fault' && <p className="mt-3 rounded-md bg-critical-tint px-2 py-1.5 text-xs text-critical-ink">{p.note}</p>}
            {p.state === 'available' && (
              <p className="mt-3 text-xs text-ink-muted">{p.nextBooking ? <>Next booking {fmtDT(p.nextBooking.slotStart)} · <Link to={`/manager/requests?booking=${p.nextBooking.id}`}>{p.nextBooking.id}</Link></> : 'No upcoming bookings.'}</p>
            )}

            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
              {p.booking ? <Link to={`/manager/members/${p.booking.memberId}`} className="text-xs font-medium">{p.memberName} · {p.booking.memberId}</Link> : <span />}
              {showActions && user && <PortStatusAction port={p} user={user} compact />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const SORTS = {
  id: (a, b) => a.id.localeCompare(b.id),
  state: (a, b) => a.state.localeCompare(b.state),
  power: (a, b) => (b.allocatedKw ?? -1) - (a.allocatedKw ?? -1),
  rating: (a, b) => b.maxPowerKw - a.maxPowerKw,
  completion: (a, b) => new Date(a.completionAt || 8.64e15) - new Date(b.completionAt || 8.64e15),
};

export function PortTable({ ports, user }) {
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState({ key: 'id', dir: 1 });
  const rows = useMemo(() => ports.filter((p) => filter === 'all' || p.state === filter).sort((a, b) => SORTS[sort.key](a, b) * sort.dir), [ports, filter, sort]);
  const th = (key, label, cls = '') => (
    <th scope="col" className={cls} aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="inline-flex items-center gap-1 uppercase" onClick={() => setSort((s) => ({ key, dir: s.key === key ? -s.dir : 1 }))}>
        {label} <span aria-hidden="true">{sort.key === key ? (sort.dir === 1 ? '▲' : '▼') : '↕'}</span>
      </button>
    </th>
  );
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Filter ports by state">
        {['all', 'available', 'occupied', 'fault'].map((f) => (
          <button key={f} type="button" className="chip !min-h-8 !py-1" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f !== 'all' && <span className={`dot dot-${f}`} aria-hidden="true" />}
            {f === 'all' ? `All (${ports.length})` : `${f === 'fault' ? 'Fault' : f[0].toUpperCase() + f.slice(1)} (${ports.filter((p) => p.state === f).length})`}
          </button>
        ))}
      </div>
      <div className="table-scroll rounded-lg border border-line">
        <table className="table">
          <caption className="sr-only">Charging ports</caption>
          <thead>
            <tr>
              {th('id', 'Port')}
              {th('state', 'Status')}
              <th scope="col">Vehicle</th>
              {th('rating', 'Rating', 'text-right')}
              {th('power', 'Allocated', 'text-right')}
              <th scope="col">Charging</th>
              {th('completion', 'Est. completion')}
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="font-mono font-semibold"><span className={`dot dot-${p.state} mr-2`} aria-hidden="true" />{p.id}</td>
                <td><PortState state={p.state} /></td>
                <td>{p.booking ? `${p.booking.vehicleId} · ${p.vehicle?.model ?? ''}` : '—'}</td>
                <td className="text-right">{kw(p.maxPowerKw)}</td>
                <td className="text-right font-semibold">{p.booking ? kw(p.allocatedKw) : '—'}</td>
                <td>{p.booking ? (p.chargingStatus === 'charging' ? 'Charging' : 'Paused') : '—'}</td>
                <td>{p.completionAt ? `${fmtTime(p.completionAt)} (est.)` : '—'}</td>
                <td className="text-right">{user && <PortStatusAction port={p} user={user} compact />}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={8} className="py-8 text-center text-ink-muted"><Zap size={16} className="mx-auto mb-1" aria-hidden="true" />No ports match this filter.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
