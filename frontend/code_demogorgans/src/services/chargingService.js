import { api, ENDPOINTS, USE_MOCK } from './api';
import {
  mockGetChargingRequests,
  mockReviewRequest,
  mockGetChargingSessions,
  mockGetEvs,
  mockCreateEv,
  mockUpdateEv,
  mockDeleteEv,
  mockGetMyEv,
  mockGetMyRequests,
  mockGetMySession,
  mockSubmitMyRequest,
} from './mockDataService';

const id = encodeURIComponent;

/* ---------- Manager ---------- */

export function getChargingRequests(params = {}, { signal } = {}) {
  if (USE_MOCK) return mockGetChargingRequests(params);
  return api.get(ENDPOINTS.requests, { params, signal });
}

/* decision: "approved" | "rejected". The backend decides whether the transition is allowed. */
export function reviewChargingRequest(requestId, { decision, reason }) {
  if (USE_MOCK) return mockReviewRequest(requestId, { decision, reason });
  return api.post(`${ENDPOINTS.requests}/${id(requestId)}/review`, { decision, reason });
}

export function getChargingSessions(params = {}, { signal } = {}) {
  if (USE_MOCK) return mockGetChargingSessions(params);
  return api.get(ENDPOINTS.sessions, { params, signal });
}

export function getEvs({ signal } = {}) {
  if (USE_MOCK) return mockGetEvs();
  return api.get(ENDPOINTS.evs, { signal });
}

export function createEv(data) {
  if (USE_MOCK) return mockCreateEv(data);
  return api.post(ENDPOINTS.evs, data);
}

export function updateEv(evId, data) {
  if (USE_MOCK) return mockUpdateEv(evId, data);
  return api.put(`${ENDPOINTS.evs}/${id(evId)}`, data);
}

export function deleteEv(evId) {
  if (USE_MOCK) return mockDeleteEv(evId);
  return api.delete(`${ENDPOINTS.evs}/${id(evId)}`);
}

/* ---------- Resident (own data only) ----------
   These endpoints take no resident ID. The backend must derive the resident from the
   authenticated session so one resident can never request another resident's data. */

export function getMyEv({ signal } = {}) {
  if (USE_MOCK) return mockGetMyEv();
  return api.get(ENDPOINTS.myEv, { signal });
}

export function getMyRequests({ signal } = {}) {
  if (USE_MOCK) return mockGetMyRequests();
  return api.get(ENDPOINTS.myRequests, { signal });
}

export function getMySession({ signal } = {}) {
  if (USE_MOCK) return mockGetMySession();
  return api.get(ENDPOINTS.mySession, { signal });
}

/* payload: { currentSoc, targetSoc, departureAt (ISO string) } */
export function submitMyRequest(payload) {
  if (USE_MOCK) return mockSubmitMyRequest(payload);
  return api.post(ENDPOINTS.myRequests, payload);
}