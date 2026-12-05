import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, Search, ScrollText } from 'lucide-react';
import {
  PageHeader, Card, Notice, Tag, inputCls, btnCls, downloadCsv, fmtDateTime,
} from '../components/admin/AdminUI';

/* Demonstration audit entries. A real audit trail must be written and stored by the backend;
   the frontend only displays it and must never be the source of truth. */

const mAgo = (m) => new Date(Date.now() - m * 60000).toISOString();

const SEED = [
  { id: 'a1', at: mAgo(8), source: 'Manager account (demo)', type: 'Request decision', target: 'REQ-1039', outcome: 'success', before: { status: 'pending' }, after: { status: 'approved' } },
  { id: 'a2', at: mAgo(25), source: 'Scheduler (backend)', type: 'Allocation change', target: 'EV-002', outcome: 'success', before: { allocatedKw: 7.4 }, after: { allocatedKw: 5.2 } },
  { id: 'a3', at: mAgo(41), source: 'Scheduler (backend)', type: 'MILP optimization run', target: 'Run #118', outcome: 'failure', before: null, after: { error: 'Solver did not return a solution' } },
  { id: 'a4', at: mAgo(75), source: 'Manager account (demo)', type: 'Settings change', target: 'Reserve capacity', outcome: 'success', before: { reserveKw: '—' }, after: { reserveKw: '—' } },
  { id: 'a5', at: mAgo(130), source: 'Manager account (demo)', type: 'Request decision', target: 'REQ-1042', outcome: 'success', before: { status: 'pending' }, after: { status: 'rejected', reason: 'Deadline not feasible' } },
  { id: 'a6', at: mAgo(210), source: 'Manager account (demo)', type: 'Tariff change', target: 'Time-of-Use tariff', outcome: 'success', before: { peakRate: '9.00' }, after: { peakRate: '9.50' } },
  { id: 'a7', at: mAgo(330), source: 'Manager account (demo)', type: 'Scheduling refresh request', target: 'Scheduler', outcome: 'failure', before: null, after: { error: 'Backend unavailable' } },
  { id: 'a8', at: mAgo(500), source: 'Manager account (demo)', type: 'Sign in', target: 'Session', outcome: 'success', before: null, after: null },
];

const OUTCOME = {
  success: { tone: 'success', label: 'Success' },
  failure: { tone: 'danger', label: 'Failed' },
};

const PAGE_SIZE = 6;

function ValueBlock({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-medium text-slate-500">{label}</p>
      {value ? (
        <pre className="overflow-x-auto rounded-md bg-slate-50 p-2 text-xs text-slate-800">{JSON.stringify(value, null, 2)}</pre>
      ) : (
        <p className="text-xs text-slate-400">Not recorded</p>
      )}
    </div>
  );
}

export default function AuditLogs({ entries, liveSource = false }) {
  const DATA = entries ?? SEED;
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [outcome, setOutcome] = useState('all');
  const [sort, setSort] = useState('desc');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(() => new Set());

  const types = useMemo(() => [...new Set(DATA.map((e) => e.type))], [DATA]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return DATA
      .filter((e) => (type === 'all' ? true : e.type === type))
      .filter((e) => (outcome === 'all' ? true : e.outcome === outcome))
      .filter((e) => !n || `${e.source} ${e.type} ${e.target} ${JSON.stringify(e.before)} ${JSON.stringify(e.after)}`.toLowerCase().includes(n))
      .sort((a, b) => (sort === 'desc' ? 1 : -1) * (new Date(b.at) - new Date(a.at)));
  }, [DATA, q, type, outcome, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const toggle = (id) =>
    setOpen((s) => {
      const next = new Set(s);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const reset = () => { setQ(''); setType('all'); setOutcome('all'); setPage(1); };
  const onFilter = (fn) => (e) => { fn(e.target.value); setPage(1); };

  const exportCsv = () =>
    downloadCsv('chargesync-audit-log-demo.csv', [
      ['DEMONSTRATION DATA'],
      ['Timestamp', 'Source', 'Event type', 'Target', 'Before', 'After', 'Outcome'],
      ...filtered.map((e) => [e.at, e.source, e.type, e.target, e.before ? JSON.stringify(e.before) : '', e.after ? JSON.stringify(e.after) : '', e.outcome]),
    ]);

  return (
    <div>
      <PageHeader
        title="Audit logs"
        description="A record of who or what changed requests, allocations, settings and tariffs, with the values before and after."
        actions={
          <button type="button" className={btnCls('secondary')} onClick={exportCsv} disabled={filtered.length === 0}>
            <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
          </button>
        }
      />

      {liveSource ? (
        <Notice tone="info" title="Shared demo audit trail">
          Entries are written by real actions in this app (bookings, decisions, verifications, settings) and stored in the shared demo store. In production the backend must record the authoritative audit trail.
        </Notice>
      ) : (
        <Notice tone="warning" title="Demonstration log">
          Entries are sample data. An authoritative audit trail must be recorded by the backend; this page only displays it.
        </Notice>
      )}

      <Card>
        <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
            <label htmlFor="al-search" className="sr-only">Search audit log</label>
            <input id="al-search" type="search" className={`${inputCls} pl-8`} placeholder="Search source, target or values" value={q} onChange={onFilter(setQ)} />
          </div>
          <div>
            <label htmlFor="al-type" className="sr-only">Event type</label>
            <select id="al-type" className={inputCls} value={type} onChange={onFilter(setType)}>
              <option value="all">All event types</option>
              {types.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="al-out" className="sr-only">Outcome</label>
            <select id="al-out" className={inputCls} value={outcome} onChange={onFilter(setOutcome)}>
              <option value="all">All outcomes</option>
              <option value="success">Success</option>
              <option value="failure">Failed</option>
            </select>
          </div>
          <div>
            <label htmlFor="al-sort" className="sr-only">Sort order</label>
            <select id="al-sort" className={inputCls} value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="desc">Newest first</option>
              <option value="asc">Oldest first</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center">
            <ScrollText className="h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="font-medium text-slate-800">No log entries match</p>
            <button type="button" className={btnCls('secondary')} onClick={reset}>Clear filters</button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <caption className="sr-only">Audit log entries</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <th scope="col" className="w-8 py-2"><span className="sr-only">Details</span></th>
                    <th scope="col" className="py-2 pr-3 font-medium">Timestamp</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Account / source</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Event</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Target</th>
                    <th scope="col" className="py-2 font-medium">Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => {
                    const isOpen = open.has(e.id);
                    return (
                      <FragmentRow key={e.id} e={e} isOpen={isOpen} onToggle={() => toggle(e.id)} />
                    );
                  })}
                </tbody>
              </table>
            </div>

            <nav className="mt-3 flex items-center justify-between text-sm" aria-label="Audit log pagination">
              <p className="text-slate-600">
                Showing {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, filtered.length)} of {filtered.length}
              </p>
              <div className="flex items-center gap-2">
                <button type="button" className={btnCls('secondary')} onClick={() => setPage(current - 1)} disabled={current <= 1}>Previous</button>
                <span aria-current="page" className="text-slate-700">Page {current} of {pages}</span>
                <button type="button" className={btnCls('secondary')} onClick={() => setPage(current + 1)} disabled={current >= pages}>Next</button>
              </div>
            </nav>
          </>
        )}
      </Card>
    </div>
  );
}

function FragmentRow({ e, isOpen, onToggle }) {
  const O = OUTCOME[e.outcome];
  const panelId = `audit-${e.id}`;
  return (
    <>
      <tr className="border-b border-slate-100 align-top">
        <td className="py-2">
          <button type="button" onClick={onToggle} aria-expanded={isOpen} aria-controls={panelId}
            aria-label={`${isOpen ? 'Hide' : 'Show'} before and after values for ${e.type} on ${e.target}`}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
            {isOpen ? <ChevronDown className="h-4 w-4" aria-hidden="true" /> : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
          </button>
        </td>
        <td className="whitespace-nowrap py-2 pr-3 text-slate-700"><time dateTime={e.at}>{fmtDateTime(e.at)}</time></td>
        <td className="py-2 pr-3 text-slate-700">{e.source}</td>
        <td className="py-2 pr-3 font-medium text-slate-900">{e.type}</td>
        <td className="py-2 pr-3 text-slate-700">{e.target}</td>
        <td className="py-2"><Tag tone={O.tone}>{O.label}</Tag></td>
      </tr>
      {isOpen && (
        <tr id={panelId} className="border-b border-slate-100 bg-slate-50/60">
          <td />
          <td colSpan={5} className="py-3 pr-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <ValueBlock label="Before" value={e.before} />
              <ValueBlock label="After" value={e.after} />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}