import { api, ENDPOINTS, USE_MOCK } from './api';
import {
  mockGetDashboard,
  mockGetNotifications,
  mockSetNotificationRead,
  mockMarkAllNotificationsRead,
  mockDismissNotification,
} from '../../mockDataService';

/* Read-only operational data. The frontend never sends commands to chargers. */

export function getDashboard({ signal } = {}) {
  if (USE_MOCK) return mockGetDashboard();
  return api.get(ENDPOINTS.dashboard, { signal });
}

export function getNotifications({ signal } = {}) {
  if (USE_MOCK) return mockGetNotifications();
  return api.get(ENDPOINTS.notifications, { signal });
}

export function setNotificationRead(id, read = true) {
  if (USE_MOCK) return mockSetNotificationRead(id, read);
  return api.patch(`${ENDPOINTS.notifications}/${encodeURIComponent(id)}`, { read });
}

export function markAllNotificationsRead() {
  if (USE_MOCK) return mockMarkAllNotificationsRead();
  return api.post(`${ENDPOINTS.notifications}/read-all`, {});
}

export function dismissNotification(id) {
  if (USE_MOCK) return mockDismissNotification(id);
  return api.delete(`${ENDPOINTS.notifications}/${encodeURIComponent(id)}`);
}