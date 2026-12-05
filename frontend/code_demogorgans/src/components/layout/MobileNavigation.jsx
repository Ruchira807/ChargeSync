import { useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';

import Brand from '../common/Brand.jsx';
import Button from '../common/Button.jsx';
import { SidebarNav } from './sidebar.jsx';
import useFocusTrap from '../../hooks/useFocusTrap.jsx';
import { MANAGER_NAV, navPath } from '../../config/navigation.jsx';

/** Bottom tab bar + slide-in drawer for phones (< md). Driven by the role nav config. */
export default function MobileNavigation({ nav = MANAGER_NAV, open, onOpen, onClose, badges = {}, footer }) {
  const drawerRef = useRef(null);
  useFocusTrap(drawerRef, open, { onEscape: onClose });
  const tabs = nav.items.filter((i) => i.mobile).slice(0, 4);

  return (
    <>
      <nav
        aria-label="Quick navigation"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 backdrop-blur md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <ul className="m-0 grid list-none grid-cols-5 p-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const count = tab.badgeKey ? badges[tab.badgeKey] ?? 0 : 0;
            return (
              <li key={tab.path}>
                <NavLink to={navPath(nav, tab)} className="tab-link relative">
                  <Icon size={20} aria-hidden="true" />
                  <span>{tab.mobile}</span>
                  {count > 0 && (
                    <span className="absolute right-[22%] top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-critical-ink px-1 text-[0.625rem] font-bold leading-none text-white" aria-label={`${count} new`}>
                      {count > 9 ? '9+' : count}
                    </span>
                  )}
                </NavLink>
              </li>
            );
          })}
          <li>
            <button type="button" className="tab-link w-full" onClick={onOpen} aria-haspopup="dialog" aria-expanded={open} aria-controls="mobile-navigation">
              <Menu size={20} aria-hidden="true" />
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>

      {open && (
        <div className="md:hidden">
          <div className="fixed inset-0 z-30 animate-fade-in bg-ink/40" aria-hidden="true" onMouseDown={onClose} />
          <div
            ref={drawerRef}
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            tabIndex={-1}
            className="fixed inset-y-0 left-0 z-40 flex w-80 max-w-[85vw] animate-slide-in-left flex-col bg-surface shadow-overlay"
          >
            <div className="flex h-topbar shrink-0 items-center justify-between border-b border-line px-4">
              <Brand to={nav.home} label={`ChargeSync ${nav.title}`} />
              <Button variant="ghost" iconOnly leftIcon={X} aria-label="Close navigation menu" onClick={onClose} />
            </div>
            <p className="mx-4 mt-3 rounded-md bg-brand-forest px-3 py-1.5 text-[0.6875rem] font-bold uppercase tracking-wider text-white">{nav.title}</p>
            <nav aria-label={nav.areaLabel} className="flex-1 overflow-y-auto px-3 py-4">
              <SidebarNav nav={nav} badges={badges} onNavigate={onClose} idPrefix="drawer" />
            </nav>
            <div className="shrink-0 border-t border-line px-4 py-3 text-xs text-ink-muted" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
              {footer || 'Demo build · simulated data'}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
