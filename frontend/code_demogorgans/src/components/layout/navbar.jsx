import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, LogOut, Menu, Search, SearchX, X } from 'lucide-react';

import Button from '../common/Button.jsx';
import SearchBar from '../common/SearchBar.jsx';
import EmptyState from '../common/EmptyState.jsx';
import { MANAGER_NAV, navPath, searchNav } from '../../config/navigation.jsx';

/* --------------------------------------------------------------------------
   Global search: finds pages of the signed-in role's navigation and
   navigates to them. Supports ArrowUp/ArrowDown, Enter and Escape.
   (Fixed: previously called helpers that were never imported.)
   -------------------------------------------------------------------------- */
function GlobalSearch({ nav, autoFocus = false, onDone }) {
  const navigate = useNavigate();
  const listId = useId();
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const results = useMemo(() => searchNav(nav, query), [nav, query]);
  const hasQuery = query.trim().length > 0;
  const showPanel = open && hasQuery;
  const hasResults = results.length > 0;

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const go = (item) => {
    navigate(navPath(nav, item));
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
    onDone?.();
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' && hasResults) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp' && hasResults) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === 'Enter' && showPanel && results[active]) {
      e.preventDefault();
      go(results[active]);
    } else if (e.key === 'Escape') {
      if (query) {
        e.preventDefault();
        setQuery('');
      } else {
        inputRef.current?.blur();
        onDone?.();
      }
      setOpen(false);
    }
  };

  return (
    <div
      ref={wrapRef}
      className="relative w-full"
      onBlur={(e) => {
        if (!wrapRef.current?.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <SearchBar
        ref={inputRef}
        value={query}
        onChange={(v) => {
          setQuery(v);
          setActive(0);
          setOpen(true);
        }}
        onClear={() => inputRef.current?.focus()}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search pages…"
        label="Search ChargeSync pages"
        size="sm"
        autoComplete="off"
        role="combobox"
        aria-expanded={showPanel && hasResults}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showPanel && hasResults ? `${listId}-${active}` : undefined}
      />

      {showPanel && (
        <div className="card absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden shadow-overlay">
          {hasResults ? (
            <>
              <p className="sr-only" aria-live="polite">
                {results.length} {results.length === 1 ? 'result' : 'results'} available
              </p>
              <ul id={listId} role="listbox" aria-label="Search results" className="m-0 list-none p-1">
                {results.map((m, i) => {
                  const Icon = m.icon;
                  return (
                    <li
                      key={m.path}
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={i === active}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(m)}
                      className={`flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm ${
                        i === active ? 'bg-brand-blue-tint text-brand-blue-ink' : 'text-ink'
                      }`}
                    >
                      <Icon size={16} className="shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{m.label}</span>
                        <span className="block truncate text-xs text-ink-muted">{m.group}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div role="status">
              <EmptyState
                compact
                icon={SearchX}
                title="No matching pages"
                description="Try a page name such as “bookings” or “schedule”."
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------
   Profile menu: Settings, Audit logs and Sign out (confirmed by the layout).
   Keyboard: Enter/Space/ArrowDown opens, Arrow keys/Home/End move, Escape closes.
   -------------------------------------------------------------------------- */
function ProfileMenu({ user, onSignOut, menuLinks = [] }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();

  const initials = user.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

  const close = (returnFocus = true) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    menuRef.current?.querySelector('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
    };
  }, [open]);

  const onMenuKeyDown = (e) => {
    const items = Array.from(menuRef.current.querySelectorAll('[role="menuitem"]'));
    const index = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(index + 1) % items.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(index - 1 + items.length) % items.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1].focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Account menu for ${user.name}`}
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-1 transition-colors hover:bg-brand-blue-tint sm:pr-2"
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-blue-tint text-xs font-bold text-brand-blue-ink">
          {initials}
        </span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block text-sm font-semibold">{user.name}</span>
          <span className="block text-xs text-ink-muted">{user.subtitle}</span>
        </span>
        <ChevronDown
          size={14}
          className={`hidden text-ink-muted transition-transform sm:block ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Account"
          onKeyDown={onMenuKeyDown}
          className="card absolute right-0 top-full z-30 mt-2 w-64 animate-fade-in p-1 shadow-overlay"
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-ink-muted">
              {user.roleLabel} · {user.subtitle}
            </p>
            {user.tag && <p className="mt-2">{user.tag}</p>}
          </div>
          <hr className="my-1 border-line" />
          {menuLinks.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} role="menuitem" className="menu-item" onClick={() => close(false)}>
              <Icon size={16} aria-hidden="true" /> {label}
            </Link>
          ))}
          <hr className="my-1 border-line" />
          <button
            type="button"
            role="menuitem"
            className="menu-item w-full text-critical-ink"
            onClick={() => {
              close(true);
              onSignOut();
            }}
          >
            <LogOut size={16} aria-hidden="true" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------
   Navbar
   -------------------------------------------------------------------------- */
export default function Navbar({ nav = MANAGER_NAV, title, user, unreadAlerts = 0, notificationsTo, menuLinks, status, menuOpen = false, onMenuClick, onSignOut }) {
  const [mobileSearch, setMobileSearch] = useState(false);

  return (
    <header className="sticky top-0 z-20 flex h-topbar items-center gap-2 border-b border-line bg-surface/90 px-3 backdrop-blur sm:gap-3 sm:px-6">
      {/* Title area (hidden while the mobile search row is open) */}
      <div className={`min-w-0 flex-1 items-center gap-2 ${mobileSearch ? 'hidden sm:flex' : 'flex'}`}>
        <Button
          variant="ghost"
          iconOnly
          leftIcon={Menu}
          className="md:hidden"
          aria-label="Open navigation menu"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          onClick={onMenuClick}
        />
        <p className="truncate text-base font-semibold">{title}</p>
        {status && <span className="hidden lg:inline-flex">{status}</span>}
      </div>

      {/* Search: inline from sm, full-width row on phones */}
      <div className={`${mobileSearch ? 'flex flex-1' : 'hidden'} items-center gap-2 sm:flex sm:w-72 sm:flex-none lg:w-96`}>
        <GlobalSearch nav={nav} autoFocus={mobileSearch} onDone={() => setMobileSearch(false)} />
        <Button
          variant="ghost"
          iconOnly
          leftIcon={X}
          className="sm:hidden"
          aria-label="Close search"
          onClick={() => setMobileSearch(false)}
        />
      </div>

      {/* Actions */}
      <div className={`items-center gap-1 sm:gap-2 ${mobileSearch ? 'hidden sm:flex' : 'flex'}`}>
        <Button
          variant="ghost"
          iconOnly
          leftIcon={Search}
          className="sm:hidden"
          aria-label="Search pages"
          onClick={() => setMobileSearch(true)}
        />
        <Button
          to={notificationsTo}
          variant="ghost"
          iconOnly
          leftIcon={Bell}
          className="relative"
          aria-label={unreadAlerts > 0 ? `Notifications, ${unreadAlerts} unread` : 'Notifications'}
        >
          {unreadAlerts > 0 && (
            <span
              className="absolute -right-0.5 -top-0.5 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-critical-ink px-1 text-[0.6875rem] font-bold leading-none text-white ring-2 ring-surface"
              aria-hidden="true"
            >
              {unreadAlerts > 9 ? '9+' : unreadAlerts}
            </span>
          )}
        </Button>
        <ProfileMenu user={user} onSignOut={onSignOut} menuLinks={menuLinks} />
      </div>
    </header>
  );
}