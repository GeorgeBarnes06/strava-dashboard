# Run Performance Analyzer (Strava Dashboard)

A full-stack web app that connects to your **Strava** account and lets you compare your runs at the same distance (5K, 10K, half marathon, or any custom distance) to see how your pace and heart rate change over time.

Built with **React**, an **Express** API and **MongoDB Atlas**, using the **Strava API** with OAuth 2.0.

---

## Features

- **Sign in with Strava** (OAuth 2.0 authorisation-code flow, `activity:read_all` scope)
- **Distance-based comparison:** pick a preset (5K, 10K, 15K, Half, Marathon) or enter a custom distance. Runs within a tolerance window around that distance are pulled out and ranked by pace.
- **Performance analytics** for the selected distance:
  - total runs, average pace, average heart rate, best time
  - change in pace between your earlier and later efforts
- **Trend charts:** pace, average heart rate and distance over time, drawn as custom SVG charts with no charting library
- **Activity cards** with distance, time, pace, heart rate and date. Your fastest run gets a *Best Time* badge, and each card links to the activity on Strava.
- **MongoDB caching:** activities are saved to MongoDB Atlas so later logins load instantly from the database rather than paging through the Strava API. A *Refresh from Strava* button pulls in new runs.
- **Pagination:** fetches 200 activities per request, with *Load More* for longer histories

---

## Architecture

```mermaid
flowchart LR
    B[React app :3000] -->|OAuth redirect| S[Strava OAuth]
    S -->|auth code| B
    B -->|exchange code for token| S
    B -->|GET /athlete/activities| SA[Strava API v3]
    B -->|POST /api/activities/save| E[Express API :5000]
    B -->|GET /api/activities/:athleteId/all| E
    E <--> M[(MongoDB Atlas<br/>StravaData db)]
```

- **Frontend (`src/`):** React 19 with hooks for state; Axios for HTTP; distance filtering and statistics computed client-side
- **Backend (`backend/server.js`):** Express 5 REST API
  - `POST /api/activities/save` bulk-**upserts** activities (keyed on Strava ID) into a per-athlete collection (`user_<athleteId>`), so re-syncing never creates duplicates
  - `GET /api/activities/:athleteId/all` returns all cached runs, newest first
- **Database:** MongoDB Atlas via the official Node.js driver

| Layer | Tech |
|---|---|
| Frontend | React, JavaScript, CSS, Axios |
| Backend | Node.js, Express, CORS, dotenv |
| Database | MongoDB Atlas |
| External API | Strava API v3 (OAuth 2.0) |

---

## Getting started

### Prerequisites
- Node.js 18+
- A [Strava API application](https://www.strava.com/settings/api) with *Authorization Callback Domain* set to `localhost`
- A MongoDB Atlas cluster (the free tier is enough) and its connection string

### Setup
```bash
git clone https://github.com/GeorgeBarnes06/strava-dashboard.git
cd strava-dashboard
npm install
```

Create a `.env` file in the project root:
```env
REACT_APP_STRAVA_CLIENT_ID=your-client-id
REACT_APP_STRAVA_CLIENT_SECRET=your-client-secret
ATLAS_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/
```

### Run
```bash
# terminal 1: API on http://localhost:5000
cd backend
node server.js

# terminal 2: React app on http://localhost:3000
npm start
```

Open http://localhost:3000, click **Connect with Strava**, authorise the app, then choose a distance to compare.

---

## Project structure
```
backend/
  server.js     Express API + MongoDB connection
public/         Static assets
src/
  App.js        OAuth flow, data fetching, filtering, stats, charts, UI
  App.css       Styling
```

---

## Roadmap
- [ ] Move the OAuth token exchange to the Express backend so the client secret never reaches the browser
- [ ] Store and refresh tokens server-side so users stay signed in
- [ ] Route maps for each run using the activity polyline and Leaflet (dependencies already installed)
- [ ] Split `App.js` into smaller components
- [ ] Deploy (e.g. Vercel + Render) with environment-based URLs instead of hard-coded `localhost`
