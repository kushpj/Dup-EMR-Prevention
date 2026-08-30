const crypto = require('crypto');

const DEFAULT_TTL_MS = 15 * 60 * 1000; // long enough for Twilio to fetch the MMS attachment, short otherwise

// Falls back to a per-process random secret so the zero-config demo still
// works (signed links just won't verify across a restart or a second
// instance). Set PHOTO_URL_SECRET explicitly for any real deployment,
// especially one running more than one instance behind a load balancer.
const SECRET = process.env.PHOTO_URL_SECRET || crypto.randomBytes(32).toString('hex');

function sign(resourceId, expiresAt) {
  return crypto.createHmac('sha256', SECRET).update(`${resourceId}.${expiresAt}`).digest('base64url');
}

/**
 * Builds a time-limited, tamper-evident path for fetching one submitted
 * photo — closes the gap where `/submitted-photos/:id` was a bare public
 * route: anyone who obtained or guessed an appointment ID could otherwise
 * view that patient's photo indefinitely.
 */
function createSignedPath(resourceId, ttlMs = DEFAULT_TTL_MS) {
  const expiresAt = Date.now() + ttlMs;
  const signature = sign(resourceId, expiresAt);
  return `/submitted-photos/${resourceId}?expires=${expiresAt}&signature=${signature}`;
}

function verifySignedRequest(resourceId, expires, signature) {
  const expiresAt = Number(expires);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return false;
  if (typeof signature !== 'string' || signature.length === 0) return false;

  const expected = Buffer.from(sign(resourceId, expiresAt));
  const provided = Buffer.from(signature);
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(expected, provided);
}

module.exports = { createSignedPath, verifySignedRequest, DEFAULT_TTL_MS };
