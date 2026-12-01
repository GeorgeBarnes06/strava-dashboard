import { useMemo, useState } from 'react';
import { useElementWidth } from '../hooks/useElementWidth.js';
import { linearScale, niceTicks } from '../lib/scale.js';
import { formatShortDate, metersToUnit, UNITS } from '../lib/units.js';
import { weeklyVolume } from '../lib/stats.js';

const HEIGHT = 200;
const MARGIN = { top: 12, right: 8, bottom: 26, left: 44 };
const GAP = 2;

function barPath(x, y, w, h, r) {
  // Rounded top corners, square at the baseline.
  const radius = Math.min(r, w / 2, h);
  return `M${x},${y + h} V${y + radius} Q${x},${y} ${x + radius},${y} H${x + w - radius} Q${x + w},${y} ${x + w},${y + radius} V${y + h} Z`;
}

export default function WeeklyVolumeChart({ activities, unit, weeks = 16 }) {
  const [ref, width] = useElementWidth();
  const [active, setActive] = useState(null);
  const data = useMemo(() => weeklyVolume(activities, weeks), [activities, weeks]);

  const values = data.map((d) => metersToUnit(d.distance, unit));
  const ticks = niceTicks(0, Math.max(...values, 1), 3);
  const top = ticks[ticks.length - 1];
  const innerW = Math.max(width - MARGIN.left - MARGIN.right, 50);
  const innerH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const y = linearScale([0, top], [MARGIN.top + innerH, MARGIN.top]);
  const slot = innerW / data.length;
  const barW = Math.max(slot - GAP, 1);
  const average = values.reduce((s, v) => s + v, 0) / values.length;

  const activeBar = active != null ? data[active] : null;

  return (
    <figure className="chart-card">
      <figcaption>
        <h3>Weekly distance</h3>
        <p className="chart-subtitle">
          Last {weeks} weeks · average {average.toFixed(1)} {UNITS[unit].label}/week
        </p>
      </figcaption>
      <div className="chart-body" ref={ref}>
        <svg width={width} height={HEIGHT} role="img" aria-label={`Weekly running distance for the last ${weeks} weeks`}>
          {ticks.map((t) => (
            <g key={t}>
              <line className="grid-line" x1={MARGIN.left} x2={width - MARGIN.right} y1={y(t)} y2={y(t)} />
              <text className="axis-label" x={MARGIN.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const v = values[i];
            const x = MARGIN.left + i * slot + GAP / 2;
            const h = y(0) - y(v);
            return (
              <g
                key={d.weekStart.toISOString()}
                tabIndex={0}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                aria-label={`Week of ${formatShortDate(d.weekStart)}: ${v.toFixed(1)} ${UNITS[unit].label}, ${d.count} runs`}
              >
                {/* Full-height hit target so short and empty weeks are still hoverable. */}
                <rect x={x - GAP / 2} y={MARGIN.top} width={slot} height={innerH} fill="transparent" />
                {h > 0 && <path d={barPath(x, y(v), barW, h, 4)} className={`bar${active === i ? ' is-active' : ''}`} />}
              </g>
            );
          })}
          {[0, Math.floor(data.length / 2), data.length - 1].map((i) => (
            <text
              key={i}
              className="axis-label"
              x={MARGIN.left + i * slot + slot / 2}
              y={HEIGHT - 8}
              textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}
            >
              {formatShortDate(data[i].weekStart)}
            </text>
          ))}
        </svg>
        {activeBar && (
          <div
            className="chart-tooltip"
            style={{
              left: Math.min(Math.max(MARGIN.left + active * slot + slot / 2, 80), width - 80),
              top: Math.max(y(values[active]) - 12, 0),
            }}
            role="status"
          >
            <div className="tooltip-value">
              {values[active].toFixed(1)} {UNITS[unit].label}
            </div>
            <div className="tooltip-meta">
              Week of {formatShortDate(activeBar.weekStart)} · {activeBar.count} {activeBar.count === 1 ? 'run' : 'runs'}
            </div>
          </div>
        )}
      </div>
    </figure>
  );
}
