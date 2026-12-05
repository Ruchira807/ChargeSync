import { useEffect, useMemo, useRef, useState } from 'react';
import { USE_MOCK } from '../services/api.js';
import {
  buildManagerView,
  buildMemberView,
  fetchRawState,
  subscribeToStore,
  tickStore,
} from '../services/chargeSyncService.js';

/* Live data hooks.
   Demo mode: subscribes to the shared store (instant updates in this tab and,
   through BroadcastChannel/storage events, in other tabs) and runs the
   lifecycle tick every 5 s. Backend mode: polls the API every 5 s.
   (A WebSocket/SSE feed can replace the polling without changing callers.) */

const POLL_MS = 5000;

function useRawState(role, memberId) {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [syncedAt, setSyncedAt] = useState(null);
  const [clock, setClock] = useState(() => Date.now());
  const refreshRef = useRef(() => {});

  useEffect(() => {
    let alive = true;
    if (!USE_MOCK && role === 'member' && !memberId) {
      return undefined;
    }
    const pull = () =>
      fetchRawState(role, { memberId })
        .then((s) => {
          if (!alive) return;
          setState(USE_MOCK ? { ...s } : s);
          setError(null);
          setSyncedAt(Date.now());
        })
        .catch((e) => alive && setError(e));

    refreshRef.current = () => pull();
    pull();
    const unsubscribe = subscribeToStore(() => pull());
    const timer = setInterval(() => {
      if (USE_MOCK) tickStore();
      setClock(Date.now());
      pull();
    }, POLL_MS);
    return () => {
      alive = false;
      unsubscribe();
      clearInterval(timer);
    };
  }, [role, memberId]);

  return { state, error, syncedAt, clock, refresh: () => refreshRef.current() };
}

export function useManagerData() {
  const { state, error, syncedAt, clock, refresh } = useRawState('manager');
  const view = useMemo(() => (state ? buildManagerView(state, Date.now()) : null), [state, clock]);
  return { view, error, loading: !view && !error, syncedAt, refresh };
}

export function useMemberData(memberId) {
  const { state, error, syncedAt, clock, refresh } = useRawState('member', memberId);
  const view = useMemo(() => (state && memberId ? buildMemberView(state, memberId, Date.now()) : null), [state, clock, memberId]);
  return { view, error, loading: !view && !error, syncedAt, refresh };
}

/** Run an async action with pending/error/success state. */
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const mounted = useRef(true);
  useEffect(() => () => {
    mounted.current = false;
  }, []);
  const run = async (fn) => {
    setPending(true);
    setError(null);
    try {
      const result = await fn();
      return { ok: true, result };
    } catch (e) {
      if (mounted.current) setError(e);
      return { ok: false, error: e };
    } finally {
      if (mounted.current) setPending(false);
    }
  };
  return { run, pending, error, setError };
}

/** "x s ago" that refreshes itself. */
export function useAgo(ts) {
  const [, force] = useState(0);
  useEffect(() => {
    const t = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (!ts) return '—';
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)} min ago`;
}
