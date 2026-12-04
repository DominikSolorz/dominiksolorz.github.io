import { createNeonWebAccountClient } from './neon-web-account.mjs';

const key = 'hs-desktop-neon-oauth';
const callbackPath = '/kamera/desktop-neon-auth.html';
const verifierKey = 'neon_auth_session_verifier';

export function validDesktopNeonRoute(value) {
  return value && /^[A-Za-z0-9_-]{43}$/.test(value.nonce || '')
    && Number.isInteger(value.port) && value.port >= 1024 && value.port <= 65535;
}

export function desktopNeonReturn(search, handoff, now = Date.now()) {
  if (!validDesktopNeonRoute(handoff) || !Number.isFinite(handoff.at)
      || now < handoff.at || now - handoff.at > 180000) return null;
  const query = new URLSearchParams(search);
  const verifier = query.get(verifierKey);
  const validVerifier = query.getAll(verifierKey).length === 1
    && /^[A-Za-z0-9._~-]{8,2048}$/.test(verifier || '');
  const failed = !query.has(verifierKey) && query.has('error');
  if (!validVerifier && !failed) return null;
  const target = new URL('http://127.0.0.1:' + handoff.port + '/oauth/callback');
  target.searchParams.set('state', handoff.nonce);
  if (failed) target.searchParams.set('error', 'cancelled');
  else target.searchParams.set('code', verifier);
  return target.href;
}

async function start() {
  const status = document.getElementById('desktopNeonStatus');
  if (!status || location.pathname !== callbackPath) return;
  const query = new URLSearchParams(location.search);
  if (query.get('return') === '1') {
    const handoff = JSON.parse(sessionStorage.getItem(key) || 'null');
    sessionStorage.removeItem(key);
    const target = desktopNeonReturn(location.search, handoff);
    if (!target) throw new Error('Invalid callback');
    location.replace(target);
    return;
  }
  const raw = location.hash.slice(1);
  if (!/^[A-Za-z0-9_-]{1,512}$/.test(raw)) throw new Error('Missing handoff');
  const handoff = JSON.parse(atob(raw.replace(/-/g, '+').replace(/_/g, '/')));
  if (!validDesktopNeonRoute(handoff)) throw new Error('Invalid handoff');
  sessionStorage.setItem(key, JSON.stringify({ nonce: handoff.nonce, port: handoff.port, at: Date.now() }));
  history.replaceState(null, '', callbackPath);
  const client = await createNeonWebAccountClient();
  const result = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: new URL(callbackPath + '?return=1', location.origin).href },
  });
  if (result.error) throw result.error;
}

if (typeof document !== 'undefined') {
  start().catch(() => {
    const status = document.getElementById('desktopNeonStatus');
    if (status) status.textContent = 'Nie udało się dokończyć logowania. Wróć do HOME SECURITY i spróbuj ponownie.';
  });
}
