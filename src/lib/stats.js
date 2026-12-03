import { paceSeconds, METERS_PER_KM, METERS_PER_MILE } from './units.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Race distances in metres. The tolerance window is asymmetric: GPS and
 * cool-down jogs usually make a run a bit *longer* than the target, rarely shorter.
 */
export const DISTANCE_PRESETS = [
  // effortKey matches the name of Strava's best effort for that distance.
  { id: '1mi', label: '1 Mile', meters: METERS_PER_MILE, effortKey: '1 mile' },
  { id: '5k', label: '5K', meters: 5 * METERS_PER_KM, effortKey: '5k' },
  { id: '10k', label: '10K', meters: 10 * METERS_PER_KM, effortKey: '10k' },
  { id: 'half', label: 'Half Marathon', meters: 21.0975 * METERS_PER_KM, effortKey: 'half-marathon' },
  { id: 'marathon', label: 'Marathon', meters: 42.195 * METERS_PER_KM, effortKey: 'marathon' },
];

export function distanceWindow(targetMeters) {
  return { min: targetMeters * 0.95, max: targetMeters * 1.1 };
}

export const DATE_RANGES = [
  { id: 'all', label: 'All time', days: null },
  { id: '365', label: '12 months', days: 365 },
  { id: '180', label: '6 months', days: 180 },
  { id: '90', label: '90 days', days: 90 },
];

export function filterByDateRange(activities, days, now = new Date()) {
  if (!days) return activities;
  const cutoff = now.getTime() - days * DAY_MS;
  return activities.filter((a) => new Date(a.startDate).getTime() >= cutoff);
}

export function filterByDistance(activities, targetMeters) {
  const { min, max } = distanceWindow(targetMeters);
  return activities.filter((a) => a.distance >= min && a.distance <= max);
}

export function sortChronologically(activities) {
  return [...activities].sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
}

/**
 * Ordinary least-squares fit of y against x.
 * Returns { slope, intercept } or null if there isn't enough spread to fit.
 */
export function linearRegression(points) {
  const n = points.length;
  if (n < 2) return null;
  const meanX = points.reduce((s, p) => s + p.x, 0) / n;
  const meanY = points.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.x - meanX) * (p.y - meanY);
    den += (p.x - meanX) ** 2;
  }
  if (den === 0) return null;
  const slope = num / den;
  return { slope, intercept: meanY - slope * meanX };
}

/**
 * Pace trend over time, in seconds per unit per 30 days. Negative = getting faster.
 * Needs at least 4 runs spread over 2+ weeks to say anything meaningful.
 */
export function paceTrend(activities, unit = 'km') {
  const runs = activities.filter((a) => a.distance > 0);
  if (runs.length < 4) return null;
  const points = runs.map((a) => ({ x: new Date(a.startDate).getTime() / DAY_MS, y: paceSeconds(a, unit) }));
  const span = Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x));
  if (span < 14) return null;
  const fit = linearRegression(points);
  if (!fit) return null;
  return { perMonth: fit.slope * 30, fit };
}

/** Marks each run that was the fastest pace so far (a running personal best). */
export function markPersonalBests(chronological, unit = 'km') {
  let best = Infinity;
  return chronological.map((a) => {
    const pace = paceSeconds(a, unit);
    const isPB = pace < best;
    if (isPB) best = pace;
    return { ...a, isPB };
  });
}

export function summarize(activities, unit = 'km', targetMeters = null) {
  if (!activities.length) return null;
  const paces = activities.map((a) => paceSeconds(a, unit));
  const totalDistance = activities.reduce((s, a) => s + a.distance, 0);
  const totalTime = activities.reduce((s, a) => s + a.movingTime, 0);
  const withHR = activities.filter((a) => a.averageHeartrate);

  const fastestIndex = paces.indexOf(Math.min(...paces));
  const fastest = activities[fastestIndex];

  return {
    count: activities.length,
    totalDistance,
    totalTime,
    // Distance-weighted average pace: total time / total distance.
    averagePace: totalTime / (totalDistance / (unit === 'mi' ? METERS_PER_MILE : METERS_PER_KM)),
    fastest,
    fastestPace: paces[fastestIndex],
    // The fastest run's pace projected onto the exact target distance, so a
    // 5.3 km "5K" and a 4.9 km "5K" are compared fairly.
    fastestEquivalentTime: targetMeters ? (fastest.movingTime / fastest.distance) * targetMeters : null,
    averageHeartrate: withHR.length
      ? withHR.reduce((s, a) => s + a.averageHeartrate, 0) / withHR.length
      : null,
    trend: paceTrend(activities, unit),
  };
}

/** Start of the ISO week (Monday 00:00 local time). */
export function startOfWeek(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  return d;
}

/** Distance per week for the last `weeks` weeks, oldest first. Empty weeks are zero. */
export function weeklyVolume(activities, weeks = 16, now = new Date()) {
  const thisWeek = startOfWeek(now);
  const buckets = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - i * 7);
    buckets.push({ weekStart: start, distance: 0, count: 0 });
  }
  const first = buckets[0].weekStart.getTime();
  for (const a of activities) {
    const t = new Date(a.startDate).getTime();
    if (t < first) continue;
    const ws = startOfWeek(a.startDate).getTime();
    const bucket = buckets.find((b) => b.weekStart.getTime() === ws);
    if (bucket) {
      bucket.distance += a.distance;
      bucket.count += 1;
    }
  }
  return buckets;
}

/**
 * Strava best efforts for one distance across all runs, fastest first.
 * These include the fastest 5 km *inside* longer runs, which is how Strava
 * defines a PB, so they can beat any whole run of that distance.
 */
export function bestEffortsFor(activities, key) {
  if (!key) return [];
  return activities
    .filter((a) => a.bestEfforts?.[key] != null)
    .map((a) => ({ activity: a, time: a.bestEfforts[key] }))
    .sort((a, b) => a.time - b.time);
}

/** How many runs haven't been checked for best efforts yet. */
export function effortsPendingCount(activities) {
  return activities.filter((a) => a.effortsChecked === false).length;
}
