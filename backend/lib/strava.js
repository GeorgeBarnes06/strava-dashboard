// Thin wrapper around the Strava API v3. All calls that need the client secret
// happen here, on the server, so the secret never reaches the browser.

const STRAVA_OAUTH = 'https://www.strava.com/oauth';
const STRAVA_API = 'https://www.strava.com/api/v3';

export const PAGE_SIZE = 200; // Strava's maximum per_page
export const MAX_PAGES_PER_SYNC = 25; // 5,000 activities; keeps us well under the 100 req / 15 min limit

// Refresh a little before the token actually expires to avoid races.
const EXPIRY_MARGIN_SECONDS = 120;

export class StravaError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function authorizeUrl({ clientId, redirectUri, state }) {
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    approval_prompt: 'auto',
    scope: 'read,activity:read_all',
    state,
  });
  return `${STRAVA_OAUTH}/authorize?${params}`;
}

async function tokenRequest(body) {
  const res = await fetch(`${STRAVA_OAUTH}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new StravaError(`Strava token request failed (${res.status})`, res.status);
  }
  return res.json();
}

export function exchangeCode({ clientId, clientSecret, code }) {
  return tokenRequest({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    grant_type: 'authorization_code',
  });
}

export function refreshAccessToken({ clientId, clientSecret, refreshToken }) {
  return tokenRequest({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });
}

export function tokenNeedsRefresh(expiresAt, nowSeconds = Date.now() / 1000) {
  return !expiresAt || expiresAt - EXPIRY_MARGIN_SECONDS <= nowSeconds;
}

export async function fetchActivityPage({ accessToken, page, after }) {
  const params = new URLSearchParams({ page: String(page), per_page: String(PAGE_SIZE) });
  if (after) params.set('after', String(after));
  const res = await fetch(`${STRAVA_API}/athlete/activities?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 429) {
    throw new StravaError('Strava rate limit reached. Try again in about 15 minutes.', 429);
  }
  if (!res.ok) {
    throw new StravaError(`Strava activities request failed (${res.status})`, res.status);
  }
  return res.json();
}

export function isRun(activity) {
  return activity.type === 'Run';
}

// Convert a Strava SummaryActivity into the document we store.
export function mapActivity(activity, athleteId) {
  return {
    athleteId,
    stravaId: activity.id,
    name: activity.name,
    sportType: activity.sport_type || activity.type,
    distance: activity.distance, // metres
    movingTime: activity.moving_time, // seconds
    elapsedTime: activity.elapsed_time ?? null,
    elevationGain: activity.total_elevation_gain ?? null, // metres
    averageHeartrate: activity.average_heartrate ?? null,
    maxHeartrate: activity.max_heartrate ?? null,
    averageCadence: activity.average_cadence ?? null,
    isRace: activity.workout_type === 1,
    startDate: new Date(activity.start_date),
    summaryPolyline: activity.map?.summary_polyline || null,
  };
}

export function mapAthlete(athlete) {
  return {
    athleteId: athlete.id,
    firstName: athlete.firstname,
    lastName: athlete.lastname,
    profileImage: athlete.profile_medium || athlete.profile || null,
    measurementPreference: athlete.measurement_preference === 'feet' ? 'mi' : 'km',
  };
}
