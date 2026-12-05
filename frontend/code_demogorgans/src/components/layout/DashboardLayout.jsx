import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { LogOut } from 'lucide-react';

import Sidebar from './sidebar.jsx';
import Navbar from './navbar.jsx';
import MobileNavigation from './MobileNavigation.jsx';
import Modal from '../common/Modal.jsx';
import Button from '../common/Button.jsx';
import useMediaQuery from '../../hooks/useMediaQuery.js';
import { MANAGER_NAV, findNavItem } from '../../config/navigation.jsx';

const COLLAPSE_KEY = 'chargesync.sidebar.collapsed';

const readCollapsedPreference = () => {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * Role-agnostic application shell used by both the manager console and the
 * EV member portal. The role decides `nav`, badges and menu links.
 *  < md   : navbar + bottom tab bar + slide-in drawer
 *  md-lg  : navbar + icon-rail sidebar
 *  lg+    : navbar + full sidebar the user can collapse (preference is remembered)
 */
export default function DashboardLayout({
  nav = MANAGER_NAV,
  user,
  badges = {},
  unreadAlerts = 0,
  notificationsTo,
  menuLinks = [],
  status,
  footer,
  outletContext,
  onSignOut,
  overlay,
}) {
  const { pathname } = useLocation();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const isTabletUp = useMediaQuery('(min-width: 768px)');

  const [collapsePreference, setCollapsePreference] = useState(readCollapsedPreference);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);

  const current = findNavItem(nav, pathname);
  const collapsed = !isDesktop || collapsePreference;

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname, isTabletUp]);

  useEffect(() => {
    document.title = `${current ? current.label : nav.title} | ChargeSync`;
  }, [current, nav.title]);

  const toggleSidebar = () => {
    setCollapsePreference((previous) => {
      const next = !previous;
      try {
        window.localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        /* preference lasts for this session only */
      }
      return next;
    });
  };

  return (
    <div className="min-h-screen">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      <Sidebar nav={nav} collapsed={collapsed} canToggle={isDesktop} onToggle={toggleSidebar} badges={badges} footer={footer} />

      <div className={`transition-[padding] duration-200 ${isDesktop && !collapsePreference ? 'md:pl-sidebar' : 'md:pl-16'}`}>
        <Navbar
          nav={nav}
          title={current ? current.label : nav.title}
          user={user}
          unreadAlerts={unreadAlerts}
          notificationsTo={notificationsTo}
          menuLinks={menuLinks}
          status={status}
          menuOpen={drawerOpen}
          onMenuClick={() => setDrawerOpen(true)}
          onSignOut={() => setSignOutOpen(true)}
        />

        <main id="main" tabIndex={-1} className="container-app page-section animate-fade-in pb-24 md:pb-8">
          <Outlet context={outletContext} />
        </main>
      </div>

      <MobileNavigation nav={nav} open={drawerOpen} onOpen={() => setDrawerOpen(true)} onClose={() => setDrawerOpen(false)} badges={badges} footer={footer} />

      {overlay}

      <Modal
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        size="sm"
        title="Sign out of ChargeSync?"
        description="You will return to the welcome screen."
        footer={
          <>
            <Button variant="secondary" onClick={() => setSignOutOpen(false)} data-autofocus>
              Stay signed in
            </Button>
            <Button
              variant="danger"
              leftIcon={LogOut}
              onClick={() => {
                setSignOutOpen(false);
                onSignOut?.();
              }}
            >
              Sign out
            </Button>
          </>
        }
      />
    </div>
  );
}
