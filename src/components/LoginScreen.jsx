import { api } from '../lib/api.js';

export default function LoginScreen({ error, onDemo }) {
  return (
    <main className="login">
      <div className="login-card">
        <div className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="28" height="28">
            <path d="M3 17l5-6 4 4 7-9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h1>Run Performance Analyzer</h1>
        <p className="login-subtitle">
          Compare every 5K, 10K or half marathon you've run on Strava and see whether you're actually getting faster.
        </p>
        <ul className="login-features">
          <li>Pace and heart-rate trends at any distance</li>
          <li>Personal-best progression and weekly volume</li>
          <li>Route maps for every run</li>
        </ul>
        {error && (
          <div className="alert alert--error" role="alert">
            {error}
          </div>
        )}
        <a href={api.loginUrl} className="strava-btn">
          Connect with Strava
        </a>
        <button className="btn btn--ghost demo-btn" onClick={onDemo}>
          Try it with sample data
        </button>
        <p className="login-fineprint">
          Read-only access. Your activities are stored only to make the dashboard fast, and you can delete them at any time.
        </p>
      </div>
    </main>
  );
}
