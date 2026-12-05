import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckSquare, ChevronDown, ChevronRight, MinusSquare, ThumbsDown, ThumbsUp } from 'lucide-react';
import { BookingStatus, Feasibility, StatusBadge, fmtDT, kw, kwh } from '../cs/ui.jsx';
import { classifyUrgency, URGENCY_LABELS, URGENCY_TONES } from '../../services/core/urgency.js';

const ROLE = {
  urgency: { label: 'Urgency', cls: 'badge-warning' },
  feasibility: { label: 'Feasibility', cls: 'badge-info' },
  'tie-break': { label: 'Tie-break', cls: 'badge-neutral' },
};

export function liveUrgency(item, config) {
  const a = item.assessment;
  return classifyUrgency({ currentSoc: item.booking.currentSoc, targetSoc: item.booking.targetSoc, batteryKwh: item.booking.batteryKwh, availableHours: a.remainingHours, urgencyRatio: a.urgencyRatio, feasibility: a.feasibility }, config);
}

function Checklist({ item }) {
  return (
    <ul className="grid list-none gap-2 p-0 md:grid-cols-2">
      {item.checklist.map((c) => (
        <li key={c.key} className="flex items-start gap-2 rounded-lg border border-line bg-surface p-2.5">
          {c.available ? <CheckSquare size={16} className="mt-0.5 shrink-0 text-brand-blue" aria-label="Available" /> : <MinusSquare size={16} className="mt-0.5 shrink-0 text-ink-muted" aria-label="Unavailable" />}
          <div className="min-w-0 text-sm">
            <p className="flex flex-wrap items-center gap-1.5 font-semibold">
              {c.label}
              <span className={`badge ${ROLE[c.role].cls} !py-0 !text-[0.625rem]`}>{ROLE[c.role].label}</span>
            </p>
            <p className={c.available ? 'text-ink' : 'italic text-ink-muted'}>{c.available ? c.value : 'Unavailable — not assumed'}</p>
            <p className="text-xs text-ink-muted">{c.note}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Explanation({ item }) {
  const a = item.assessment;
  const { reasons, delays } = item.explanation;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div>
        <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-success-ink"><ThumbsUp size={14} aria-hidden="true" /> Reason for selection</p>
        {reasons.length ? <ul className="list-disc space-y-0.5 pl-5 text-sm">{reasons.map((r) => <li key={r}>{r}</li>)}</ul> : <p className="text-sm text-ink-muted">No urgency factors.</p>}
      </div>
      <div>
        <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-warning-ink"><ThumbsDown size={14} aria-hidden="true" /> Reason for delayed selection</p>
        {delays.length ? <ul className="list-disc space-y-0.5 pl-5 text-sm">{delays.map((r) => <li key={r}>{r}</li>)}</ul> : <p className="text-sm text-ink-muted">Not delayed — top of the queue for its slot.</p>}
      </div>
      <div className="lg:col-span-2 flex flex-wrap items-center gap-2 rounded-lg bg-canvas p-2.5 text-sm">
        <span className="font-semibold">Achievable before departure?</span>
        {a.feasibility === 'infeasible' ? (
          <span className="text-critical-ink">No — about {a.achievableSoc}% is reachable (shortfall {kwh(a.shortfallKwh)}).</span>
        ) : a.feasibility === 'feasible' || a.feasibility === 'at_risk' ? (
          <span className="text-success-ink">Yes — needs {kwh(a.requiredBatteryKwh)} in {a.estimatedHours?.toFixed(2)} h of {a.remainingHours?.toFixed(2)} h available{a.feasibility === 'at_risk' ? ' (at risk if power is reduced)' : ''}.</span>
        ) : (
          <span className="text-ink-muted">{a.reason}</span>
        )}
      </div>
    </div>
  );
}

export default function PriorityTable({ items, config, limit, compact = false }) {
  const [open, setOpen] = useState(() => new Set());
  const rows = limit ? items.slice(0, limit) : items;
  const allOpen = rows.length > 0 && rows.every((r) => open.has(r.bookingId));
  const toggle = (id) => setOpen((s) => {
    const n = new Set(s);
    n.has(id) ? n.delete(id) : n.add(id);
    return n;
  });

  if (!rows.length) return <p className="py-8 text-center text-sm text-ink-muted">No open charging requests to rank.</p>;

  const isBackendMode = rows.some((r) => r.booking?.source === 'backend');

  if (isBackendMode) {
    return (
      <div className="table-scroll rounded-lg border border-line">
        <table className="table">
          <caption className="sr-only">Priority ranking produced by the FastAPI scheduler</caption>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Expand</span></th>
              <th scope="col">Rank</th>
              <th scope="col">EV / User</th>
              <th scope="col" className="text-right">SOC</th>
              <th scope="col" className="text-right">Rem. Energy</th>
              <th scope="col" className="text-right">Urgency</th>
              <th scope="col" className="text-right">Trust</th>
              <th scope="col" className="text-right">Fairness</th>
              <th scope="col" className="text-right">Priority</th>
              <th scope="col" className="text-right">Allocated</th>
              <th scope="col">Status &amp; Feasibility</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((it) => {
              const isOpen = open.has(it.bookingId);
              const b = it.booking;
              const a = it.backendAlloc;
              return (
                <Fragment key={it.bookingId}>
                  <tr className={isOpen ? 'bg-brand-blue-tint/40' : ''}>
                    <td>
                      <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-expanded={isOpen} aria-controls={`pc-${it.bookingId}`} onClick={() => toggle(it.bookingId)}>
                        {isOpen ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                      </button>
                    </td>
                    <td>
                      <span className={`grid h-8 w-8 place-items-center rounded-full text-sm font-bold ${it.rank === 1 ? 'bg-brand-forest text-white' : 'bg-brand-cyan-tint text-brand-blue-ink'}`}>{it.rank ?? '—'}</span>
                    </td>
                    <td>
                      <p className="font-mono font-semibold">{b.evId} <span className="text-xs font-normal text-ink-muted">#{b.id}</span></p>
                      <p className="whitespace-nowrap text-xs text-ink-muted">{b.memberId} · {b.portId}</p>
                    </td>
                    <td className="text-right whitespace-nowrap">{Math.round(b.currentSoc)}% → {Math.round(b.targetSoc)}%</td>
                    <td className="text-right whitespace-nowrap">{kwh(b.requiredEnergyKwh, 2)}<span className="block text-xs text-ink-muted">Deliv: {kwh(b.deliveredEnergyKwh, 2)}</span></td>
                    <td className="text-right font-mono">{it.urgencyKw != null ? `${it.urgencyKw.toFixed(2)} kW` : '—'}</td>
                    <td className="text-right font-mono">{Number(it.trustScore ?? 0.5).toFixed(2)}</td>
                    <td className="text-right font-mono">+{Number(it.fairnessBonus ?? 0).toFixed(2)}</td>
                    <td className="text-right font-mono font-semibold">{it.priorityScore != null ? it.priorityScore.toFixed(2) : '—'}</td>
                    <td className="text-right font-semibold">{kw(it.allocatedKw, 2)}<span className="block text-xs font-normal text-ink-muted">max {kw(b.chargerLimitKw, 1)}</span></td>
                    <td>
                      <div className="flex flex-col items-start gap-1">
                        <BookingStatus status={b.status} />
                        {a && <Feasibility value={a.is_feasible ? 'feasible' : 'infeasible'} />}
                        {b.deadlineExpired && <StatusBadge tone="critical">Tier 1 (Expired)</StatusBadge>}
                      </div>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr id={`pc-${it.bookingId}`}>
                      <td colSpan={11} className="bg-canvas/70 !p-4">
                        <p className="mb-2 text-sm font-semibold">
                          {b.evId} (Session #{b.id}) — {it.allocationReason}
                        </p>
                        <p className="mb-3 text-xs text-ink-muted">
                          Deadline: {fmtDT(b.deadlineAt)} · Remaining time: {it.assessment.remainingHours.toFixed(2)} h · Waiting: {it.waitingIntervals} intervals ({Number(it.waitingHours).toFixed(2)} h)
                        </p>
                        <Checklist item={it} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div>
      {!compact && (
        <div className="mb-2 flex justify-end">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(allOpen ? new Set() : new Set(rows.map((r) => r.bookingId)))}>
            {allOpen ? 'Collapse all checklists' : 'Expand all checklists'}
          </button>
        </div>
      )}
      <div className="table-scroll rounded-lg border border-line">
        <table className="table">
          <caption className="sr-only">Priority ranking produced by the scheduler</caption>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Expand</span></th>
              <th scope="col">Rank</th>
              <th scope="col">EV ID</th>
              <th scope="col" className="text-right">Current SOC</th>
              <th scope="col" className="text-right">Target SOC</th>
              <th scope="col" className="text-right">Battery</th>
              <th scope="col">Departure</th>
              <th scope="col">Urgency</th>
              <th scope="col" className="text-right">Score</th>
              <th scope="col" className="text-right">Allocated</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((it) => {
              const u = liveUrgency(it, config);
              const isOpen = open.has(it.bookingId);
              const b = it.booking;
              return (
                <Fragment key={it.bookingId}>
                  <tr className={isOpen ? 'bg-brand-blue-tint/40' : ''}>
                    <td>
                      <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-expanded={isOpen} aria-controls={`pc-${it.bookingId}`} aria-label={`${isOpen ? 'Hide' : 'Show'} parameter checklist for ${b.vehicleId}`} onClick={() => toggle(it.bookingId)}>
                        {isOpen ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                      </button>
                    </td>
                    <td>
                      {it.rank != null ? (
                        <span className={`grid h-8 w-8 place-items-center rounded-full text-sm font-bold ${it.rank === 1 ? 'bg-brand-forest text-white' : 'bg-brand-cyan-tint text-brand-blue-ink'}`}>{it.rank}</span>
                      ) : '—'}
                    </td>
                    <td>
                      <p className="font-mono font-semibold">{b.vehicleId}</p>
                      <p className="whitespace-nowrap text-xs text-ink-muted"><Link to={`/manager/members/${b.memberId}`}>{b.memberId}</Link> · {b.portId}</p>
                      <p className="whitespace-nowrap font-mono text-[0.6875rem] text-ink-muted">{b.id}</p>
                    </td>
                    <td className="text-right">{b.currentSoc}%</td>
                    <td className="text-right">{b.targetSoc}%</td>
                    <td className="whitespace-nowrap text-right">{kwh(b.batteryKwh)}</td>
                    <td className="whitespace-nowrap">{fmtDT(b.departureAt)}</td>
                    <td><StatusBadge tone={URGENCY_TONES[u.category]}>{URGENCY_LABELS[u.category]}</StatusBadge></td>
                    <td className="text-right font-mono">{Number.isFinite(it.score) ? it.score.toFixed(2) : it.score === Infinity ? '∞' : '—'}</td>
                    <td className="text-right font-semibold">{it.allocatedKw != null ? kw(it.allocatedKw) : <span className="text-xs font-normal text-ink-muted">{b.status === 'pending' ? 'After approval' : 'At slot start'}</span>}</td>
                    <td><div className="flex flex-col items-start gap-1"><BookingStatus status={b.status} /><Feasibility value={it.assessment.feasibility} /></div></td>
                  </tr>
                  {isOpen && (
                    <tr id={`pc-${it.bookingId}`}>
                      <td colSpan={11} className="bg-canvas/70 !p-4">
                        <p className="mb-2 text-sm font-semibold">{b.vehicleId} — Priority rank {it.rank ?? '—'} · score {Number.isFinite(it.score) ? it.score.toFixed(2) : '—'} (urgency ratio = estimated charging hours ÷ available hours)</p>
                        <Explanation item={it} />
                        <p className="mb-2 mt-4 text-sm font-semibold">Priority parameter checklist</p>
                        <Checklist item={it} />
                        {u.factors.length > 0 && (
                          <p className="mt-3 text-xs text-ink-muted">Urgency category factors: {u.factors.map((f) => `${f.label} (+${f.points})`).join(' · ')} = {u.points} pts.</p>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
