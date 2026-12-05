import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getNotifications,
  setNotificationRead,
  markAllNotificationsRead,
  dismissNotification,
} from '../services/dashboardService';
import { getErrorMessage, isAbortError } from '../services/api';

/* Notification list with optimistic updates. If the server rejects a change, the list rolls back
   and `actionError` explains what happened. */

export function useNotifications({ pollMs = 0 } = {}) {
  const [items, setItems] = useState([]);
  const [source, setSource] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const controllerRef = useRef(null);

  const load = useCallback(async ({ background = false } = {}) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    if (!background) setLoading(true);
    try {
      const res = await getNotifications({ signal: controller.signal });
      if (controller.signal.aborted) return;
      setItems(res?.items ?? []);
      setSource(res?.meta?.source ?? null);
      setError(null);
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setError(getErrorMessage(err, 'Notifications could not be loaded.'));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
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

  const optimistic = useCallback(async (apply, send, failMessage) => {
    let snapshot;
    setActionError(null);
    setItems((cur) => { snapshot = cur; return apply(cur); });
    try {
      await send();
    } catch (err) {
      setItems(snapshot);
      setActionError(getErrorMessage(err, failMessage));
    }
  }, []);

  const markRead = useCallback(
    (id, read = true) =>
      optimistic(
        (cur) => cur.map((n) => (n.id === id ? { ...n, read } : n)),
        () => setNotificationRead(id, read),
        'Could not update the notification.',
      ),
    [optimistic],
  );

  const markAllRead = useCallback(
    () =>
      optimistic(
        (cur) => cur.map((n) => ({ ...n, read: true })),
        () => markAllNotificationsRead(),
        'Could not mark notifications as read.',
      ),
    [optimistic],
  );

  const dismiss = useCallback(
    (id) =>
      optimistic(
        (cur) => cur.filter((n) => n.id !== id),
        () => dismissNotification(id),
        'Could not dismiss the notification.',
      ),
    [optimistic],
  );

  const unreadCount = useMemo(() => items.filter((n) => !n.read).length, [items]);

  return {
    items,
    source,
    unreadCount,
    loading,
    error,
    actionError,
    clearActionError: () => setActionError(null),
    refresh: () => load({ background: true }),
    retry: () => load(),
    markRead,
    markAllRead,
    dismiss,
  };
}