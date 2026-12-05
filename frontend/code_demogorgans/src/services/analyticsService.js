import { api, ENDPOINTS, USE_MOCK } from './api';
import { mockGetAnalyticsSummary, mockGetForecast } from '../../mockDataService';

/* Reporting data. Cost, savings and forecast calculations are backend responsibilities. */

export function getAnalyticsSummary({ days = 30 } = {}, { signal } = {}) {
  if (USE_MOCK) return mockGetAnalyticsSummary({ days });
  return api.get(ENDPOINTS.analytics, { params: { days }, signal });
}

/* horizonMin: 15 or 60. The response should mark forecast values separately from measured history. */
export function getForecast({ horizonMin = 15 } = {}, { signal } = {}) {
  if (USE_MOCK) return mockGetForecast({ horizonMin });
  return api.get(ENDPOINTS.forecast, { params: { horizonMin }, signal });
}