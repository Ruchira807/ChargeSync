import {
  Activity,
  BarChart3,
  Bell,
  Car,
  ClipboardList,
  Cpu,
  FileClock,
  LayoutDashboard,
  ListChecks,
  PlugZap,
  Settings,
  TrendingUp,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';

/* ==========================================================================
   Navigation configuration: single source for the router, sidebar, mobile
   navigation, navbar title and global search.
   `api`  = what the backend will supply.  `mock` = what the demo shows until then.
   ========================================================================== */

export const APP_BASE = '/app';

export const MODULES = [
  {
    group: 'Overview',
    path: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    prd: ['F01-F09', 'Section 5'],
    summary:
      'Facility overview: site limit, building and EV load, headroom, utilization, active sessions and system status.',
    api: 'Site snapshot, session counts, alerts, scheduler status.',
    mock: 'Simulated base-load profile, labelled Simulated.',
  },
  {
    group: 'Charging operations',
    path: 'requests',
    label: 'Charging Requests',
    icon: ClipboardList,
    prd: ['F13', 'F14', 'F16', 'F18'],
    summary:
      'Review, create, approve, reject or update requests using current SOC, target SOC and departure time, with calculated energy and urgency.',
    api: 'Requests, validation results, calculated energy, urgency, feasibility.',
    mock: 'Sample request list and update history.',
  },
  {
    group: 'Charging operations',
    path: 'sessions',
    label: 'Charging Sessions',
    icon: PlugZap,
    prd: ['F17', 'F19', 'Section 6.4'],
    summary:
      'Session states, queue, allocated power, progress, deadline risk and shortfall. Connection state is shown separately from charging state.',
    api: 'Sessions, allocations, progress, feasibility, shortfall.',
    mock: 'Sample sessions across all ten states.',
  },
  {
    group: 'Charging operations',
    path: 'evs',
    label: 'EV Management',
    icon: Car,
    prd: ['F11', 'F15'],
    summary:
      'EV records with battery capacity, maximum vehicle charge power and an optional taper profile.',
    api: 'EV CRUD, owner links, validation.',
    mock: 'Sample EV profiles.',
  },
  {
    group: 'Charging operations',
    path: 'residents',
    label: 'Residents',
    icon: Users,
    prd: ['F10', 'Section 2.2'],
    summary:
      'Resident accounts and registered EVs, showing only what charging operations require.',
    api: 'Resident CRUD, roles.',
    mock: 'Sample residents.',
  },
  {
    group: 'Charging operations',
    path: 'charging-points',
    label: 'Charging Points',
    icon: Zap,
    prd: ['F12', 'Section 4.11'],
    summary:
      'Charging-point records with maximum power, minimum operating power and status.',
    api: 'Charging-point CRUD and status.',
    mock: 'Sample charging points.',
  },
  {
    group: 'Scheduling',
    path: 'scheduler',
    label: 'Priority Scheduler',
    icon: ListChecks,
    prd: ['Section 7.3-7.9'],
    summary:
      'Priority ranking, waiting-time tie-breaks, allocation changes, preemption and infeasible requests.',
    api: 'Ranked queue, allocations per 15-minute interval, reallocation events.',
    mock: 'Sample ranked queue.',
  },
  {
    group: 'Scheduling',
    path: 'optimization',
    label: 'MILP Optimization',
    icon: Cpu,
    prd: ['Section 7.6'],
    summary:
      'Secondary optimization runs: trigger, status, duration and result summary. Priority scheduling remains the fallback.',
    api: 'Optimization runs, status, failures.',
    mock: 'Sample runs including a failure case.',
  },
  {
    group: 'Monitoring',
    path: 'load-monitoring',
    label: 'Load Monitoring',
    icon: Activity,
    prd: ['Section 8', 'F07', 'F09'],
    summary:
      'Measured vs allocated power, data freshness, peak demand and capacity warnings. Informational only.',
    api: 'Site-load snapshots with source and timestamp.',
    mock: 'Simulated readings, labelled Simulated.',
  },
  {
    group: 'Monitoring',
    path: 'forecasting',
    label: 'Load Forecasting',
    icon: TrendingUp,
    prd: ['Section 10'],
    summary:
      '15-minute and 1-hour building-load forecasts, kept visually separate from measured values.',
    api: 'Forecasts, model version, evaluation metrics.',
    mock: 'Sample forecast series.',
  },
  {
    group: 'Energy and cost',
    path: 'tariffs',
    label: 'Tariffs',
    icon: Wallet,
    prd: ['Section 9.2-9.4'],
    summary:
      'Flat, time-of-use and peak/off-peak tariff configuration, plus optional incentives.',
    api: 'Tariff CRUD and cost estimation.',
    mock: 'Sample tariff set.',
  },
  {
    group: 'Energy and cost',
    path: 'analytics',
    label: 'Energy Analytics',
    icon: BarChart3,
    prd: ['Section 9.3', '9.5'],
    summary:
      'Consumption history, per-EV cost estimates and coordinated vs uncoordinated savings with stated assumptions.',
    api: 'Aggregated consumption, cost, baseline comparison.',
    mock: 'Sample reporting period.',
  },
  {
    group: 'System',
    path: 'notifications',
    label: 'Notifications',
    icon: Bell,
    prd: ['Section 12.1'],
    summary:
      'Actionable alerts: capacity, stale data, MILP failure, infeasible deadlines and suspicious changes.',
    api: 'Alerts with severity, status and acknowledgement.',
    mock: 'Sample alerts of each severity.',
  },
  {
    group: 'System',
    path: 'audit-logs',
    label: 'Audit Logs',
    icon: FileClock,
    prd: ['Section 12.3', '6.5'],
    summary:
      'Timestamped events with actor, before/after values and outcome.',
    api: 'Audit events with filtering.',
    mock: 'Sample audit trail.',
  },
  {
    group: 'System',
    path: 'settings',
    label: 'Settings',
    icon: Settings,
    prd: ['Section 5.3 (7)'],
    summary:
      'Feeder limit, reserve capacity, scheduling thresholds, charging efficiency and user roles.',
    api: 'Facility configuration read/write.',
    mock: 'Sample configuration.',
  },
];

export const NAV_GROUPS = MODULES.reduce((acc, m) => {
  (acc[m.group] ||= []).push(m);
  return acc;
}, {});

export const modulePath = (m) => `${APP_BASE}/${m.path}`;

/** Find the module that owns a pathname (supports nested routes such as /app/requests/123). */
export function getModuleByPath(pathname) {
  return MODULES.find(
    (m) => pathname === modulePath(m) || pathname.startsWith(`${modulePath(m)}/`)
  );
}

/** Quick-access tabs for the mobile bottom bar. */
const MOBILE_TAB_LABELS = {
  dashboard: 'Dashboard',
  requests: 'Requests',
  sessions: 'Sessions',
  'load-monitoring': 'Monitoring',
};
export const MOBILE_TABS = MODULES.filter((m) => MOBILE_TAB_LABELS[m.path]).map((m) => ({
  ...m,
  shortLabel: MOBILE_TAB_LABELS[m.path],
}));

/** Search manager pages by name, group, description or PRD id (e.g. "F13"). */
export function searchModules(query, limit = 6) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return MODULES.map((m) => {
    const label = m.label.toLowerCase();
    const haystack = [label, m.group.toLowerCase(), m.summary.toLowerCase(), m.prd.join(' ').toLowerCase()].join(' ');
    if (!haystack.includes(q)) return null;
    const score = label.startsWith(q) ? 0 : label.includes(q) ? 1 : 2;
    return { m, score };
  })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((r) => r.m);
}
/* ==========================================================================
   ROLE-BASED NAVIGATION (ChargeSync dual-role build)
   One application, two navigation systems. Managers never see member
   navigation and members never see manager navigation; routes are also
   protected by <RequireRole>.
   ========================================================================== */

import {
  CalendarClock,
  CalendarPlus,
  Gauge,
  History,
  Home,
  ListOrdered,
  ShieldAlert,
  UserCircle,
  Wallet as WalletIcon,
} from 'lucide-react';

const navItem = (group, path, label, icon, summary, extra = {}) => ({ group, path, label, icon, summary, ...extra });

export const MANAGER_NAV = {
  role: 'manager',
  base: '/manager',
  home: '/manager/overview',
  areaLabel: 'Manager sections',
  title: 'Manager console',
  items: [
    navItem('Overview', 'overview', 'Overview', LayoutDashboard, 'KPIs, power gauges, ports, priority queue and today’s schedule.', { mobile: 'Overview' }),
    navItem('Overview', 'power', 'Power Monitoring', Gauge, 'Site capacity, building load, EV load and remaining power.'),
    navItem('Overview', 'ports', 'Charging Ports', PlugZap, 'Port grid and table: available, occupied and faulty ports.', { mobile: 'Ports' }),
    navItem('Scheduling', 'priority', 'Priority Scheduling', ListOrdered, 'Scheduler ranking with parameter checklists and reasons.'),
    navItem('Scheduling', 'requests', 'Charging Requests', ClipboardList, 'Incoming bookings to approve or reject.', { badgeKey: 'requests', mobile: 'Requests' }),
    navItem('Scheduling', 'schedule', "Today's Schedule", CalendarClock, 'Available and booked slots per port, any date.', { mobile: 'Schedule' }),
    navItem('Scheduling', 'sessions', 'Active Sessions', Activity, 'Sessions charging now; start or complete sessions.'),
    navItem('Members', 'members', 'EV Users', Users, 'Member lookup, profiles, history, urgency and reliability.'),
    navItem('Members', 'validation', 'Validation Alerts', ShieldAlert, 'Flagged and unusual charging data awaiting review.', { badgeKey: 'validation' }),
    navItem('Insights & system', 'analytics', 'Analytics', BarChart3, 'Energy consumption and cost analysis.'),
    navItem('Insights & system', 'tariffs', 'Tariffs', WalletIcon, 'Tariff configuration.'),
    navItem('Insights & system', 'notifications', 'Notifications', Bell, 'Live booking and system notifications.', { badgeKey: 'notifications' }),
    navItem('Insights & system', 'audit-logs', 'Audit Logs', FileClock, 'Manager actions and verification trail.'),
    navItem('Insights & system', 'settings', 'Settings', Settings, 'Site rules, thresholds and facility settings.'),
  ],
};

export const MEMBER_NAV = {
  role: 'ev_user',
  base: '/member',
  home: '/member/dashboard',
  areaLabel: 'My ChargeSync',
  title: 'EV member portal',
  items: [
    navItem('My ChargeSync', 'dashboard', 'My Dashboard', Home, 'Your charging overview.', { mobile: 'Home' }),
    navItem('My ChargeSync', 'vehicle', 'My Vehicle', Car, 'Vehicle details and charging limits.'),
    navItem('My ChargeSync', 'book', 'Book a Slot', CalendarPlus, 'Book your EV charging slot.', { mobile: 'Book' }),
    navItem('My ChargeSync', 'bookings', 'My Bookings', ClipboardList, 'Upcoming, active, completed and cancelled bookings.', { badgeKey: 'updates', mobile: 'Bookings' }),
    navItem('My ChargeSync', 'history', 'Charging History', History, 'Your past charging sessions.', { mobile: 'History' }),
    navItem('Account', 'profile', 'My Profile', UserCircle, 'Name, email, Member ID and vehicle.'),
    navItem('Account', 'settings', 'Settings', Settings, 'Account settings and password.'),
  ],
};

export const navGroups = (nav) =>
  nav.items.reduce((acc, item) => {
    (acc[item.group] ||= []).push(item);
    return acc;
  }, {});

export const navPath = (nav, item) => `${nav.base}/${item.path}`;

export function findNavItem(nav, pathname) {
  return nav.items.find((i) => pathname === navPath(nav, i) || pathname.startsWith(`${navPath(nav, i)}/`));
}

export function searchNav(nav, query, limit = 6) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return nav.items
    .map((item) => {
      const label = item.label.toLowerCase();
      const hay = `${label} ${item.group.toLowerCase()} ${item.summary.toLowerCase()}`;
      if (!hay.includes(q)) return null;
      return { item, score: label.startsWith(q) ? 0 : label.includes(q) ? 1 : 2 };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((r) => r.item);
}
