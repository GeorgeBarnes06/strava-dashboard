import { useMemo, useState } from 'react';
import StatTiles from './StatTiles.jsx';
import TimeSeriesChart from './TimeSeriesChart.jsx';
import RunTable from './RunTable.jsx';
import { EmptyState } from './OverviewView.jsx';
import { bestEffortsFor, DISTANCE_PRESETS, distanceWindow, linearRegression, markPersonalBests, sortChronologically, summarize, filterByDistance } from '../lib/stats.js';
import { formatDate, formatDistance, formatDuration, formatPace, paceSeconds, UNITS } from '../lib/units.js';
import { durationStep } from '../lib/scale.js';

const DAY_MS = 86400000;

export default function DistanceView({ distance, runsInRange, unit, rangeLabel, onSelect }) {
  const [racesOnly, setRacesOnly] = useState(false);
  const matching = useMemo(() => sortChronologically(filterByDistance(runsInRange, distance.meters)), [runsInRange, distance]);
  const raceCount = matching.filter((a) => a.isRace).length;
  const runs = useMemo(() => (racesOnly && raceCount ? matching.filter((a) => a.isRace) : matching), [matching, racesOnly, raceCount]);
  const summary = useMemo(() => summarize(runs, unit, distance.meters), [runs, unit, distance]);
  const withPBs = useMemo(() => markPersonalBests(runs, unit), [runs, unit]);
  const { min, max } = distanceWindow(distance.meters);
  const windowText = `${formatDistance(min, unit)} – ${formatDistance(max, unit)}`;

  // Looked up by id so selections saved before effortKey existed still work.
  const effortKey = DISTANCE_PRESETS.find((p) => p.id === distance.id)?.effortKey;
  const efforts = useMemo(() => bestEffortsFor(runsInRange, effortKey), [runsInRange, effortKey]);
  const pending = effortKey ? runsInRange.filter((a) => a.effortsChecked === false).length : 0;
  const best = efforts[0];

  const effortTile = best && {
    label: `${distance.label} PB`,
    value: formatDuration(best.time),
    detail:
      best.activity.distance > max
        ? `in a ${formatDistance(best.activity.distance, unit, 1)} run · ${formatDate(best.activity.startDate)}`
        : formatDate(best.activity.startDate),
    tone: 'good',
  };

  const pendingNote = pending > 0 && (
    <p className="pending-note" role="status">
      Still checking {pending} {pending === 1 ? 'run' : 'runs'} for best efforts (fastest {distance.label} inside longer runs).
      Your PB may improve. Strava limits how fast we can fetch these, so press <strong>Sync</strong> again in about 15 minutes.
    </p>
  );

  const effortSection = efforts.length > 0 && (
    <EffortList label={distance.label} efforts={efforts} unit={unit} windowMax={max} meters={distance.meters} onSelect={onSelect} />
  );

  // No whole runs at this distance, but longer runs may still contain efforts (e.g. a 10K inside a 12K).
  if (!summary && efforts.length) {
    return (
      <>
        <p className="view-intro">
          <strong>{distance.label}</strong> · no runs between {windowText} in {rangeLabel.toLowerCase()}, but {efforts.length} longer{' '}
          {efforts.length === 1 ? 'run includes' : 'runs include'} a {distance.label} effort.
        </p>
        <StatTiles tiles={[effortTile, { label: 'Runs with this effort', value: efforts.length }]} />
        {pendingNote}
        {effortSection}
      </>
    );
  }

  if (!summary) {
    return (
      <EmptyState
        message={`No ${distance.label} runs (${windowText}) in ${rangeLabel.toLowerCase()}. Try a longer period or a different distance.`}
      />
    );
  }

  const trend = summary.trend;
  const trendTile = trend && {
    label: 'Pace trend',
    value: `${Math.abs(trend.perMonth) < 0.5 ? '±0' : `${trend.perMonth < 0 ? '−' : '+'}${Math.abs(trend.perMonth).toFixed(1)}`} s${UNITS[unit].paceLabel}`,
    detail: Math.abs(trend.perMonth) < 0.5 ? 'per month · holding steady' : `per month · ${trend.perMonth < 0 ? 'getting faster' : 'getting slower'}`,
    tone: Math.abs(trend.perMonth) < 0.5 ? null : trend.perMonth < 0 ? 'good' : 'bad',
  };

  const pacePoints = withPBs.map((a) => ({ date: a.startDate, value: paceSeconds(a, unit), activity: a, highlight: a.isPB }));
  const hrRuns = runs.filter((a) => a.averageHeartrate);
  const hrPoints = hrRuns.map((a) => ({ date: a.startDate, value: a.averageHeartrate, activity: a }));
  const hrFit = hrRuns.length >= 4 ? heartRateTrend(hrRuns) : null;

  const paceValues = pacePoints.map((p) => p.value);
  const paceStep = durationStep(Math.max(...paceValues) - Math.min(...paceValues), 4);

  return (
    <>
      <div className="view-intro-row">
        <p className="view-intro">
          <strong>{distance.label}</strong> · runs between {windowText} · {rangeLabel}
        </p>
        {raceCount > 0 && (
          <div className="segmented" role="group" aria-label="Which runs to include">
            <button className={!racesOnly ? 'is-selected' : ''} aria-pressed={!racesOnly} onClick={() => setRacesOnly(false)}>
              All runs ({matching.length})
            </button>
            <button className={racesOnly ? 'is-selected' : ''} aria-pressed={racesOnly} onClick={() => setRacesOnly(true)}>
              Races only ({raceCount})
            </button>
          </div>
        )}
      </div>

      <StatTiles
        tiles={[
          { label: 'Runs', value: summary.count },
          effortTile,
          {
            label: effortTile ? `Fastest ${distance.label} run` : `Best ${distance.label}`,
            value: formatDuration(summary.fastestEquivalentTime),
            detail: `${formatPace(summary.fastestPace, unit)} on ${formatDate(summary.fastest.startDate)}`,
          },
          { label: 'Average pace', value: formatPace(summary.averagePace, unit) },
          summary.averageHeartrate && { label: 'Average HR', value: `${Math.round(summary.averageHeartrate)} bpm` },
          trendTile,
        ]}
      />

      {pendingNote}

      <div className="chart-grid">
        <TimeSeriesChart
          title="Pace over time"
          subtitle="Higher is faster"
          points={pacePoints}
          invert
          tickStep={paceStep}
          trend={trend?.fit}
          highlightLabel="New best pace"
          stepLabel="Best so far"
          formatValue={(v, long) => formatPace(v, unit, { withUnit: Boolean(long) })}
          stepLine
          tooltipExtra={(p) => (
            <div className="tooltip-meta">
              {formatDistance(p.activity.distance, unit)} in {formatDuration(p.activity.movingTime)}
              {p.activity.averageHeartrate ? ` · ${Math.round(p.activity.averageHeartrate)} bpm` : ''}
            </div>
          )}
          onSelect={onSelect}
        />
        {hrPoints.length >= 2 && (
          <TimeSeriesChart
            title="Average heart rate"
            subtitle="Lower at the same pace means better aerobic fitness"
            points={hrPoints}
            trend={hrFit}
            formatValue={(v, long) => (long ? `${Math.round(v)} bpm` : Math.round(v))}
            tooltipExtra={(p) => <div className="tooltip-meta">{formatPace(paceSeconds(p.activity, unit), unit)}</div>}
            onSelect={onSelect}
          />
        )}
      </div>

      {effortSection}

      <section>
        <h2 className="section-title">{distance.label} runs</h2>
        <RunTable
          key={distance.id}
          runs={runs}
          unit={unit}
          onSelect={onSelect}
          defaultSort={{ id: 'pace', dir: 'asc' }}
          bestId={summary.fastest.id}
        />
      </section>
    </>
  );
}

function heartRateTrend(runs) {
  return linearRegression(runs.map((a) => ({ x: new Date(a.startDate).getTime() / DAY_MS, y: a.averageHeartrate })));
}

const EFFORTS_SHOWN = 5;

function EffortList({ label, efforts, unit, windowMax, meters, onSelect }) {
  return (
    <section>
      <h2 className="section-title">Fastest {label} efforts</h2>
      <p className="section-subtitle">Your quickest {label} inside any run, as measured by Strava.</p>
      <div className="table-card">
        <table className="run-table">
          <thead>
            <tr>
              <th scope="col" className="num"><span className="th-static">#</span></th>
              <th scope="col" className="num"><span className="th-static">Time</span></th>
              <th scope="col" className="num"><span className="th-static">Pace</span></th>
              <th scope="col"><span className="th-static">Run</span></th>
              <th scope="col"><span className="th-static">Date</span></th>
            </tr>
          </thead>
          <tbody>
            {efforts.slice(0, EFFORTS_SHOWN).map((e, i) => (
              <tr key={e.activity.id} className="run-row" onClick={() => onSelect(e.activity)}>
                <td className="num">{i + 1}</td>
                <td className="num"><strong>{formatDuration(e.time)}</strong></td>
                <td className="num">{formatPace(paceSeconds({ distance: meters, movingTime: e.time }, unit), unit, { withUnit: false })}</td>
                <td className="run-name">
                  <button className="link-btn" onClick={(ev) => (ev.stopPropagation(), onSelect(e.activity))}>
                    {e.activity.name}
                  </button>
                  {e.activity.distance > windowMax && (
                    <span className="badge">within {formatDistance(e.activity.distance, unit, 1)}</span>
                  )}
                </td>
                <td>{formatDate(e.activity.startDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
