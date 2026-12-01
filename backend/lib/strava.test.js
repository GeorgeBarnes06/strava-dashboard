import { describe, expect, it } from 'vitest';
import { authorizeUrl, isRun, mapActivity, mapAthlete, tokenNeedsRefresh } from './strava.js';
import { hashToken, parseCookies } from './session.js';

describe('strava helpers', () => {
  it('builds an authorize URL with state and read scopes', () => {
    const url = new URL(authorizeUrl({ clientId: '123', redirectUri: 'http://localhost:5173/api/auth/callback', state: 'abc' }));
    expect(url.searchParams.get('client_id')).toBe('123');
    expect(url.searchParams.get('state')).toBe('abc');
    expect(url.searchParams.get('scope')).toBe('read,activity:read_all');
  });

  it('refreshes tokens shortly before they expire', () => {
    const now = 1_000_000;
    expect(tokenNeedsRefresh(now + 3600, now)).toBe(false);
    expect(tokenNeedsRefresh(now + 60, now)).toBe(true);
    expect(tokenNeedsRefresh(undefined, now)).toBe(true);
  });

  it('maps a Strava activity to the stored shape', () => {
    const doc = mapActivity(
      {
        id: 42,
        name: 'Parkrun',
        type: 'Run',
        sport_type: 'Run',
        distance: 5012.3,
        moving_time: 1320,
        elapsed_time: 1335,
        total_elevation_gain: 12,
        average_heartrate: 171.2,
        workout_type: 1,
        start_date: '2026-03-07T09:00:00Z',
        map: { summary_polyline: 'abc' },
      },
      7
    );
    expect(doc).toMatchObject({
      athleteId: 7,
      stravaId: 42,
      movingTime: 1320,
      averageHeartrate: 171.2,
      maxHeartrate: null,
      isRace: true,
      summaryPolyline: 'abc',
    });
    expect(doc.startDate).toBeInstanceOf(Date);
  });

  it('only keeps runs', () => {
    expect(isRun({ type: 'Run' })).toBe(true);
    expect(isRun({ type: 'Ride' })).toBe(false);
  });

  it('maps athlete unit preference', () => {
    expect(mapAthlete({ id: 1, measurement_preference: 'feet' }).measurementPreference).toBe('mi');
    expect(mapAthlete({ id: 1, measurement_preference: 'meters' }).measurementPreference).toBe('km');
  });
});

describe('session helpers', () => {
  it('parses cookies and tolerates junk', () => {
    expect(parseCookies('sid=abc%20def; other=1; broken; bad=%E0%A4%A')).toEqual({ sid: 'abc def', other: '1' });
    expect(parseCookies(undefined)).toEqual({});
  });

  it('hashes tokens deterministically', () => {
    expect(hashToken('x')).toBe(hashToken('x'));
    expect(hashToken('x')).not.toBe('x');
  });
});
