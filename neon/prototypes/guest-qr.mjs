// Server-only prototype. Not connected to any API, device or database.
import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';

const LIFETIME_MS = 15 * 60_000;
const SECRET = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/;
const SERIAL = /^[1-9][0-9]{0,18}$/;
const MAX_SERIAL = 9_223_372_036_854_775_807n;
const digest = value => createHash('sha256').update('hs-guest-qr:v1:').update(value).digest('hex');

function parseSerial(value) {
  const serial = typeof value === 'bigint' ? String(value) : value;
  if (typeof serial !== 'string' || !SERIAL.test(serial) || BigInt(serial) > MAX_SERIAL) {
    throw new TypeError('Expected a positive database sequence number');
  }
  return serial;
}

export function guestQrDigest(token) {
  if (typeof token !== 'string' || token.length > 69) return null;
  const [version, serial, secret, ...rest] = token.split('.');
  if (version !== 'v1' || rest.length || !SERIAL.test(serial ?? '') || !SECRET.test(secret ?? '')) return null;
  if (BigInt(serial) > MAX_SERIAL) return null;
  return {serial, digest: digest(token)};
}

export function matchesGuestQr(token, storedDigest) {
  if (typeof storedDigest !== 'string' || !/^[a-f0-9]{64}$/.test(storedDigest)) return false;
  const parsed = guestQrDigest(token);
  return Boolean(parsed && timingSafeEqual(Buffer.from(parsed.digest, 'hex'), Buffer.from(storedDigest, 'hex')));
}

// Dependencies must be run only after the backend authenticates and authorizes
// the owner. nextSerial: non-cycling server sequence; reserve: atomic INSERT
// that fails on a duplicate serial or digest. Do not send a QR before commit.
export async function issueGuestQr({nextSerial, reserve, now = Date.now, entropy = randomBytes}) {
  const serial = parseSerial(await nextSerial());
  const random = entropy(32);
  if (!Buffer.isBuffer(random) || random.length !== 32) throw new TypeError('Expected 32 random bytes');
  const token = 'v1.' + serial + '.' + random.toString('base64url');
  const createdMs = now();
  if (!Number.isSafeInteger(createdMs) || createdMs < 0 || !Number.isSafeInteger(createdMs + LIFETIME_MS)) {
    throw new TypeError('Invalid server clock');
  }
  const expiresAt = new Date(createdMs + LIFETIME_MS).toISOString();
  if (await reserve({serial, tokenDigest: digest(token), expiresAt}) !== true) {
    throw new Error('Invitation identifier was not durably reserved');
  }
  return {token, expiresAt};
}
