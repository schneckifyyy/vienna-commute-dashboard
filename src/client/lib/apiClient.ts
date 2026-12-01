import {
  AuthStatusResponse,
  DisruptionAlert,
  RouteDeparturesPayload,
  SavedRoute,
  StopSuggestion,
  ViennaWeatherData,
} from '../types';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Anfrage fehlgeschlagen (HTTP ${res.status})`);
  }
  return data as T;
}

export const api = {
  getMe: () => requestJson<AuthStatusResponse>('/api/auth/me'),

  loginAdmin: (username: string, password: string, website = '') =>
    requestJson<AuthStatusResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, website }),
    }),

  startGuestSession: (website = '') =>
    requestJson<AuthStatusResponse>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ website }),
    }),

  logout: () =>
    requestJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  getRoutes: () =>
    requestJson<{ routes: SavedRoute[]; maxRoutes: number | null }>('/api/routes'),

  createRoute: (label: string, origin: string, destination: string, website = '') =>
    requestJson<{ route: SavedRoute }>('/api/routes', {
      method: 'POST',
      body: JSON.stringify({ label, origin, destination, website }),
    }),

  deleteRoute: (id: number) =>
    requestJson<{ ok: boolean; deletedId: number }>(`/api/routes/${id}`, {
      method: 'DELETE',
    }),

  getAllDepartures: () =>
    requestJson<{ results: RouteDeparturesPayload[] }>('/api/routes/departures'),

  getWeather: () => requestJson<ViennaWeatherData>('/api/weather'),

  getDisruptions: () =>
    requestJson<{ alerts: DisruptionAlert[]; cached: boolean; fetchedAt: string }>(
      '/api/transit/disruptions'
    ),

  searchStops: (query: string) =>
    requestJson<{ stops: StopSuggestion[] }>(
      `/api/transit/stops?q=${encodeURIComponent(query)}`
    ),
};
