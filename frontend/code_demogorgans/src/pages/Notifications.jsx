import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell, CheckCheck, Search, X, FilePlus2, ClipboardCheck, Activity, Shuffle,
  Clock, Zap, WifiOff, Cpu, Ban,
} from 'lucide-react';
import {
  PageHeader, Card, Notice, Tag, inputCls, btnCls, fmtDateTime,
} from '../components/admin/AdminUI';

/* Demonstration notifications. A real implementation would receive these from the backend. */

const TYPES = {
  new_request: { label: 'New request', Icon: FilePlus2, link: '/charging-requests' },
  decision: { label: 'Request decision', Icon: ClipboardCheck, link: '/charging-requests' },
  session: { label: 'Session update', Icon: Activity, link: '/charging-sessions' },
  allocation: { label: 'Allocation change', Icon: Shuffle, link: '/scheduler' },
  deadline: { label: 'Deadline risk', Icon: Clock, link: '/scheduler' },
  capacity: { label: 'Capacity warning', Icon: Zap, link: '/load-monitoring' },
  stale: { label: 'Stale data', Icon: WifiOff, link: '/load-monitoring' },
  milp: { label: 'MILP failure', Icon: Cpu, link: '/scheduler' },
  infeasible: { label: 'Unfeasible request', Icon: Ban, link: '/scheduler' },
};

const SEVERITY = {
  info: { tone: 'info', label: 'Info' },
  warning: { tone: 'warning', label: 'Warning' },
  critical: { tone: 'danger', label: 'Critical' },
};

const mAgo = (m) => new Date(Date.now() - m * 60000).toISOString();

const SEED = [
  { id: 'n1', type: 'capacity', severity: 'critical', title: 'Feeder utilization above warning level', body: 'Software-reported utilization crossed the configured warning level in the last reading.', at: mAgo(6), read: false },
  { id: 'n2', type: 'stale', severity: 'warning', title: 'Building load data is stale', body: 'No building load reading received for more than the expected interval. Displayed values may be out of date.', at: mAgo(14), read: false },
  { id: 'n3', type: 'milp', severity: 'critical', title: 'MILP optimization run failed', body: 'The backend reported a failed optimization run. The priority-based scheduler remains the primary method.', at: mAgo(32), read: false },
  { id: 'n4', type: 'deadline', severity: 'warning', title: 'Deadline risk: EV-004', body: 'Required energy may not be delivered before the stated departure time at the current allocation.', at: mAgo(55), read: false },
  { id: 'n5', type: 'infeasible', severity: 'warning', title: 'Request REQ-1042 is unfeasible', body: 'Required energy exceeds what can be delivered before the departure deadline.', at: mAgo(90), read: true },
  { id: 'n6', type: 'new_request', severity: 'info', title: 'New charging request submitted', body: 'REQ-1047 is waiting for manager review.', at: mAgo(120), read: false },
  { id: 'n7', type: 'decision', severity: 'info', title: 'Request REQ-1039 approved', body: 'Approved by the facility manager account.', at: mAgo(190), read: true },
  { id: 'n8', type: 'allocation', severity: 'info', title: 'Allocation changed for EV-002', body: 'Allocated power was updated by the scheduler.', at: mAgo(240), read: true },
  { id: 'n9', type: 'session', severity: 'info', title: 'Session completed for EV-006', body: 'Target state of charge reached.', at: mAgo(410), read: true },
];

export default function Notifications() {
  const [items, setItems] = useState(SEED);
  const [tab, setTab] = useState('all');
  const [type, setType] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [q, setQ] = useState('');

  const unread = items.filter((n) => !n.read).length;

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .filter((n) => (tab === 'unread' ? !n.read : true))
      .filter((n) => (type === 'all' ? true : n.type === type))
      .filter((n) => (severity === 'all' ? true : n.severity === severity))
      .filter((n) => !needle || `${n.title} ${n.body}`.toLowerCase().includes(needle))
      .sort((a, b) => new Date(b.at) - new Date(a.at));
  }, [items, tab, type, severity, q]);

  const toggleRead = (id) => setItems((l) => l.map((n) => (n.id === id ? { ...n, read: !n.read } : n)));
  const dismiss = (id) => setItems((l) => l.filter((n) => n.id !== id));
  const markAll = () => setItems((l) => l.map((n) => ({ ...n, read: true })));

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Requests, scheduling events and system warnings reported to the facility manager."
        actions={
          <button type="button" className={btnCls('secondary')} onClick={markAll} disabled={unread === 0}>
            <CheckCheck className="h-4 w-4" aria-hidden="true" /> Mark all as read
          </button>
        }
      />

      <Notice tone="warning" title="Demonstration notifications">
        These items are sample data. Capacity, stale-data and MILP messages shown here are not from a live backend.
      </Notice>

      <Card>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div role="tablist" aria-label="Notification filter" className="inline-flex rounded-lg border border-slate-200 p-0.5">
            {[
              { id: 'all', label: `All (${items.length})` },
              { id: 'unread', label: `Unread (${unread})` },
            ].map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  tab === t.id ? 'bg-emerald-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="grid gap-2 sm:grid-cols-3 lg:w-2/3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
              <label htmlFor="n-search" className="sr-only">Search notifications</label>
              <input id="n-search" type="search" className={`${inputCls} pl-8`} placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div>
              <label htmlFor="n-type" className="sr-only">Filter by type</label>
              <select id="n-type" className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>
                <option value="all">All types</option>
                {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="n-sev" className="sr-only">Filter by severity</label>
              <select id="n-sev" className={inputCls} value={severity} onChange={(e) => setSeverity(e.target.value)}>
                <option value="all">All severities</option>
                {Object.entries(SEVERITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          </div>
        </div>

        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center">
            <Bell className="h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="font-medium text-slate-800">No notifications match</p>
            <p className="text-sm text-slate-500">Clear the search or filters to see all notifications.</p>
            <button type="button" className={btnCls('secondary')} onClick={() => { setQ(''); setType('all'); setSeverity('all'); setTab('all'); }}>
              Clear filters
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100" aria-live="polite">
            {shown.map((n) => {
              const T = TYPES[n.type];
              const S = SEVERITY[n.severity];
              return (
                <li key={n.id} className={`flex gap-3 py-3 ${n.read ? '' : 'bg-emerald-50/40'}`}>
                  <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${n.read ? 'bg-slate-100 text-slate-500' : 'bg-emerald-100 text-emerald-800'}`}>
                    <T.Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={`text-sm ${n.read ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'}`}>{n.title}</h3>
                      <Tag tone={S.tone}>{S.label}</Tag>
                      <Tag>{T.label}</Tag>
                      {!n.read && <span className="sr-only">Unread</span>}
                    </div>
                    <p className="mt-0.5 text-sm text-slate-600">{n.body}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <time dateTime={n.at}>{fmtDateTime(n.at)}</time>
                      <Link to={T.link} className="font-medium text-emerald-800 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                        Open related page
                      </Link>
                      <button type="button" className="font-medium text-slate-700 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" onClick={() => toggleRead(n.id)}>
                        {n.read ? 'Mark as unread' : 'Mark as read'}
                      </button>
                    </div>
                  </div>
                  <button type="button" onClick={() => dismiss(n.id)} aria-label={`Dismiss: ${n.title}`}
                    className="h-8 w-8 shrink-0 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                    <X className="mx-auto h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}