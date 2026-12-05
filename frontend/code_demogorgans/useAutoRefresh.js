import { useEffect, useRef, useState } from 'react';

/** Calls `callback` every `intervalMs` while `enabled` and the tab is visible. */
export function useAutoRefresh(callback, enabled, intervalMs = 30000) {
  const ref = useRef(callback);
  ref.current = callback;
  useEffect(() => {
    if (!enabled) return undefined;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') ref.current();
    }, intervalMs);
    return () => clearInterval(id);
  }, [enabled, intervalMs]);
}

/** Current time that re-renders every `intervalMs` (for "x s ago" labels and freshness checks). */
export function useNow(intervalMs = 5000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}