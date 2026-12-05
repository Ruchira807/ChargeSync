import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { RequireRole } from './context/AuthContext.jsx';
import { LoadingBlock } from './components/cs/ui.jsx';
import { ForgotPasswordPage, ManagerLoginPage, MemberLoginPage, RegisterPage, WelcomePage } from './pages/auth/AuthPages.jsx';
import NotFound from './pages/NotFound.jsx';

/* Role layouts and pages are split into their own chunks so each role only
   downloads what it uses. */
const ManagerLayout = lazy(() => import('./layouts/RoleLayouts.jsx').then((m) => ({ default: m.ManagerLayout })));
const MemberLayout = lazy(() => import('./layouts/RoleLayouts.jsx').then((m) => ({ default: m.MemberLayout })));
const mgr = (name) => lazy(() => import('./pages/manager/ManagerPages.jsx').then((m) => ({ default: m[name] })));
const mbrs = (name) => lazy(() => import('./pages/manager/MemberPages.jsx').then((m) => ({ default: m[name] })));
const user = (name) => lazy(() => import('./pages/member/MemberPages.jsx').then((m) => ({ default: m[name] })));

const ManagerOverview = mgr('ManagerOverview');
const PowerMonitoring = mgr('PowerMonitoring');
const ChargingPortsPage = mgr('ChargingPortsPage');
const PrioritySchedulingPage = mgr('PrioritySchedulingPage');
const ChargingRequestsManager = mgr('ChargingRequestsManager');
const TodaySchedulePage = mgr('TodaySchedulePage');
const ActiveSessionsPage = mgr('ActiveSessionsPage');
const ManagerNotifications = mgr('ManagerNotifications');
const ValidationAlertsPage = mgr('ValidationAlertsPage');
const ManagerSettingsPage = mgr('ManagerSettingsPage');
const ManagerAuditPage = mgr('ManagerAuditPage');
const MembersPage = mbrs('MembersPage');
const MemberProfilePage = mbrs('MemberProfilePage');
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const TariffManagement = lazy(() => import('./pages/TariffManagement.jsx'));

const MemberDashboard = user('MemberDashboard');
const MemberVehicle = user('MemberVehicle');
const BookSlot = user('BookSlot');
const MyBookings = user('MyBookings');
const ChargingHistory = user('ChargingHistory');
const MemberProfile = user('MemberProfile');
const MemberSettings = user('MemberSettings');

function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

const page = (el) => <Suspense fallback={<LoadingBlock />}>{el}</Suspense>;

export default function App() {
  return (
    <>
      <RouteEffects />
      <Suspense fallback={<LoadingBlock text="Loading ChargeSync…" />}>
        <Routes>
          {/* One authentication entry point */}
          <Route path="/" element={<WelcomePage />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/login/manager" element={<ManagerLoginPage />} />
          <Route path="/login/member" element={<MemberLoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />

          {/* Manager console — managers only */}
          <Route path="/manager" element={<RequireRole role="manager"><ManagerLayout /></RequireRole>}>
            <Route index element={<Navigate to="overview" replace />} />
            <Route path="overview" element={page(<ManagerOverview />)} />
            <Route path="power" element={page(<PowerMonitoring />)} />
            <Route path="ports" element={page(<ChargingPortsPage />)} />
            <Route path="priority" element={page(<PrioritySchedulingPage />)} />
            <Route path="requests" element={page(<ChargingRequestsManager />)} />
            <Route path="schedule" element={page(<TodaySchedulePage />)} />
            <Route path="sessions" element={page(<ActiveSessionsPage />)} />
            <Route path="members" element={page(<MembersPage />)} />
            <Route path="members/:memberId" element={page(<MemberProfilePage />)} />
            <Route path="validation" element={page(<ValidationAlertsPage />)} />
            <Route path="analytics" element={page(<Analytics />)} />
            <Route path="tariffs" element={page(<TariffManagement />)} />
            <Route path="notifications" element={page(<ManagerNotifications />)} />
            <Route path="audit-logs" element={page(<ManagerAuditPage />)} />
            <Route path="settings" element={page(<ManagerSettingsPage />)} />
          </Route>

          {/* EV member portal — EV users only */}
          <Route path="/member" element={<RequireRole role="ev_user"><MemberLayout /></RequireRole>}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={page(<MemberDashboard />)} />
            <Route path="vehicle" element={page(<MemberVehicle />)} />
            <Route path="book" element={page(<BookSlot />)} />
            <Route path="bookings" element={page(<MyBookings />)} />
            <Route path="history" element={page(<ChargingHistory />)} />
            <Route path="profile" element={page(<MemberProfile />)} />
            <Route path="settings" element={page(<MemberSettings />)} />
          </Route>

          {/* Older links keep working */}
          <Route path="/app/*" element={<Navigate to="/manager/overview" replace />} />
          <Route path="/resident/request" element={<Navigate to="/member/book" replace />} />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  );
}
