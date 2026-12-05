import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getDashboard } from '../services/dashboardService';
import { getErrorMessage, isAbortError } from '../services/api';

/* Loads dashboard data and optionally polls it.
   Freshness is only judged when the backend supplies meta.measuredAt and meta.staleAfterSec.
   Otherwise it is "unknown": the hook never invents a stale threshold. */

export function useDashboard({ pollMs = 0 } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const controllerRef = useRef(null);

  const load = useCallback(async ({ background = false } = {}) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    if (background) setRefreshing(true);
    else setLoading(true);

    try {
      const result = await getDashboard({ signal: controller.signal });
      if (controller.signal.aborted) return;
      setData(result);
      setError(null);
      setNow(Date.now());
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setError(getErrorMessage(err, 'Dashboard data could not be loaded.'));
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  useEffect(() => {
    if (!pollMs) return undefined;
    const id = setInterval(() => load({ background: true }), pollMs);
    return () => clearInterval(id);
  }, [pollMs, load]);

  // Re-evaluate freshness every 30 seconds without refetching.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const freshness = useMemo(() => {
    if (!data && error) return { state: 'unavailable', ageSec: null };
    const measuredAt = data?.meta?.measuredAt;
    const limit = data?.meta?.staleAfterSec;
    if (!measuredAt || !limit) return { state: 'unknown', ageSec: null };
    const ageSec = Math.max(0, Math.round((now - new Date(measuredAt).getTime()) / 1000));
    return { state: ageSec > limit ? 'stale' : 'fresh', ageSec };
  }, [data, error, now]);

  return {
    data,
    source: data?.meta?.source ?? null, // "simulated" for mock data; label it in the UI
    error,
    loading,
    refreshing,
    freshness,
    lastUpdated: data?.meta?.generatedAt ?? null,
    refresh: () => load({ background: true }),
    retry: () => load(),
  };
}