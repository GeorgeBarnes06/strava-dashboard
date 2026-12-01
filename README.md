# Run Performance Analyzer (Strava Dashboard)

A full-stack web app that connects to your **Strava** account and answers one question: *am I actually getting faster?* Pick a distance (1 mile, 5K, 10K, half, marathon or any custom distance) and see every comparable run, your pace and heart-rate trends, your personal-best progression and a route map for each run.

Built with **React + Vite**, an **Express** API and **MongoDB Atlas**, using the **Strava API** with server-side OAuth 2.0.

> **No Strava account?** Click **Try it with sample data** on the sign-in screen (or open `/?demo`) to explore the dashboard with realistic generated runs.

---

## Features

- **Sign in with Strava.** The OAuth code exchange happens on the server, so the client secret never reaches the browser. Sessions use an httpOnly cookie, and access tokens refresh automatically, so you stay signed in for 30 days.
- **Distance comparison.** Choose a preset or a custom distance. Runs from −5% to +10% of the target are included, because GPS and cool-downs usually make runs slightly long.
  - **Best time**: the fastest pace projected onto the exact distance, so a 5.3 km "5K" is compared fairly with a 4.9 km one
  - **Pace trend**: a least-squares fit of pace over time, shown in s/km (or s/mi) per month
  - **Races only** toggle: compare races (from Strava's *Race* workout type) without your easy runs mixed in
- **Charts** (custom SVG, no chart library)
  - Pace over time with a *best-so-far* step line, PB markers and a trend line
  - Average heart rate over time
  - Weekly distance for the last 16 weeks
  - Hover or arrow-key tooltips; click a point to open that run
- **Run detail** with a Leaflet route map, heart rate, cadence, elevation and a link to Strava. The map code loads lazily, only when you open a run.
- **Sortable run table** for every view
- **km / mi units.** The default follows your Strava preference and can be switched at any time.
- **Period filter**: all time, 12 months, 6 months or 90 days
- **Incremental sync.** Only new activities are fetched from Strava. The page cap stays well inside Strava's rate limits, and the sync resumes where it left off on large histories.
- **Light and dark themes**, plus a responsive layout that works on mobile
- **Privacy**: *Disconnect & delete my data* revokes the app's Strava access and removes everything stored for you.

---

## Architecture

```mermaid
flowchart LR
    B[React app] -->|/api/*| E[Express API]
    E -->|OAuth code exchange + token refresh| S[Strava OAuth]
    E -->|GET /athlete/activities| SA[Strava API v3]
    E <--> M[(MongoDB Atlas)]
```

In development, Vite proxies `/api` to Express, so the browser only ever talks to one origin. In production, Express serves the built frontend as well.

### API

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/auth/strava` | Redirect to Strava (with a CSRF `state` cookie) |
| GET | `/api/auth/callback` | Exchange the code, store tokens, start a session |
| POST | `/api/auth/logout` | End the session |
| GET | `/api/me` | Current athlete |
| DELETE | `/api/me` | Revoke Strava access and delete all stored data |
| GET | `/api/activities` | Cached runs, newest first |
| POST | `/api/activities/sync` | Fetch new runs from Strava |
| GET | `/api/activities/:id/route` | Encoded route polyline for one run |

Every route except auth requires a session. Each athlete can only read their own data.

### Collections

- `athletes`: profile, unit preference, Strava tokens, last sync time
- `activities`: one document per run, unique on `(athleteId, stravaId)`
- `sessions`: SHA-256 hashes of session tokens, deleted automatically by a TTL index

---

## Getting started

### Prerequisites
- Node.js 22+
- A [Strava API application](https://www.strava.com/settings/api) with *Authorization Callback Domain* set to `localhost`
- A MongoDB Atlas cluster (the free tier is enough)

### Setup
```bash
git clone https://github.com/GeorgeBarnes06/strava-dashboard.git
cd strava-dashboard
npm install
cp .env.example .env   # then fill in your values
```

```env
STRAVA_CLIENT_ID=your-client-id
STRAVA_CLIENT_SECRET=your-client-secret
ATLAS_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/
APP_URL=http://localhost:5173
PORT=5000
```

### Run
```bash
npm run dev      # API on :5000 + Vite on :5173, both with reload on change
```
Open http://localhost:5173 and click **Connect with Strava**.

### Test and build
```bash
npm test         # Vitest unit tests (stats, units, scales, Strava mapping, cookies)
npm run build    # production build into dist/
npm start        # serve the API and built app from one Node process
```

---

## Deploying

The production build is a single Node process, so any Node host works (Render, Railway, Fly.io and others):

1. Build command `npm install && npm run build`; start command `npm start`.
2. Set `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `ATLAS_URI` and `APP_URL=https://your-app.example.com`. Cookies are marked `Secure` automatically when `APP_URL` is https.
3. In the Strava API settings, set *Authorization Callback Domain* to your domain.
4. In MongoDB Atlas, allow the host's outbound IPs.

---

## Project structure
```
backend/
  server.js            Express app: auth, sessions, sync, static hosting
  lib/strava.js        Strava API calls and data mapping
  lib/session.js       Cookie and session-token helpers
src/
  App.jsx              Session, sync and view state
  components/          Header, filters, stat tiles, charts, run table, run detail, map
  lib/stats.js         Distance windows, trends, PBs, weekly volume
  lib/units.js         km/mi conversion and formatting
  lib/scale.js         Chart scale and tick helpers
  lib/demo.js          Deterministic sample data for demo mode
  lib/api.js           Fetch wrapper for the API
```
