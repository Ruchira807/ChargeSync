import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react';
import Modal from '../common/Modal.jsx';
import Button from '../common/Button.jsx';
import { StatusBadge, SourceTag, ErrorNotice, fmtDT } from '../cs/ui.jsx';
import { STATUS, STATUS_LABELS, STATUS_TONES } from '../../services/core/validation.js';
import { chargeSync } from '../../services/chargeSyncService.js';
import { useAction } from '../../hooks/useChargeSync.js';

function ResolveModal({ finding, user, onClose }) {
  const [outcome, setOutcome] = useState('verified');
  const [note, setNote] = useState('');
  const { run, pending, error } = useAction();
  const submit = async () => {
    const res = await run(() => chargeSync.resolveFinding(user.id, finding, { outcome, note }));
    if (res.ok) onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Review flagged record"
      description={`${finding.memberId} · ${finding.recordId} · ${finding.parameter}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button leftIcon={ShieldCheck} loading={pending} onClick={submit}>Save review</Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <p className="rounded-lg bg-canvas p-3"><strong>{STATUS_LABELS[finding.status]}:</strong> {finding.reason}<br /><span className="text-ink-muted">Submitted {finding.submitted} · expected {finding.expected}</span></p>
        <fieldset className="space-y-2">
          <legend className="field-label">Outcome</legend>
          <label className="flex items-start gap-2 rounded-lg border border-line p-2.5">
            <input type="radio" name="outcome" value="verified" checked={outcome === 'verified'} onChange={() => setOutcome('verified')} className="mt-0.5 accent-[#047857]" />
            <span><strong>Verified — data is correct.</strong> The reading was explained (e.g. vehicle replaced, meter recalibrated). Removes this item's deduction from the reliability score.</span>
          </label>
          <label className="flex items-start gap-2 rounded-lg border border-line p-2.5">
            <input type="radio" name="outcome" value="confirmed" checked={outcome === 'confirmed'} onChange={() => setOutcome('confirmed')} className="mt-0.5 accent-[#047857]" />
            <span><strong>Issue confirmed.</strong> The inconsistency is real; keep the deduction and follow up with the member or technician.</span>
          </label>
        </fieldset>
        <label className="block">
          <span className="field-label">Verification note (saved in the audit trail)</span>
          <textarea className="input min-h-[4.5rem]" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you check?" />
        </label>
        <ErrorNotice error={error} />
        <p className="text-xs text-ink-muted">An unusual value is not proof of misuse. Reviews are recorded with your name and time.</p>
      </div>
    </Modal>
  );
}

/**
 * Findings table. Shows Member ID, session/booking, parameter, submitted value,
 * expected range, reason and suggested action, with manager review.
 */
export default function FindingsTable({ findings, resolutions, user, showMember = true, defaultFilter = 'open' }) {
  const [filter, setFilter] = useState(defaultFilter);
  const [active, setActive] = useState(null);
  const { run } = useAction();

  const counts = useMemo(() => ({
    open: findings.filter((f) => (f.status === STATUS.WARNING || f.status === STATUS.FLAGGED) && !resolutions[f.key]).length,
    FLAGGED: findings.filter((f) => f.status === STATUS.FLAGGED).length,
    WARNING: findings.filter((f) => f.status === STATUS.WARNING).length,
    INSUFFICIENT_DATA: findings.filter((f) => f.status === STATUS.INSUFFICIENT).length,
    VALID: findings.filter((f) => f.status === STATUS.VALID).length,
    resolved: findings.filter((f) => resolutions[f.key]).length,
  }), [findings, resolutions]);

  const rows = useMemo(() => {
    const order = { FLAGGED: 0, WARNING: 1, INSUFFICIENT_DATA: 2, VALID: 3 };
    return findings
      .filter((f) => {
        if (filter === 'open') return (f.status === STATUS.WARNING || f.status === STATUS.FLAGGED) && !resolutions[f.key];
        if (filter === 'resolved') return Boolean(resolutions[f.key]);
        return f.status === filter;
      })
      .sort((a, b) => order[a.status] - order[b.status] || String(b.recordId).localeCompare(String(a.recordId)));
  }, [findings, resolutions, filter]);

  const FILTERS = [
    ['open', 'Needs review'],
    ['FLAGGED', 'Flagged'],
    ['WARNING', 'Warning'],
    ['INSUFFICIENT_DATA', 'Insufficient data'],
    ['VALID', 'Valid'],
    ['resolved', 'Reviewed'],
  ];

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filter findings">
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" className="chip !min-h-8 !py-1" aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {label} <span className="rounded-full bg-canvas px-1.5 text-xs">{counts[k]}</span>
          </button>
        ))}
      </div>
      <div className="table-scroll rounded-lg border border-line">
        <table className="table table-compact">
          <caption className="sr-only">Validation findings</caption>
          <thead>
            <tr>
              <th scope="col">Status</th>
              {showMember && <th scope="col">Member ID</th>}
              <th scope="col">Session / record</th>
              <th scope="col">Parameter</th>
              <th scope="col">Submitted value</th>
              <th scope="col">Expected</th>
              <th scope="col">Reason</th>
              <th scope="col">Suggested action</th>
              <th scope="col"><span className="sr-only">Review</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => {
              const res = resolutions[f.key];
              return (
                <tr key={f.key}>
                  <td><div className="flex flex-col items-start gap-1"><StatusBadge tone={STATUS_TONES[f.status]}>{STATUS_LABELS[f.status]}</StatusBadge>{f.simulated && <SourceTag kind="simulated" />}</div></td>
                  {showMember && <td className="font-mono text-xs"><Link to={`/manager/members/${f.memberId}?tab=validation`}>{f.memberId}</Link></td>}
                  <td className="font-mono text-xs">{f.sessionId || f.recordId}{f.bookingId && f.sessionId ? <span className="block text-ink-muted">{f.bookingId}</span> : null}</td>
                  <td className="font-medium">{f.parameter}</td>
                  <td>{f.submitted}</td>
                  <td className="text-ink-soft">{f.expected}</td>
                  <td className="min-w-[14rem]">{f.reason}</td>
                  <td className="min-w-[12rem] text-ink-soft">{f.action || '—'}</td>
                  <td className="whitespace-nowrap">
                    {res ? (
                      <div className="text-xs">
                        <p className="flex items-center gap-1 font-semibold text-success-ink"><CheckCircle2 size={12} aria-hidden="true" />{res.outcome === 'verified' ? 'Verified correct' : 'Issue confirmed'}</p>
                        <p className="text-ink-muted">{res.by} · {fmtDT(res.at)}</p>
                        {res.note && <p className="max-w-[12rem] truncate text-ink-muted" title={res.note}>“{res.note}”</p>}
                        {user && <button type="button" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand-blue-ink" onClick={() => run(() => chargeSync.reopenFinding(user.id, f.key))}><RotateCcw size={12} aria-hidden="true" /> Reopen</button>}
                      </div>
                    ) : (f.status === STATUS.WARNING || f.status === STATUS.FLAGGED) && user ? (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActive(f)}>Review</button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr><td colSpan={showMember ? 9 : 8} className="py-8 text-center text-sm text-ink-muted">Nothing in this category.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {active && <ResolveModal finding={active} user={user} onClose={() => setActive(null)} />}
    </div>
  );
}
