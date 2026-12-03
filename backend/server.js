import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { MongoClient } from 'mongodb';
import {
  authorizeUrl,
  exchangeCode,
  refreshAccessToken,
  tokenNeedsRefresh,
  fetchActivityPage,
  fetchActivityDetail,
  mapBestEfforts,
  nearRateLimit,
  isRun,
  mapActivity,
  mapAthlete,
  PAGE_SIZE,
  MAX_PAGES_PER_SYNC,
  StravaError,
} from './lib/strava.js';
import {
  SESSION_COOKIE,
  STATE_COOKIE,
  SESSION_TTL_DAYS,
  randomToken,
  hashToken,
  parseCookies,
  cookieOptions,
} from './lib/session.js';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const config = {
  // Old REACT_APP_* names still work so an existing .env keeps running.
  clientId: process.env.STRAVA_CLIENT_ID || process.env.REACT_APP_STRAVA_CLIENT_ID,
  clientSecret: process.env.STRAVA_CLIENT_SECRET || process.env.REACT_APP_STRAVA_CLIENT_SECRET,
  atlasUri: process.env.ATLAS_URI,
  appUrl: (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
  port: Number(process.env.PORT) || 5050,
  dbName: process.env.DB_NAME || 'StravaData',
  production: process.env.NODE_ENV === 'production',
};

const required = { clientId: 'STRAVA_CLIENT_ID', clientSecret: 'STRAVA_CLIENT_SECRET', atlasUri: 'ATLAS_URI' };
const missing = Object.entries(required)
  .filter(([key]) => !config[key])
  .map(([, name]) => name);
if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(', ')}.\nCopy .env.example to .env and fill it in.`);
  process.exit(1);
}

const secureCookies = config.appUrl.startsWith('https://');
const redirectUri = `${config.appUrl}/api/auth/callback`;
const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

const client = new MongoClient(config.atlasUri);
await client.connect();
const db = client.db(config.dbName);
const athletes = db.collection('athletes');
const activities = db.collection('activities');
const sessions = db.collection('sessions');

await Promise.all([
  athletes.createIndex({ athleteId: 1 }, { unique: true }),
  activities.createIndex({ athleteId: 1, stravaId: 1 }, { unique: true }),
  activities.createIndex({ athleteId: 1, startDate: -1 }),
  sessions.createIndex({ tokenHash: 1 }, { unique: true }),
  sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }), // Mongo deletes expired sessions
]);
console.log(`Connected to MongoDB (${config.dbName})`);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function publicAthlete(athlete) {
  return {
    id: athlete.athleteId,
    firstName: athlete.firstName,
    lastName: athlete.lastName,
    profileImage: athlete.profileImage,
    measurementPreference: athlete.measurementPreference,
    lastSyncedAt: athlete.lastSyncedAt || null,
  };
}

// Shape sent to the browser. The route polyline is left out of list responses
// to keep them small; the client asks for it per activity.
function publicActivity(doc) {
  return {
    id: doc.stravaId,
    name: doc.name,
    sportType: doc.sportType,
    distance: doc.distance,
    movingTime: doc.movingTime,
    elapsedTime: doc.elapsedTime,
    elevationGain: doc.elevationGain,
    averageHeartrate: doc.averageHeartrate,
    maxHeartrate: doc.maxHeartrate,
    averageCadence: doc.averageCadence,
    isRace: doc.isRace,
    startDate: doc.startDate,
    hasRoute: Boolean(doc.summaryPolyline),
    bestEfforts: doc.bestEfforts || null,
    effortsChecked: Boolean(doc.bestEffortsFetchedAt),
  };
}

async function getValidAccessToken(athlete) {
  if (!tokenNeedsRefresh(athlete.tokens?.expiresAt)) return athlete.tokens.accessToken;

  const data = await refreshAccessToken({
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    refreshToken: athlete.tokens.refreshToken,
  });
  const tokens = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: data.expires_at,
  };
  await athletes.updateOne({ athleteId: athlete.athleteId }, { $set: { tokens } });
  return tokens.accessToken;
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // correct protocol/IP behind Render, Fly, etc.
app.use(express.json({ limit: '100kb' }));

app.use((req, _res, next) => {
  req.cookies = parseCookies(req.headers.cookie);
  next();
});

// Resolve the session cookie to an athlete; 401 if there isn't one.
async function requireAuth(req, res, next) {
  const token = req.cookies[SESSION_COOKIE];
  if (!token) return res.status(401).json({ error: 'Not signed in' });

  const session = await sessions.findOne({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } });
  if (!session) {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    return res.status(401).json({ error: 'Session expired' });
  }

  const athlete = await athletes.findOne({ athleteId: session.athleteId });
  if (!athlete) return res.status(401).json({ error: 'Account not found' });

  req.athlete = athlete;
  req.sessionTokenHash = session.tokenHash;
  next();
}

// --- Auth ------------------------------------------------------------------

app.get('/api/auth/strava', (_req, res) => {
  const state = randomToken(16);
  res.cookie(STATE_COOKIE, state, cookieOptions({ secure: secureCookies, maxAgeMs: 10 * 60 * 1000 }));
  res.redirect(authorizeUrl({ clientId: config.clientId, redirectUri, state }));
});

app.get('/api/auth/callback', async (req, res) => {
  const { code, state, error, scope = '' } = req.query;
  const expectedState = req.cookies[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE, { path: '/' });

  const fail = (reason) => res.redirect(`${config.appUrl}/?auth_error=${encodeURIComponent(reason)}`);

  if (error) return fail('access_denied');
  if (!code || !state || state !== expectedState) return fail('invalid_state');
  if (!String(scope).includes('activity:read')) return fail('missing_scope');

  try {
    const data = await exchangeCode({ clientId: config.clientId, clientSecret: config.clientSecret, code });
    const athlete = mapAthlete(data.athlete);

    await athletes.updateOne(
      { athleteId: athlete.athleteId },
      {
        $set: {
          ...athlete,
          tokens: {
            accessToken: data.access_token,
            refreshToken: data.refresh_token,
            expiresAt: data.expires_at,
          },
          updatedAt: new Date(),
        },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true }
    );

    const sessionToken = randomToken();
    await sessions.insertOne({
      tokenHash: hashToken(sessionToken),
      athleteId: athlete.athleteId,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    });

    res.cookie(SESSION_COOKIE, sessionToken, cookieOptions({ secure: secureCookies, maxAgeMs: SESSION_TTL_MS }));
    res.redirect(`${config.appUrl}/`);
  } catch (err) {
    console.error('OAuth callback failed:', err);
    fail('token_exchange_failed');
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const token = req.cookies[SESSION_COOKIE];
  if (token) await sessions.deleteOne({ tokenHash: hashToken(token) });
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.status(204).end();
});

// --- Athlete ---------------------------------------------------------------

app.get('/api/me', requireAuth, (req, res) => {
  res.json(publicAthlete(req.athlete));
});

// Disconnect: revoke the app's Strava access and delete everything stored for this athlete.
app.delete('/api/me', requireAuth, async (req, res) => {
  const { athleteId } = req.athlete;
  try {
    const accessToken = await getValidAccessToken(req.athlete);
    await fetch('https://www.strava.com/oauth/deauthorize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch (err) {
    console.warn('Strava deauthorize failed (continuing with local delete):', err.message);
  }
  await Promise.all([
    activities.deleteMany({ athleteId }),
    sessions.deleteMany({ athleteId }),
    athletes.deleteOne({ athleteId }),
  ]);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.status(204).end();
});

// --- Activities ------------------------------------------------------------

app.get('/api/activities', requireAuth, async (req, res) => {
  const docs = await activities
    .find({ athleteId: req.athlete.athleteId }, { projection: { summaryPolyline: 0 } })
    .sort({ startDate: -1 })
    .toArray();
  res.json(docs.map(publicActivity));
});

app.get('/api/activities/:id/route', requireAuth, async (req, res) => {
  const stravaId = Number(req.params.id);
  if (!Number.isSafeInteger(stravaId)) return res.status(400).json({ error: 'Invalid activity id' });

  const doc = await activities.findOne(
    { athleteId: req.athlete.athleteId, stravaId },
    { projection: { summaryPolyline: 1 } }
  );
  if (!doc) return res.status(404).json({ error: 'Activity not found' });
  res.json({ polyline: doc.summaryPolyline });
});

// Pull activities newer than the latest one we have. With `after`, Strava returns
// activities oldest-first, so a sync that stops at the page cap resumes cleanly
// on the next call.
app.post('/api/activities/sync', requireAuth, async (req, res) => {
  const { athleteId } = req.athlete;
  const accessToken = await getValidAccessToken(req.athlete);

  const latest = await activities.findOne({ athleteId }, { sort: { startDate: -1 }, projection: { startDate: 1 } });
  const after = latest ? Math.floor(latest.startDate.getTime() / 1000) : 0;

  let page = 1;
  let fetched = 0;
  let saved = 0;
  let hasMore = false;

  while (page <= MAX_PAGES_PER_SYNC) {
    const batch = await fetchActivityPage({ accessToken, page, after });
    fetched += batch.length;

    const runs = batch.filter(isRun);
    if (runs.length) {
      const result = await activities.bulkWrite(
        runs.map((activity) => {
          const doc = mapActivity(activity, athleteId);
          return {
            updateOne: {
              filter: { athleteId, stravaId: doc.stravaId },
              update: { $set: { ...doc, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
              upsert: true,
            },
          };
        }),
        { ordered: false }
      );
      saved += result.upsertedCount;
    }

    if (batch.length < PAGE_SIZE) break;
    page += 1;
    hasMore = page > MAX_PAGES_PER_SYNC;
  }

  const efforts = hasMore ? { checked: 0, rateLimited: false } : await backfillBestEfforts(athleteId, accessToken);
  const effortsPending = await activities.countDocuments({ athleteId, bestEffortsFetchedAt: null });

  const lastSyncedAt = new Date();
  await athletes.updateOne({ athleteId }, { $set: { lastSyncedAt } });
  res.json({
    fetched,
    saved,
    hasMore,
    lastSyncedAt,
    effortsChecked: efforts.checked,
    effortsPending,
    rateLimited: efforts.rateLimited,
  });
});

// Best efforts (fastest 1 mile / 5K / 10K / ... inside each run) only come from the
// per-activity endpoint, so they cost one request per run. Fetch a batch per sync,
// fastest runs first (that's where PBs are), and stop well before Strava's rate limit.
// Later syncs pick up where this one stopped.
const EFFORTS_PER_SYNC = 80;

async function backfillBestEfforts(athleteId, accessToken) {
  const candidates = await activities
    .aggregate([
      { $match: { athleteId, bestEffortsFetchedAt: null } },
      { $addFields: { speed: { $cond: [{ $gt: ['$movingTime', 0] }, { $divide: ['$distance', '$movingTime'] }, 0] } } },
      { $sort: { speed: -1 } },
      { $limit: EFFORTS_PER_SYNC },
      { $project: { stravaId: 1 } },
    ])
    .toArray();

  let checked = 0;
  for (const { stravaId } of candidates) {
    const result = await fetchActivityDetail({ accessToken, id: stravaId });
    if (result.rateLimited) return { checked, rateLimited: true };

    await activities.updateOne(
      { athleteId, stravaId },
      { $set: { bestEfforts: result.activity ? mapBestEfforts(result.activity) : {}, bestEffortsFetchedAt: new Date() } }
    );
    checked += 1;

    if (nearRateLimit(result.rate)) return { checked, rateLimited: true };
  }
  return { checked, rateLimited: false };
}

// --- Production: serve the built frontend ------------------------------------

if (config.production) {
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// Express 5 forwards rejected promises from async handlers here.
app.use((err, _req, res, _next) => {
  if (err instanceof StravaError) {
    const status = err.status === 401 ? 401 : err.status === 429 ? 429 : 502;
    return res.status(status).json({ error: err.message });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});

const server = app.listen(config.port, () => {
  console.log(`API listening on http://localhost:${config.port}`);
});

async function shutdown() {
  server.close();
  await client.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
