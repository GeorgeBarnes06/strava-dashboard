import { useMemo } from 'react';
import StatTiles from './StatTiles.jsx';
import WeeklyVolumeChart from './WeeklyVolumeChart.jsx';
import RunTable from './RunTable.jsx';
import { summarize } from '../lib/stats.js';
import { formatPace, metersToUnit, UNITS } from '../lib/units.js';

export default function OverviewView({ runs, allRuns, unit, rangeLabel, onSelect }) {
  const summary = useMemo(() => summarize(runs, unit), [runs, unit]);

  if (!summary) {
    return <EmptyState message={`No runs in ${rangeLabel.toLowerCase()}. Try a longer period or sync with Strava.`} />;
  }

  const longest = runs.reduce((best, a) => (a.distance > best.distance ? a : best), runs[0]);

  return (
    <>
      <StatTiles
        tiles={[
          { label: 'Runs', value: summary.count.toLocaleString(), detail: rangeLabel },
          {
            label: 'Distance',
            value: `${Math.round(metersToUnit(summary.totalDistance, unit)).toLocaleString()} ${UNITS[unit].label}`,
            detail: `${Math.round(summary.totalTime / 3600).toLocaleString()} h moving`,
          },
          { label: 'Average pace', value: formatPace(summary.averagePace, unit) },
          {
            label: 'Longest run',
            value: `${metersToUnit(longest.distance, unit).toFixed(1)} ${UNITS[unit].label}`,
            detail: longest.name,
          },
        ]}
      />

      {/* Weekly volume always looks at recent weeks, independent of the period filter. */}
      <WeeklyVolumeChart activities={allRuns} unit={unit} />

      <section>
        <h2 className="section-title">All runs</h2>
        <RunTable runs={runs} unit={unit} onSelect={onSelect} />
      </section>
    </>
  );
}

export function EmptyState({ message, children }) {
  return (
    <div className="empty-state">
      <p>{message}</p>
      {children}
    </div>
  );
}
