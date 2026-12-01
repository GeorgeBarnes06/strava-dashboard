import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { formatDate, formatDistance, formatDuration, formatElevation, formatPace, paceSeconds } from '../lib/units.js';

const RouteMap = lazy(() => import('./RouteMap.jsx'));

export default function RunDetail({ run, unit, loadRoute, onClose }) {
  const dialogRef = useRef(null);
  const [route, setRoute] = useState({ status: 'idle', polyline: null });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    if (!run.hasRoute) {
      setRoute({ status: 'none', polyline: null });
      return undefined;
    }
    let cancelled = false;
    setRoute({ status: 'loading', polyline: null });
    loadRoute(run.id)
      .then((data) => !cancelled && setRoute({ status: data.polyline ? 'ready' : 'none', polyline: data.polyline }))
      .catch(() => !cancelled && setRoute({ status: 'error', polyline: null }));
    return () => {
      cancelled = true;
    };
  }, [run.id, run.hasRoute, loadRoute]);

  const details = [
    ['Distance', formatDistance(run.distance, unit)],
    ['Moving time', formatDuration(run.movingTime)],
    ['Pace', formatPace(paceSeconds(run, unit), unit)],
    run.elapsedTime && run.elapsedTime - run.movingTime > 30 && ['Elapsed time', formatDuration(run.elapsedTime)],
    run.averageHeartrate && ['Avg heart rate', `${Math.round(run.averageHeartrate)} bpm`],
    run.maxHeartrate && ['Max heart rate', `${Math.round(run.maxHeartrate)} bpm`],
    run.elevationGain != null && ['Elevation gain', formatElevation(run.elevationGain, unit)],
    // Strava reports running cadence per foot; double it for steps per minute.
    run.averageCadence && ['Cadence', `${Math.round(run.averageCadence * 2)} spm`],
  ].filter(Boolean);

  return (
    <dialog
      ref={dialogRef}
      className="run-dialog"
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && dialogRef.current.close()}
      aria-labelledby="run-dialog-title"
    >
      <div className="run-dialog-inner">
        <header className="run-dialog-header">
          <div>
            <h2 id="run-dialog-title">{run.name}</h2>
            <p className="muted">
              {formatDate(run.startDate)}
              {run.isRace && ' · Race'}
              {run.sportType && run.sportType !== 'Run' && ` · ${run.sportType.replace(/([a-z])([A-Z])/g, '$1 $2')}`}
            </p>
          </div>
          <button className="icon-btn" onClick={() => dialogRef.current.close()} aria-label="Close">
            ×
          </button>
        </header>

        <div className="run-dialog-map">
          {route.status === 'ready' && (
            <Suspense fallback={<div className="map-placeholder">Loading map…</div>}>
              <RouteMap encoded={route.polyline} />
            </Suspense>
          )}
          {route.status === 'loading' && <div className="map-placeholder">Loading map…</div>}
          {route.status === 'none' && <div className="map-placeholder">No GPS route for this run (treadmill or private).</div>}
          {route.status === 'error' && <div className="map-placeholder">Couldn't load the route.</div>}
        </div>

        <dl className="detail-grid">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>

        <a className="btn btn--strava" href={`https://www.strava.com/activities/${run.id}`} target="_blank" rel="noreferrer">
          View on Strava
        </a>
      </div>
    </dialog>
  );
}
