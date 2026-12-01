import { describe, expect, it } from 'vitest';
import { durationStep, linearScale, niceTicks, timeTicks } from './scale.js';

describe('scale helpers', () => {
  it('maps domain to range, including inverted ranges', () => {
    expect(linearScale([0, 10], [0, 100])(5)).toBe(50);
    expect(linearScale([0, 10], [100, 0])(2)).toBe(80);
  });

  it('produces round ticks that cover the data', () => {
    const ticks = niceTicks(3.2, 47.9, 4);
    expect(ticks[0]).toBeLessThanOrEqual(3.2);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(47.9);
    expect(ticks).toEqual([0, 20, 40, 60]);
  });

  it('honours a forced step', () => {
    expect(niceTicks(280, 335, 4, 15)).toEqual([270, 285, 300, 315, 330, 345]);
  });

  it('picks clock-friendly steps for durations', () => {
    expect(durationStep(40)).toBe(10);
    expect(durationStep(100)).toBe(30);
  });

  it('spaces time ticks evenly', () => {
    expect(timeTicks(0, 100, 5)).toEqual([0, 25, 50, 75, 100]);
  });
});
