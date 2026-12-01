import { useMemo, useState } from 'react';
import { useElementWidth } from '../hooks/useElementWidth.js';
import { linearScale, niceTicks, timeTicks } from '../lib/scale.js';
import { formatDate, formatMonth, formatShortDate } from '../lib/units.js';

const HEIGHT = 240;
const MARGIN = { top: 16, right: 16, bottom: 28, left: 56 };
const DAY_MS = 86400000;

/**
 * Single-series chart of values over real calendar time.
 *
 * points: [{ date, value, activity, highlight }] in chronological order
 * invert: draw smaller values higher (used for pace, where lower = faster)
 * trend:  { slope, intercept } fitted against days since epoch
 */
export default function TimeSeriesChart({
  title,
  subtitle,
  points,
  formatValue,
  tickStep,
  invert = false,
  trend = null,
  highlightLabel,
  stepLine = false,
  connect = false, // join points with a line; off by default since runs are irregular samples
  stepLabel,
  tooltipExtra,
  onSelect,
}) {
  const [ref, width] = useElementWidth();
  const [activeIndex, setActiveIndex] = useState(null);

  const geometry = useMemo(() => {
    if (points.length < 2) return null;
    const times = points.map((p) => new Date(p.date).getTime());
    const values = points.map((p) => p.value);
    let t0 = Math.min(...times);
    let t1 = Math.max(...times);
    if (t0 === t1) {
      t0 -= DAY_MS;
      t1 += DAY_MS;
    }
    const vMin = Math.min(...values);
    const vMax = Math.max(...values);
    const pad = (vMax - vMin) * 0.08 || 1;
    const yTicks = niceTicks(vMin - pad, vMax + pad, 4, tickStep);
    const yDomain = [yTicks[0], yTicks[yTicks.length - 1]];

    const innerW = Math.max(width - MARGIN.left - MARGIN.right, 50);
    const innerH = HEIGHT - MARGIN.top - MARGIN.bottom;
    const x = linearScale([t0, t1], [MARGIN.left, MARGIN.left + innerW]);
    const y = invert
      ? linearScale(yDomain, [MARGIN.top, MARGIN.top + innerH])
      : linearScale(yDomain, [MARGIN.top + innerH, MARGIN.top]);

    const spanDays = (t1 - t0) / DAY_MS;
    const xTickCount = width < 420 ? 3 : 5;
    const xTicks = timeTicks(t0, t1, xTickCount).map((t) => ({
      x: x(t),
      label: spanDays > 120 ? formatMonth(t) : formatShortDate(t),
    }));

    const coords = points.map((p, i) => ({ x: x(times[i]), y: y(p.value) }));

    // "Best so far" step line: holds the best value until a highlighted point beats it.
    let step = null;
    if (stepLine) {
      const segs = [];
      let current = null;
      coords.forEach((c, i) => {
        if (!points[i].highlight) return;
        if (current) segs.push(`H${c.x} V${c.y}`);
        else segs.push(`M${c.x},${c.y}`);
        current = c;
      });
      if (current) segs.push(`H${MARGIN.left + innerW}`);
      step = segs.join(' ');
    }

    let trendLine = null;
    if (trend) {
      const at = (t) => trend.intercept + trend.slope * (t / DAY_MS);
      trendLine = { x1: x(t0), y1: y(at(t0)), x2: x(t1), y2: y(at(t1)) };
    }

    return { coords, yTicks, y, xTicks, trendLine, step, innerH };
  }, [points, width, invert, trend, tickStep, stepLine]);

  if (!geometry) {
    return (
      <figure className="chart-card">
        <figcaption>
          <h3>{title}</h3>
        </figcaption>
        <p className="chart-empty">Needs at least two runs.</p>
      </figure>
    );
  }

  const { coords, yTicks, y, xTicks, trendLine, step } = geometry;
  const active = activeIndex != null ? points[activeIndex] : null;
  const activeCoord = activeIndex != null ? coords[activeIndex] : null;

  function nearestIndex(clientX, svg) {
    const rect = svg.getBoundingClientRect();
    const px = clientX - rect.left;
    let best = 0;
    let bestDist = Infinity;
    coords.forEach((c, i) => {
      const d = Math.abs(c.x - px);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    return best;
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      setActiveIndex((i) => Math.min(Math.max((i ?? (delta > 0 ? -1 : points.length)) + delta, 0), points.length - 1));
    } else if (e.key === 'Enter' && activeIndex != null && onSelect) {
      onSelect(points[activeIndex].activity);
    } else if (e.key === 'Escape') {
      setActiveIndex(null);
    }
  }

  const tooltipLeft = activeCoord ? Math.min(Math.max(activeCoord.x, 90), width - 90) : 0;
  const hasHighlights = points.some((p) => p.highlight);

  return (
    <figure className="chart-card">
      <figcaption>
        <h3>{title}</h3>
        {subtitle && <p className="chart-subtitle">{subtitle}</p>}
        <ul className="chart-key" aria-hidden="true">
          <li>
            <span className="key-dot" /> Run
          </li>
          {hasHighlights && (
            <li>
              <span className="key-dot key-dot--pb" /> {highlightLabel}
            </li>
          )}
          {step && (
            <li>
              <span className="key-step" /> {stepLabel}
            </li>
          )}
          {trendLine && (
            <li>
              <span className="key-dash" /> Trend
            </li>
          )}
        </ul>
      </figcaption>

      <div className="chart-body" ref={ref}>
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`${title}. ${points.length} runs. Use left and right arrow keys to inspect each run.`}
          tabIndex={0}
          className="chart-svg"
          onPointerMove={(e) => setActiveIndex(nearestIndex(e.clientX, e.currentTarget))}
          onPointerLeave={() => setActiveIndex(null)}
          onBlur={() => setActiveIndex(null)}
          onKeyDown={handleKeyDown}
          onClick={() => active && onSelect?.(active.activity)}
          style={{ cursor: onSelect ? 'pointer' : 'default' }}
        >
          {yTicks.map((t) => (
            <g key={t}>
              <line className="grid-line" x1={MARGIN.left} x2={width - MARGIN.right} y1={y(t)} y2={y(t)} />
              <text className="axis-label" x={MARGIN.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                {formatValue(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t, i) => (
            <text
              key={i}
              className="axis-label"
              x={t.x}
              y={HEIGHT - 8}
              textAnchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'}
            >
              {t.label}
            </text>
          ))}

          {trendLine && <line className="trend-line" {...trendLine} />}

          {step ? (
            <path className="step-line" d={step} />
          ) : (
            connect && <polyline className="series-line" points={coords.map((c) => `${c.x},${c.y}`).join(' ')} />
          )}

          {activeCoord && (
            <line
              className="crosshair"
              x1={activeCoord.x}
              x2={activeCoord.x}
              y1={MARGIN.top}
              y2={HEIGHT - MARGIN.bottom}
            />
          )}

          {coords.map((c, i) => (
            <circle
              key={points[i].activity?.id ?? i}
              cx={c.x}
              cy={c.y}
              r={points[i].highlight ? 5.5 : 4}
              className={`series-dot${points[i].highlight ? ' series-dot--pb' : ''}${i === activeIndex ? ' is-active' : ''}`}
            />
          ))}
        </svg>

        {active && (
          <div className="chart-tooltip" style={{ left: tooltipLeft, top: Math.max(activeCoord.y - 12, 0) }} role="status">
            <div className="tooltip-value">{formatValue(active.value, true)}</div>
            <div className="tooltip-label">{active.activity?.name}</div>
            <div className="tooltip-meta">
              {formatDate(active.date)}
              {active.highlight && ` · ${highlightLabel}`}
            </div>
            {tooltipExtra?.(active)}
          </div>
        )}
      </div>
    </figure>
  );
}
