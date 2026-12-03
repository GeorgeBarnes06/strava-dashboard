// Demo mode: a realistic, deterministic set of runs so the dashboard can be
// explored without a Strava account (handy for portfolio visitors).
import polyline from '@mapbox/polyline';

const DAY_MS = 86400000;

const EFFORT_DISTANCES = [
  ['1 mile', 1609.344],
  ['5k', 5000],
  ['10k', 10000],
  ['half-marathon', 21097.5],
  ['marathon', 42195],
];

// Small seeded PRNG so every visitor sees the same data.
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = {
  easy: ['Easy run', 'Morning run', 'Recovery jog', 'Lunch run', 'Evening run'],
  tempo: ['Tempo run', 'Threshold session', 'Steady state'],
  long: ['Long run', 'Sunday long run', 'Long slow distance'],
  race5k: ['Parkrun', 'Parkrun', 'Summer 5K'],
  race10k: ['Riverside 10K', 'City 10K'],
  half: ['Spring Half Marathon', 'Autumn Half'],
};

function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}

function generateRuns(now = new Date()) {
  const rand = mulberry32(20260101);
  const runs = [];
  const days = 540;
  let id = 1000;

  for (let d = days; d >= 1; d--) {
    const date = new Date(now.getTime() - d * DAY_MS);
    date.setHours(7 + Math.floor(rand() * 11), Math.floor(rand() * 60), 0, 0);
    const weekday = date.getDay();
    const progress = 1 - d / days; // 0 -> 1 over the period: fitness improves
    const fitness = 1 - 0.09 * progress; // ~9% faster by the end
    const noise = () => 1 + (rand() - 0.5) * 0.06;

    let kind = null;
    if (weekday === 6) kind = rand() < 0.75 ? 'race5k' : 'easy';
    else if (weekday === 0) kind = 'long';
    else if (weekday === 2) kind = 'tempo';
    else if (weekday === 4 || (weekday === 1 && rand() < 0.5)) kind = 'easy';
    if (!kind || rand() < 0.12) continue; // the odd missed day

    let distance;
    let basePace; // s/km
    switch (kind) {
      case 'race5k':
        distance = 5000 + rand() * 180;
        basePace = 268;
        break;
      case 'tempo':
        distance = rand() < 0.5 ? 10000 + rand() * 600 : 7000 + rand() * 1500;
        basePace = 292;
        break;
      case 'long':
        distance = 14000 + progress * 6000 + rand() * 3000;
        basePace = 335;
        break;
      default:
        distance = 5000 + rand() * 4000;
        basePace = 345;
    }

    let name = pick(rand, NAMES[kind] || NAMES.easy);
    let isRace = kind === 'race5k';

    // A few proper races sprinkled through the year.
    if (d % 97 === 0) {
      distance = 10000 + rand() * 120;
      basePace = 279;
      name = pick(rand, NAMES.race10k);
      isRace = true;
    } else if (d === 200 || d === 40) {
      distance = 21100 + rand() * 150;
      basePace = 296;
      name = pick(rand, NAMES.half);
      isRace = true;
    }

    const pace = basePace * fitness * noise();
    const movingTime = Math.round((distance / 1000) * pace);
    const hrBase = isRace ? 172 : kind === 'tempo' ? 162 : kind === 'long' ? 148 : 143;
    const hr = hrBase - 6 * progress + (rand() - 0.5) * 8;

    // Best efforts: the fastest stretch inside a run is a little quicker than its average.
    const bestEfforts = {};
    for (const [key, meters] of EFFORT_DISTANCES) {
      if (meters > distance) continue;
      const surge = 1 - 0.035 * (1 - meters / distance) - rand() * 0.015;
      bestEfforts[key] = Math.round((meters / 1000) * pace * surge);
    }

    runs.push({
      bestEfforts,
      effortsChecked: true,
      id: id++,
      name,
      sportType: 'Run',
      distance: Math.round(distance * 10) / 10,
      movingTime,
      elapsedTime: movingTime + Math.round(rand() * 90),
      elevationGain: Math.round(10 + rand() * (distance / 200)),
      averageHeartrate: rand() < 0.06 ? null : Math.round(hr * 10) / 10,
      maxHeartrate: Math.round(hr + 10 + rand() * 8),
      averageCadence: Math.round((84 + rand() * 6) * 10) / 10,
      isRace,
      startDate: date.toISOString(),
      hasRoute: rand() > 0.05,
    });
  }
  return runs.reverse(); // newest first, matching the real API
}

function demoRoute(id, distance) {
  const rand = mulberry32(id);
  // A wobbly loop around a park, sized roughly to the run's distance.
  const center = [51.5045 + (rand() - 0.5) * 0.02, -0.1665 + (rand() - 0.5) * 0.04];
  const radius = Math.min(distance / (2 * Math.PI), 4000) / 111000;
  const points = [];
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const wobble = 1 + Math.sin(angle * 3 + rand()) * 0.15;
    points.push([center[0] + Math.sin(angle) * radius * wobble, center[1] + (Math.cos(angle) * radius * wobble) / 0.62]);
  }
  return polyline.encode(points);
}

export function createDemoApi() {
  const runs = generateRuns();
  return {
    isDemo: true,
    me: async () => ({
      id: 0,
      firstName: 'Alex',
      lastName: 'Sample',
      profileImage: null,
      measurementPreference: 'km',
      lastSyncedAt: new Date().toISOString(),
    }),
    activities: async () => runs,
    sync: async () => ({ fetched: 0, saved: 0, hasMore: false, lastSyncedAt: new Date().toISOString() }),
    route: async (id) => {
      const run = runs.find((r) => r.id === id);
      return { polyline: run?.hasRoute ? demoRoute(id, run.distance) : null };
    },
    logout: async () => null,
    disconnect: async () => null,
  };
}
