import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { USE_MOCK, api } from '../services/api.js';
import { chargeSync } from '../services/chargeSyncService.js';

/**
 * AuthContext — one authentication entry point for both roles.
 *
 * Roles: 'manager' and 'ev_user'. After sign-in the user is sent to the
 * dashboard for their role, and <RequireRole> keeps each role out of the
 * other's routes (including when the URL is typed by hand).
 *
 * SECURITY NOTE
 * -------------
 * Frontend checks only decide what the UI shows. They are NOT security.
 *  • Backend mode (VITE_API_BASE_URL set): the backend owns the session
 *    (ideally an httpOnly, Secure cookie) and must authorize every request.
 *  • Demo mode: accounts live in the shared local store with SALTED, HASHED
 *    passwords (never plain text). The browser only remembers the account ID;
 *    the role is always re-read from the account record, never trusted from
 *    storage. Anyone with devtools can still edit local data — that is why a
 *    real backend must enforce authentication and authorization.
 *
 * Backend contract (adjust in services/chargeSyncService.js):
 *   POST /auth/manager-login { email, password }            -> { user }
 *   POST /auth/member-login  { memberId, email, password }  -> { user }
 *   POST /auth/register      { name, email, password }      -> { user (with memberId) }
 *   GET  /auth/me                                            -> { user }
 *   POST /auth/logout                                        -> 204
 */

export const IS_DEMO_MODE = USE_MOCK;
const SESSION_KEY = 'chargesync.session';

const AuthContext = createContext(null);

function readSession() {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY) || window.localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSession(payload, remember) {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
    window.localStorage.removeItem(SESSION_KEY);
    if (payload) (remember ? window.localStorage : window.sessionStorage).setItem(SESSION_KEY, JSON.stringify(payload));
  } catch {
    /* storage unavailable: session lasts until reload */
  }
}

export const ROLE_HOME = { manager: '/manager/overview', ev_user: '/member/dashboard' };
export const ROLE_LABEL = { manager: 'Manager', ev_user: 'EV Member' };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const session = readSession();
        if (IS_DEMO_MODE) {
          const account = session?.accountId ? chargeSync.getAccount(session.accountId) : null;
          if (alive) setUser(account);
          if (!account) writeSession(null);
        } else if (session?.user) {
          if (session.user.role === 'ev_user' && session.user.memberId) {
            const refreshed = await chargeSync.loginMember({ memberId: session.user.memberId, email: session.user.email });
            if (alive) setUser(refreshed);
          } else {
            if (alive) setUser(session.user);
          }
        }
      } catch {
        if (alive) setUser(null);
      } finally {
        if (alive) setIsInitializing(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const finish = useCallback((account, remember) => {
    setUser(account);
    if (IS_DEMO_MODE) writeSession({ accountId: account.id }, remember);
    else writeSession({ user: account }, remember);
    return account;
  }, []);

  const loginManager = useCallback(async ({ email, password, remember }) => finish(await chargeSync.loginManager({ email, password }), remember), [finish]);
  const loginMember = useCallback(async ({ memberId, email, password, remember }) => finish(await chargeSync.loginMember({ memberId, email, password }), remember), [finish]);
  const register = useCallback(async (data) => finish(await chargeSync.registerMember(data), false), [finish]);

  const refreshUser = useCallback(() => {
    if (IS_DEMO_MODE && user) setUser(chargeSync.getAccount(user.id));
  }, [user]);

  const logout = useCallback(async () => {
    try {
      // Clear local workspace session
    } finally {
      writeSession(null);
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      role: user?.role ?? null,
      isAuthenticated: Boolean(user),
      isInitializing,
      isDemoMode: IS_DEMO_MODE,
      loginManager,
      loginMember,
      register,
      logout,
      refreshUser,
    }),
    [user, isInitializing, loginManager, loginMember, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.');
  return context;
}

function FullScreenStatus({ text }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas text-ink" role="status" aria-live="polite">
      <span className="flex items-center gap-3 text-sm font-medium">
        <span className="charge-loader !w-24" aria-hidden="true" />
        {text}
      </span>
    </div>
  );
}

/**
 * Route guard by role. Unauthenticated users go to the welcome screen;
 * a signed-in user of the other role is sent to their own dashboard.
 * The backend must still authorize every request.
 */
export function RequireRole({ role, children }) {
  const { user, isInitializing } = useAuth();
  const location = useLocation();
  if (isInitializing) return <FullScreenStatus text="Loading your workspace…" />;
  if (!user) {
    const loginPath = role === 'manager' ? '/login/manager' : '/login/member';
    return <Navigate to={loginPath} replace state={{ from: location.pathname }} />;
  }
  if (user.role !== role) {
    return <Navigate to={ROLE_HOME[user.role] || '/'} replace state={{ denied: location.pathname }} />;
  }
  return children;
}

/** Back-compat: any signed-in user. */
export function RequireAuth({ children }) {
  const { isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();
  if (isInitializing) return <FullScreenStatus text="Loading your workspace…" />;
  if (!isAuthenticated) return <Navigate to="/" replace state={{ from: location.pathname }} />;
  return children;
}

export default AuthContext;
