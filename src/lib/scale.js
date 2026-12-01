/** Linear scale mapping [d0, d1] -> [r0, r1]. */
export function linearScale([d0, d1], [r0, r1]) {
  const span = d1 - d0 || 1;
  return (v) => r0 + ((v - d0) / span) * (r1 - r0);
}

function niceStep(rawStep) {
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const fraction = rawStep / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

/**
 * Round tick values covering [min, max], roughly `count` of them.
 * `step` can be forced (e.g. 15 or 30 seconds for pace axes).
 */
export function niceTicks(min, max, count = 4, step = null) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const s = step ?? niceStep((max - min) / count);
  const start = Math.floor(min / s) * s;
  const end = Math.ceil(max / s) * s;
  const ticks = [];
  for (let v = start; v <= end + s / 2; v += s) ticks.push(Number(v.toFixed(10)));
  return ticks;
}

/** A tick step for time-of-day style values (pace, durations): 5s, 10s, 15s, 30s, 1m... */
export function durationStep(rangeSeconds, count = 4) {
  const raw = rangeSeconds / count;
  const steps = [5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600];
  return steps.find((s) => s >= raw) ?? 3600;
}

/** Evenly spaced time ticks between two timestamps. */
export function timeTicks(start, end, count = 5) {
  if (end <= start) return [start];
  const step = (end - start) / (count - 1);
  return Array.from({ length: count }, (_, i) => start + i * step);
}
