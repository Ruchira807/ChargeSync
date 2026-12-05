import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { BellRing, CalendarClock, ClipboardList, Eye, FileClock, Settings, UserCircle, X } from 'lucide-react';

import DashboardLayout from '../components/layout/DashboardLayout.jsx';
import { MANAGER_NAV, MEMBER_NAV } from '../config/navigation.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useManagerData, useMemberData } from '../hooks/useChargeSync.js';
import { LiveBadge, SourceTag, fmtDT, kw, kwh, BookingStatus } from '../components/cs/ui.jsx';
import { USE_MOCK } from '../services/api.js';

export const useManagerCtx = () => useOutletContext();
export const useMemberCtx = () => useOutletContext();

const demoFooter = USE_MOCK ? 'Demo mode · shared simulated data, not connected to chargers' : 'Connected to ChargeSync backend';

/* --------------------------- live booking toasts -------------------------- */

function BookingToasts({ view }) {
  const navigate = useNavigate();
  const seen = useRef(null);
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    if (!view) return;
    const fresh = view.notifications.filter((n) => n.type === 'new_booking');
    if (seen.current === null) {
      seen.current = new Set(fresh.map((n) => n.id)); // don't toast what existed before this page opened
      return;
    }
    const incoming = fresh.filter((n) => !seen.current.has(n.id));
    if (!incoming.length) return;
    incoming.forEach((n) => seen.current.add(n.id));
    setToasts((t) => [...incoming.map((n) => ({ id: n.id, bookingId: n.bookingId })), ...t].slice(0, 3));
  }, [view]);

  useEffect(() => {
    if (!toasts.length) return undefined;
    const timer = setTimeout(() => setToasts((t) => t.slice(0, -1)), 15000);
    return () => clearTimeout(timer);
  }, [toasts]);

  if (!view || !toasts.length) return null;
  return (
    <div className="pointer-events-none fixed right-3 top-16 z-50 flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-3" aria-live="polite">
      {toasts.map((t) => {
        const b = view.bookings.find((x) => x.id === t.bookingId);
        if (!b) return null;
        const vehicle = view.vehicles.find((v) => v.id === b.vehicleId);
        const energy = (b.batteryKwh * (b.targetSoc - b.currentSoc)) / 100;
        return (
          <div key={t.id} role="status" className="card pointer-events-auto animate-toast-in overflow-hidden border-brand-cyan/50 shadow-overlay">
            <div className="flex items-center justify-between gap-2 bg-brand-forest px-4 py-2 text-white">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <BellRing size={16} aria-hidden="true" /> New booking request
              </p>
              <button type="button" className="rounded p-1 hover:bg-white/10" aria-label="Dismiss notification" onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 px-4 py-3 text-xs">
              <div><dt className="text-ink-muted">Member ID</dt><dd className="font-mono font-semibold">{b.memberId}</dd></div>
              <div><dt className="text-ink-muted">Customer</dt><dd className="font-semibold">{b.name}</dd></div>
              <div><dt className="text-ink-muted">Vehicle</dt><dd>{b.vehicleId}{vehicle ? ` · ${vehicle.model}` : ''}</dd></div>
              <div><dt className="text-ink-muted">Battery</dt><dd>{kwh(b.batteryKwh)}</dd></div>
              <div><dt className="text-ink-muted">SOC</dt><dd>{b.currentSoc}% → {b.targetSoc}%</dd></div>
              <div><dt className="text-ink-muted">Charger limit</dt><dd>{kw(b.chargerLimitKw)}</dd></div>
              <div><dt className="text-ink-muted">Arrival</dt><dd>{fmtDT(b.arrivalAt)}</dd></div>
              <div><dt className="text-ink-muted">Departure</dt><dd>{fmtDT(b.departureAt)}</dd></div>
              <div><dt className="text-ink-muted">Requested energy</dt><dd>{kwh(energy)}</dd></div>
              <div><dt className="text-ink-muted">Status</dt><dd><BookingStatus status={b.status} /></dd></div>
            </dl>
            <div className="flex justify-end gap-2 border-t border-line px-4 py-2.5">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setToasts((all) => all.filter((x) => x.id !== t.id));
                  navigate(`/manager/requests?booking=${encodeURIComponent(b.id)}`);
                }}
              >
                <Eye size={14} aria-hidden="true" /> View details
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------ manager shell ----------------------------- */

export function ManagerLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { view, error, syncedAt, refresh } = useManagerData();

  const badges = useMemo(() => {
    if (!view) return {};
    const openFlags = view.members.reduce((s, m) => s + m.findings.filter((f) => f.status === 'FLAGGED' && !view.resolutions[f.key]).length, 0);
    return { requests: view.kpis.pendingRequests, notifications: view.kpis.unreadNotifications, validation: openFlags };
  }, [view]);

  return (
    <DashboardLayout
      nav={MANAGER_NAV}
      user={{ name: user.name, roleLabel: 'Manager', subtitle: view?.siteConfig?.site_name || user.facility || 'ChargeSync site', tag: USE_MOCK ? <SourceTag kind="simulated" /> : <SourceTag kind="backend" /> }}
      badges={badges}
      unreadAlerts={badges.notifications || 0}
      notificationsTo="/manager/notifications"
      menuLinks={[
        { to: '/manager/settings', label: 'Settings', icon: Settings },
        { to: '/manager/audit-logs', label: 'Audit logs', icon: FileClock },
        { to: '/manager/requests', label: 'Charging requests', icon: ClipboardList },
      ]}
      status={<LiveBadge syncedAt={syncedAt} />}
      footer={demoFooter}
      outletContext={{ view, error, syncedAt, user, refresh }}
      onSignOut={async () => {
        await logout();
        navigate('/', { replace: true });
      }}
      overlay={USE_MOCK ? <BookingToasts view={view} /> : null}
    />
  );
}

/* ------------------------------ member shell ------------------------------ */

export function MemberLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { view, error, syncedAt, refresh } = useMemberData(user?.memberId);
  const unread = view ? view.notifications.filter((n) => !n.read).length : 0;

  return (
    <DashboardLayout
      nav={MEMBER_NAV}
      user={{ name: user.name, roleLabel: 'EV Member', subtitle: user.memberId, tag: USE_MOCK && !user.verified ? <span className="badge badge-warning">Unverified demo account</span> : !USE_MOCK ? <SourceTag kind="backend" /> : null }}
      badges={{ updates: unread }}
      unreadAlerts={unread}
      notificationsTo="/member/bookings#updates"
      menuLinks={[
        { to: '/member/profile', label: 'My profile', icon: UserCircle },
        { to: '/member/bookings', label: 'My bookings', icon: CalendarClock },
        { to: '/member/settings', label: 'Settings', icon: Settings },
      ]}
      status={<LiveBadge syncedAt={syncedAt} />}
      footer={demoFooter}
      outletContext={{ view, error, syncedAt, user, refresh }}
      onSignOut={async () => {
        await logout();
        navigate('/', { replace: true });
      }}
    />
  );
}
