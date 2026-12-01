export const METERS_PER_KM = 1000;
export const METERS_PER_MILE = 1609.344;

export const UNITS = {
  km: { label: 'km', meters: METERS_PER_KM, paceLabel: '/km' },
  mi: { label: 'mi', meters: METERS_PER_MILE, paceLabel: '/mi' },
};

export function metersToUnit(meters, unit) {
  return meters / UNITS[unit].meters;
}

export function unitToMeters(value, unit) {
  return value * UNITS[unit].meters;
}

/** Seconds per km (or per mile) for an activity. */
export function paceSeconds(activity, unit = 'km') {
  if (!activity.distance) return null;
  return activity.movingTime / metersToUnit(activity.distance, unit);
}

/** 3725 -> "1:02:05", 305 -> "5:05". */
export function formatDuration(totalSeconds) {
  if (totalSeconds == null || !Number.isFinite(totalSeconds)) return '–';
  const rounded = Math.round(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${ss}`;
  return `${minutes}:${ss}`;
}

/** Pace in seconds per unit -> "4:58 /km". */
export function formatPace(secondsPerUnit, unit = 'km', { withUnit = true } = {}) {
  if (secondsPerUnit == null || !Number.isFinite(secondsPerUnit)) return '–';
  const text = formatDuration(secondsPerUnit);
  return withUnit ? `${text} ${UNITS[unit].paceLabel}` : text;
}

export function formatDistance(meters, unit = 'km', digits = 2) {
  if (meters == null) return '–';
  return `${metersToUnit(meters, unit).toFixed(digits)} ${UNITS[unit].label}`;
}

export function formatElevation(meters, unit = 'km') {
  if (meters == null) return '–';
  return unit === 'mi' ? `${Math.round(meters * 3.28084)} ft` : `${Math.round(meters)} m`;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const shortDateFormatter = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const monthFormatter = new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit' });

export function formatDate(date) {
  return dateFormatter.format(new Date(date));
}

export function formatShortDate(date) {
  return shortDateFormatter.format(new Date(date));
}

/** "Jun '25": an apostrophe so the year can't be misread as a day of the month. */
export function formatMonth(date) {
  const parts = monthFormatter.formatToParts(new Date(date));
  const month = parts.find((p) => p.type === 'month')?.value;
  const year = parts.find((p) => p.type === 'year')?.value;
  return `${month} '${year}`;
}

export function formatRelative(date, now = new Date()) {
  const diffSeconds = Math.round((new Date(date) - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  const abs = Math.abs(diffSeconds);
  if (abs < 60) return rtf.format(diffSeconds, 'second');
  if (abs < 3600) return rtf.format(Math.round(diffSeconds / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diffSeconds / 3600), 'hour');
  return rtf.format(Math.round(diffSeconds / 86400), 'day');
}
