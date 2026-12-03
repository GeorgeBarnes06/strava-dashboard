import { useCallback, useEffect, useMemo, useState } from 'react';
import Header from './components/Header.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import FilterBar from './components/FilterBar.jsx';
import OverviewView, { EmptyState } from './components/OverviewView.jsx';
import DistanceView from './components/DistanceView.jsx';
import RunDetail from './components/RunDetail.jsx';
import { api, ApiError, AUTH_ERRORS } from './lib/api.js';
import { DATE_RANGES, filterByDateRange } from './lib/stats.js';
import { useLocalStorage } from './hooks/useLocalStorage.js';
import { createDemoApi } from './lib/demo.js';

const AUTO_SYNC_AFTER_MS = 60 * 60 * 1000; // refresh in the background if the cache is over an hour old
const MAX_SYNC_ROUNDS = 4;
const EFFORTS_RETRY_MS = 15 * 60 * 1000; // Strava's short rate-limit window // each round is up to 25 Strava pages

function readAuthError() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('auth_error');
  if (!code) return null;
  window.history.replaceState({}, document.title, window.location.pathname);
  return AUTH_ERRORS[code] || 'Sign-in failed. Please try again.';
}

function initialDemo() {
  const params = new URLSearchParams(window.location.search);
  if (params.has('demo')) {
    window.history.replaceState({}, document.title, window.location.pathname);
    return true;
  }
  return window.sessionStorage.getItem('demo') === '1';
}

export default function App() {
  const [demo, setDemo] = useState(initialDemo);
  const client = useMemo(() => (demo ? createDemoApi() : api), [demo]);
  const [status, setStatus] = useState('loading'); // loading | signedOut | ready
  const [authError, setAuthError] = useState(readAuthError);
  const [athlete, setAthlete] = useState(null);
  const [activities, setActivities] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState(null);

  const [unitOverride, setUnitOverride] = useLocalStorage('units', null);
  const [distance, setDistance] = useLocalStorage('distance', null);
  const [rangeId, setRangeId] = useLocalStorage('range', 'all');
  const [selectedRun, setSelectedRun] = useState(null);

  const unit = unitOverride || athlete?.measurementPreference || 'km';

  const signOutLocally = useCallback(() => {
    window.sessionStorage.removeItem('demo');
    setDemo(false);
    setAthlete(null);
    setActivities([]);
    setStatus('signedOut');
  }, []);

  const handleError = useCallback(
    (err) => {
      if (err instanceof ApiError && err.status === 401) return signOutLocally();
      setNotice({ tone: 'error', text: err.message || 'Something went wrong.' });
    },
    [signOutLocally]
  );

  const sync = useCallback(async () => {
    setSyncing(true);
    setNotice(null);
    try {
      let saved = 0;
      let result;
      let rounds = 0;
      do {
        result = await client.sync();
        saved += result.saved;
        rounds += 1;
      } while (result.hasMore && rounds < MAX_SYNC_ROUNDS);

      setActivities(await client.activities());
      setAthlete((a) => ({ ...a, lastSyncedAt: result.lastSyncedAt }));
      if (saved > 0) setNotice({ tone: 'success', text: `Imported ${saved} new ${saved === 1 ? 'run' : 'runs'} from Strava.` });
      if (result.hasMore) setNotice({ tone: 'info', text: 'You have a lot of history! Sync again in a few minutes to import the rest.' });
      else if (result.effortsPending > 0 && result.effortsChecked > 0)
        setNotice({
          tone: 'info',
          text: `Checked ${result.effortsChecked} more runs for best efforts; ${result.effortsPending} to go. Strava limits requests, so sync again in about 15 minutes.`,
        });
    } catch (err) {
      handleError(err);
    } finally {
      setSyncing(false);
    }
  }, [client, handleError]);

  // On load: restore the session from the cookie, show cached runs, then sync if stale.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await client.me();
        const cached = await client.activities();
        if (cancelled) return;
        setAthlete(me);
        setActivities(cached);
        setStatus('ready');
        const sinceSync = me.lastSyncedAt ? Date.now() - new Date(me.lastSyncedAt).getTime() : Infinity;
        // Keep importing best efforts in the background once Strava's 15-minute window has reset.
        const effortsPending = cached.some((a) => a.effortsChecked === false);
        const stale = sinceSync > AUTO_SYNC_AFTER_MS || (effortsPending && sinceSync > EFFORTS_RETRY_MS);
        if (stale && !client.isDemo) sync();
      } catch (err) {
        if (cancelled) return;
        if (!(err instanceof ApiError && err.status === 401)) {
          console.error(err);
          setAuthError("Couldn't reach the server. Is the API running (npm run dev)?");
        }
        setStatus('signedOut');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, sync]);

  async function logout() {
    await client.logout().catch(() => {});
    signOutLocally();
  }

  async function disconnect() {
    if (client.isDemo) return signOutLocally();
    const ok = window.confirm(
      'Disconnect from Strava and permanently delete all of your stored runs from this app? Your Strava account is not affected.'
    );
    if (!ok) return;
    try {
      await client.disconnect();
      signOutLocally();
    } catch (err) {
      handleError(err);
    }
  }

  const range = DATE_RANGES.find((r) => r.id === rangeId) || DATE_RANGES[0];
  const runsInRange = useMemo(() => filterByDateRange(activities, range.days), [activities, range.days]);

  if (status === 'loading') {
    return (
      <div className="splash" aria-busy="true">
        <div className="spinner" />
      </div>
    );
  }

  if (status === 'signedOut') {
    return (
      <LoginScreen
        error={authError}
        onDemo={() => {
          window.sessionStorage.setItem('demo', '1');
          setStatus('loading');
          setDemo(true);
        }}
      />
    );
  }

  return (
    <div className="app">
      <Header
        athlete={athlete}
        isDemo={Boolean(client.isDemo)}
        unit={unit}
        onUnitChange={setUnitOverride}
        syncing={syncing}
        onSync={sync}
        onLogout={logout}
        onDisconnect={disconnect}
      />

      <main className="content">
        <div className="page-heading">
          <h1>{athlete.firstName ? `${athlete.firstName}'s running` : 'Your running'}</h1>
        </div>

        {client.isDemo && (
          <div className="alert" role="status">
            <span>
              You're viewing <strong>sample data</strong>. Connect your own Strava account to see your runs.
            </span>
            <button className="btn btn--primary btn--small" onClick={logout}>
              Exit demo
            </button>
          </div>
        )}

        {notice && (
          <div className={`alert alert--${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
            <span>{notice.text}</span>
            <button className="icon-btn" onClick={() => setNotice(null)} aria-label="Dismiss">
              ×
            </button>
          </div>
        )}

        <FilterBar distance={distance} onDistanceChange={setDistance} rangeId={range.id} onRangeChange={setRangeId} unit={unit} />

        <div className={`view${syncing && activities.length ? ' is-refreshing' : ''}`}>
          {activities.length === 0 ? (
            <EmptyState message={syncing ? 'Importing your runs from Strava. This can take a moment the first time…' : 'No runs found on your Strava account yet.'}>
              {syncing && <div className="spinner" />}
            </EmptyState>
          ) : distance ? (
            <DistanceView distance={distance} runsInRange={runsInRange} unit={unit} rangeLabel={range.label} onSelect={setSelectedRun} />
          ) : (
            <OverviewView runs={runsInRange} allRuns={activities} unit={unit} rangeLabel={range.label} onSelect={setSelectedRun} />
          )}
        </div>
      </main>

      {selectedRun && <RunDetail key={selectedRun.id} run={selectedRun} unit={unit} loadRoute={client.route} onClose={() => setSelectedRun(null)} />}
    </div>
  );
}
