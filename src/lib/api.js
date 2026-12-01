export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    ...options,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
  return data;
}

export const api = {
  loginUrl: '/api/auth/strava',
  me: () => request('/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),
  disconnect: () => request('/me', { method: 'DELETE' }),
  activities: () => request('/activities'),
  sync: () => request('/activities/sync', { method: 'POST' }),
  route: (id) => request(`/activities/${id}/route`),
};

export const AUTH_ERRORS = {
  access_denied: 'You declined access on Strava. Connect again whenever you are ready.',
  invalid_state: 'The sign-in link expired or was opened in another tab. Please try again.',
  missing_scope: 'The app needs permission to read your activities. Please tick "View data about your activities" on Strava.',
  token_exchange_failed: 'Strava sign-in failed. Please try again.',
};
