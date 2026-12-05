import { NavLink } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';

import Brand from '../common/Brand.jsx';
import Button from '../common/Button.jsx';
import { MANAGER_NAV, navGroups, navPath } from '../../config/navigation.jsx';

/**
 * Grouped navigation list for one role (manager or EV member).
 * Shared by the desktop/tablet Sidebar and the mobile drawer so links are defined once.
 *  - `nav`        role navigation config (MANAGER_NAV / MEMBER_NAV)
 *  - `collapsed`  icon-only rail (labels stay available to screen readers)
 *  - `badges`     optional counts keyed by item.badgeKey, e.g. { requests: 3 }
 *  - `onNavigate` called when a link is activated (used to close the drawer)
 */
export function SidebarNav({ nav = MANAGER_NAV, collapsed = false, badges = {}, onNavigate, idPrefix = 'nav' }) {
  return (
    <div>
      {Object.entries(navGroups(nav)).map(([group, items], groupIndex) => {
        const headingId = `${idPrefix}-group-${groupIndex}`;
        return (
          <div key={group} className="mb-4 last:mb-0">
            {collapsed ? (
              <>
                {groupIndex > 0 && <hr className="mx-2 mb-3 border-line" />}
                <p id={headingId} className="sr-only">
                  {group}
                </p>
              </>
            ) : (
              <p id={headingId} className="mb-1 px-3 text-[0.6875rem] font-bold uppercase tracking-wider text-ink-muted">
                {group}
              </p>
            )}

            <ul className="m-0 list-none space-y-0.5 p-0" aria-labelledby={headingId}>
              {items.map((item) => {
                const Icon = item.icon;
                const count = item.badgeKey ? badges[item.badgeKey] ?? 0 : 0;
                return (
                  <li key={item.path}>
                    <NavLink
                      to={navPath(nav, item)}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      className={`nav-link relative ${collapsed ? 'justify-center !px-0' : ''}`}
                    >
                      <Icon size={18} className="shrink-0" aria-hidden="true" />
                      <span className={collapsed ? 'sr-only' : 'truncate'}>{item.label}</span>
                      {count > 0 &&
                        (collapsed ? (
                          <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-critical ring-2 ring-surface" aria-hidden="true" />
                        ) : (
                          <span className="badge badge-critical ml-auto">{count}</span>
                        ))}
                      {count > 0 && <span className="sr-only">{count} new</span>}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Persistent navigation for md+ screens.
 *  - md (tablet):  icon rail
 *  - lg+ (desktop): full sidebar, collapsible by the user
 * Below md the drawer in MobileNavigation is used instead.
 */
export default function Sidebar({ nav = MANAGER_NAV, collapsed = false, canToggle = false, onToggle, badges, footer }) {
  return (
    <aside
      id="sidebar"
      aria-label="Primary"
      className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface transition-[width] duration-200 md:flex ${
        collapsed ? 'w-16' : 'w-sidebar'
      }`}
    >
      <div className={`flex h-topbar shrink-0 items-center border-b border-line ${collapsed ? 'justify-center' : 'px-4'}`}>
        <Brand to={nav.home} compact={collapsed} label={`ChargeSync ${nav.title}`} />
      </div>

      {!collapsed && (
        <p className="mx-4 mt-3 rounded-md bg-brand-forest px-3 py-1.5 text-[0.6875rem] font-bold uppercase tracking-wider text-white">
          {nav.title}
        </p>
      )}

      <nav aria-label={nav.areaLabel} className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-4">
        <SidebarNav nav={nav} collapsed={collapsed} badges={badges} idPrefix="sidebar" />
      </nav>

      <div className="shrink-0 border-t border-line p-2">
        {!collapsed && footer && <div className="px-2 pb-2 text-xs text-ink-muted">{footer}</div>}
        {canToggle && (
          <Button
            variant="ghost"
            size="sm"
            fullWidth
            leftIcon={collapsed ? PanelLeftOpen : PanelLeftClose}
            iconOnly={collapsed}
            onClick={onToggle}
            aria-expanded={!collapsed}
            aria-controls="sidebar"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : undefined}
            className={collapsed ? '!w-full' : 'justify-start'}
          >
            {!collapsed && 'Collapse'}
          </Button>
        )}
      </div>
    </aside>
  );
}
