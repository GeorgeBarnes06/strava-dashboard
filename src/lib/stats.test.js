import { describe, expect, it } from 'vitest';
import {
  bestEffortsFor,
  distanceWindow,
  effortsPendingCount,
  filterByDateRange,
  filterByDistance,
  linearRegression,
  markPersonalBests,
  paceTrend,
  sortChronologically,
  startOfWeek,
  summarize,
  weeklyVolume,
} from './stats.js';

// 5 km runs, one per week, each 10 s/km faster than the last.
const weeklyFasterRuns = [0, 1, 2, 3, 4].map((i) => ({
  id: i + 1,
  name: `Run ${i + 1}`,
  distance: 5000,
  movingTime: 5 * (300 - i * 10),
  startDate: new Date(Date.UTC(2026, 0, 1 + i * 7)).toISOString(),
}));

describe('distance filtering', () => {
  it('uses an asymmetric window that favours slightly long runs', () => {
    expect(distanceWindow(5000)).toEqual({ min: 4750, max: 5500 });
  });

  it('keeps runs inside the window only', () => {
    const runs = [4700, 4800, 5000, 5450, 5600].map((distance, id) => ({ id, distance }));
    expect(filterByDistance(runs, 5000).map((r) => r.distance)).toEqual([4800, 5000, 5450]);
  });
});

describe('filterByDateRange', () => {
  const now = new Date('2026-06-30T12:00:00Z');
  const runs = [
    { id: 1, startDate: '2026-06-29T08:00:00Z' },
    { id: 2, startDate: '2026-01-01T08:00:00Z' },
  ];

  it('returns everything for "all time"', () => {
    expect(filterByDateRange(runs, null, now)).toHaveLength(2);
  });

  it('drops runs older than the cutoff', () => {
    expect(filterByDateRange(runs, 90, now).map((r) => r.id)).toEqual([1]);
  });
});

describe('sortChronologically', () => {
  it('orders oldest first without mutating the input', () => {
    const reversed = [...weeklyFasterRuns].reverse();
    const sorted = sortChronologically(reversed);
    expect(sorted.map((r) => r.id)).toEqual([1, 2, 3, 4, 5]);
    expect(reversed[0].id).toBe(5);
  });
});

describe('linearRegression', () => {
  it('fits a perfect line', () => {
    const fit = linearRegression([
      { x: 0, y: 1 },
      { x: 1, y: 3 },
      { x: 2, y: 5 },
    ]);
    expect(fit.slope).toBeCloseTo(2);
    expect(fit.intercept).toBeCloseTo(1);
  });

  it('returns null when x has no spread', () => {
    expect(linearRegression([{ x: 1, y: 1 }, { x: 1, y: 2 }])).toBeNull();
  });
});

describe('paceTrend', () => {
  it('reports a negative slope when runs get faster over time', () => {
    const trend = paceTrend(weeklyFasterRuns);
    // 10 s/km faster per 7 days ≈ 42.9 s/km per 30 days
    expect(trend.perMonth).toBeCloseTo((-10 / 7) * 30, 5);
  });

  it('is independent of input order', () => {
    expect(paceTrend([...weeklyFasterRuns].reverse()).perMonth).toBeCloseTo(paceTrend(weeklyFasterRuns).perMonth);
  });

  it('needs at least four runs over two weeks', () => {
    expect(paceTrend(weeklyFasterRuns.slice(0, 3))).toBeNull();
    const sameWeek = weeklyFasterRuns.map((r, i) => ({ ...r, startDate: new Date(Date.UTC(2026, 0, 1 + i)).toISOString() }));
    expect(paceTrend(sameWeek)).toBeNull();
  });
});

describe('markPersonalBests', () => {
  it('flags each run that beat every earlier pace', () => {
    const runs = [300, 290, 295, 280].map((pace, i) => ({
      id: i,
      distance: 1000,
      movingTime: pace,
      startDate: new Date(Date.UTC(2026, 0, i + 1)).toISOString(),
    }));
    expect(markPersonalBests(runs).map((r) => r.isPB)).toEqual([true, true, false, true]);
  });
});

describe('summarize', () => {
  it('returns null for no runs', () => {
    expect(summarize([])).toBeNull();
  });

  it('computes distance-weighted pace and a fair equivalent time', () => {
    const runs = [
      { id: 1, distance: 5000, movingTime: 1500, startDate: '2026-01-01' }, // 5:00 /km
      { id: 2, distance: 5300, movingTime: 1484, startDate: '2026-01-08' }, // 4:40 /km
    ];
    const s = summarize(runs, 'km', 5000);
    expect(s.count).toBe(2);
    expect(s.averagePace).toBeCloseTo(2984 / 10.3);
    expect(s.fastest.id).toBe(2);
    expect(s.fastestEquivalentTime).toBeCloseTo(1400); // 4:40/km × 5 km
  });

  it('averages heart rate only over runs that have it', () => {
    const runs = [
      { id: 1, distance: 5000, movingTime: 1500, averageHeartrate: 150, startDate: '2026-01-01' },
      { id: 2, distance: 5000, movingTime: 1500, averageHeartrate: null, startDate: '2026-01-02' },
    ];
    expect(summarize(runs).averageHeartrate).toBe(150);
  });

  it('reports pace per mile when asked', () => {
    const runs = [{ id: 1, distance: 1609.344, movingTime: 480, startDate: '2026-01-01' }];
    expect(summarize(runs, 'mi').averagePace).toBeCloseTo(480);
  });
});

describe('weekly volume', () => {
  it('starts weeks on Monday', () => {
    const wed = new Date(2026, 5, 17, 15, 0); // Wed 17 June 2026
    const monday = startOfWeek(wed);
    expect(monday.getDay()).toBe(1);
    expect(monday.getDate()).toBe(15);
  });

  it('buckets runs into weeks and fills gaps with zeros', () => {
    const now = new Date(2026, 5, 17, 12);
    const runs = [
      { distance: 5000, startDate: new Date(2026, 5, 16, 7) }, // this week
      { distance: 8000, startDate: new Date(2026, 5, 15, 7) }, // this week (Monday)
      { distance: 10000, startDate: new Date(2026, 5, 3, 7) }, // two weeks ago
      { distance: 99999, startDate: new Date(2025, 0, 1) }, // out of range
    ];
    const weeks = weeklyVolume(runs, 4, now);
    expect(weeks).toHaveLength(4);
    expect(weeks.map((w) => w.distance)).toEqual([0, 10000, 0, 13000]);
    expect(weeks[3].count).toBe(2);
  });
});

describe('best efforts', () => {
  const runs = [
    { id: 1, distance: 5030, bestEfforts: { '5k': 1245 }, effortsChecked: true },
    { id: 2, distance: 8050, bestEfforts: { '5k': 1170, '1 mile': 362 }, effortsChecked: true },
    { id: 3, distance: 3000, bestEfforts: { '1 mile': 380 }, effortsChecked: true },
    { id: 4, distance: 6000, bestEfforts: null, effortsChecked: false },
  ];

  it('finds efforts inside longer runs, fastest first', () => {
    expect(bestEffortsFor(runs, '5k').map((e) => [e.activity.id, e.time])).toEqual([
      [2, 1170],
      [1, 1245],
    ]);
  });

  it('returns nothing for custom distances without an effort key', () => {
    expect(bestEffortsFor(runs, undefined)).toEqual([]);
  });

  it('counts runs still waiting to be checked', () => {
    expect(effortsPendingCount(runs)).toBe(1);
  });
});
