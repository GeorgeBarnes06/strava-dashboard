import crypto from 'node:crypto';

export const SESSION_COOKIE = 'sid';
export const STATE_COOKIE = 'oauth_state';
export const SESSION_TTL_DAYS = 30;

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

// Sessions are stored by hash so a database leak doesn't hand out live session IDs.
export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(part.slice(idx + 1).trim());
    } catch {
      // Ignore malformed cookie values instead of failing the request.
    }
  }
  return cookies;
}

export function cookieOptions({ secure, maxAgeMs }) {
  return {
    httpOnly: true,
    sameSite: 'lax', // must survive the top-level redirect back from Strava
    secure,
    path: '/',
    maxAge: maxAgeMs,
  };
}
