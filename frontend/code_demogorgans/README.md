# ChargeSync — Unified Dual-Role EV Charging Platform

Smart EV Charging. Intelligent Energy Distribution.

One React + Vite application with **one sign-in entry point** and two role-based experiences that share the same data:

- **Manager console** (`/manager/*`): KPIs, power gauges, port monitoring, priority scheduling with parameter checklists, charging requests, today's schedule, active sessions, EV-user profiles, validation alerts, analytics, tariffs, notifications, audit logs and settings.
- **EV member portal** (`/member/*`): dashboard, vehicle, slot booking, bookings, charging history, profile and settings.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build
npm run preview    # serve the build on http://localhost:4173
npm run verify     # Node check of the data layer (store, scheduler, validation)
```

### Demo accounts (demo mode only)

| Role | Login |
|---|---|
| Manager | `manager@chargesync.demo` / `Manager@123` |
| EV member | Member ID `CS-2026-00101`, `asha.verma@example.com` / `Member@123` |
| Other members | `CS-2026-00102` … `00105` (same password; emails shown in EV Users) |

New registrations get the next Member ID, starting at `CS-<year>-00125`. Each login page has a "Fill demo credentials" button.

**Try the live sync:** open the manager console in one tab and the member portal in another tab of the same browser. Book a slot as the member: the manager sees a toast, the pending count and the schedule update without a reload. Approve it, and the member's booking turns "Approved" immediately.

## Demo mode vs backend mode

With no `VITE_API_BASE_URL` set, the app runs on a **shared demo store** (`src/services/store/chargeSyncStore.js`):

- It is persisted in `localStorage` and synchronised across tabs with BroadcastChannel and storage events, with a 5-second lifecycle tick as a fallback.
- It plays the backend's role: input validation, ownership checks, role checks and double-booking prevention.
- Passwords are stored only as **salted, iterated SHA-256 hashes**, never in plain text.
- The browser session stores only the account ID. The role is always re-read from the account record.
- Settings → "Reset demo data" restores the seed.

> This is not security. Anything in a browser can be edited. In production the backend must own sessions, authentication, authorization and per-member data scoping. The UI guards (`RequireRole`) only control what is shown.

Set `VITE_API_BASE_URL` to switch `src/services/chargeSyncService.js` to REST calls. The endpoint list is in `CS_ENDPOINTS` and is an **assumed contract**; adjust the paths to the real API.

## Architecture

```
src/
  config/rules.js                 every threshold (site limit, urgency, validation, reliability bands)
  config/navigation.jsx           MANAGER_NAV / MEMBER_NAV (+ legacy MODULES)
  context/AuthContext.jsx         manager login, member login (Member ID), register, RequireRole
  services/
    chargeSyncService.js          facade: role-scoped views + actions (demo store or REST)
    store/chargeSyncStore.js      shared persistent demo store, lifecycle, audit trail
    store/seed.js                 simulated demo data (labelled)
    core/scheduler.js             scheduler (reuses chargingCalculations.js)
    core/slots.js                 available slots, double-booking checks, day timeline
    core/urgency.js               documented urgency rules
    core/validation.js            validation engine + reliability score
    core/memberStats.js, tariff.js
    hardware/telemetryAdapter.js  hardware boundary (simulated / ESP32 placeholder)
  layouts/RoleLayouts.jsx         ManagerLayout (live toasts) / MemberLayout
  pages/auth, pages/manager, pages/member
  components/cs (UI kit), components/manager (gauges, ports, priority, timeline, findings)
```

Existing pieces reused: `chargingCalculations.js` (`assessCharge`, `rankRequests`, `effectiveStationLimit`), `api.js`, the layout shell (sidebar, navbar, mobile navigation, modal, button, badges, tabs), the Analytics, Tariff Management, Audit Logs and Settings pages, and Recharts and Lucide.

### Scheduling (existing algorithm, not a new one)

- Energy required = battery × (target − current) / 100.
- Estimated time = energy ÷ (power limit × efficiency). The power limit is the lowest of the port rating, the vehicle limit and the requested charger limit.
- **Priority score (urgency ratio)** = estimated time ÷ charging time available in the booked slot. A higher score is more urgent. Ties go to the longest wait (`rankRequests`).
- Headroom = max(0, site limit − building load − reserve). Active sessions get power in rank order. A session is reduced to fit the remaining headroom, and paused when less than the minimum operating power (1.4 kW) is left.
- Booking a slot reserves a port. Power is allocated separately by the scheduler, and only while an **approved** booking's slot runs.
- Active-session SOC is an **estimate** built up from allocated power, because no meter is connected.

### Urgency analysis (points)

| Condition | Points |
|---|---|
| Start SOC ≤15% / ≤30% | +2 / +1 |
| Time before departure <2 h / <4 h | +2 / +1 |
| Energy need ≥60% of battery | +1 |
| Urgency ratio ≥0.85 / ≥0.5 | +2 / +1 |
| Target not achievable | +1 |

High ≥4, Moderate ≥2, otherwise Normal. This is an insight for managers only and never penalises a member.

### Validation engine and reliability score

Checks A–F (battery capacity, SOC, charger limit, power, energy, duration) plus record completeness. Each result is **VALID / WARNING / FLAGGED / INSUFFICIENT_DATA**.

- Hard safety limits (SOC range, target > current, charger ≤ vehicle/port/site, battery 5–200 kWh) **block** a booking.
- Everything else is advisory and goes to the manager.

The reliability score covers 8 parameters, each starting at 100:

- An unreviewed warning costs −10 and an unreviewed flag costs −25.
- More than one unusual load reading costs an extra −10.
- A manager review marked "verified correct" removes the deduction. Every review is written to the audit trail.
- Missing telemetry is **not scored**.
- Bands: 85–100 high, 65–84 moderate, below 65 needs verification. These are configurable in Settings.

## Data honesty

- Building load is **simulated** and labelled as such.
- Historical sessions in the seed are **simulated** sample data.
- Sessions completed in the app have `measuredEnergyKwh: null` and use schedule-based estimates. Nothing claims to be hardware-connected.
- To integrate an ESP32, implement `hardware/telemetryAdapter.js` (`esp32Adapter`) and set `VITE_TELEMETRY_ADAPTER=esp32`. The dashboards need no changes.

## Fixes made to the previous code

- Navbar search called `searchModules` / `modulePath`, which were never imported, so typing in search crashed the page.
- `ConfirmDialog` passed `isOpen` to `Modal`, which expects `open`, so the dialog never opened.
- `AuthContext` read `VITE_API_URL` while `api.js` read `VITE_API_BASE_URL`. Both now use `VITE_API_BASE_URL`.

Older unrouted pages (`pages/Dashboard.jsx`, `ChargingRequests.jsx`, `ChargingSessions.jsx`, `ChargingPoints.jsx`, `EVManagement.jsx`, `ResidentManagement.jsx`, `LandingPage.jsx`, `LoginPage.jsx`, `ResidentRequest.jsx`) and `services/schedulerService.js` are kept unchanged for reference. Several of them target a service API that no longer exists. The previous route table is in `src/legacy/AppV1.jsx`. Old URLs `/app/*` and `/resident/request` redirect to the new screens.
