import { describe, expect, it } from 'vitest';
import { formatDistance, formatDuration, formatElevation, formatPace, paceSeconds, unitToMeters } from './units.js';

describe('formatDuration', () => {
  it('formats minutes and hours', () => {
    expect(formatDuration(305)).toBe('5:05');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(formatDuration(59.6)).toBe('1:00');
  });

  it('handles missing values', () => {
    expect(formatDuration(null)).toBe('–');
    expect(formatDuration(NaN)).toBe('–');
  });
});

describe('pace', () => {
  const run = { distance: 10000, movingTime: 3000 };

  it('computes seconds per km and per mile', () => {
    expect(paceSeconds(run, 'km')).toBe(300);
    expect(paceSeconds(run, 'mi')).toBeCloseTo(482.8, 1);
  });

  it('formats pace with or without the unit', () => {
    expect(formatPace(300, 'km')).toBe('5:00 /km');
    expect(formatPace(482.8, 'mi', { withUnit: false })).toBe('8:03');
  });

  it('returns null pace for zero-distance activities', () => {
    expect(paceSeconds({ distance: 0, movingTime: 100 })).toBeNull();
  });
});

describe('distance & elevation', () => {
  it('converts between units', () => {
    expect(formatDistance(5000, 'km')).toBe('5.00 km');
    expect(formatDistance(1609.344, 'mi')).toBe('1.00 mi');
    expect(unitToMeters(2, 'mi')).toBeCloseTo(3218.688);
  });

  it('shows elevation in feet for imperial users', () => {
    expect(formatElevation(100, 'km')).toBe('100 m');
    expect(formatElevation(100, 'mi')).toBe('328 ft');
  });
});
