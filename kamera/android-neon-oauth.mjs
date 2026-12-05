import { validNeonAuthorizeUrl } from './desktop-oauth.mjs?v=3';

const origin = 'https://dominiksolorz.github.io';
const returnPath = '/kamera/android-neon-return.html';
const service = 'https://ep-super-water-bh3zxt4a.neonauth.c-10.eu-central-1.aws.neon.tech/homesecurity/auth/sign-in/social';
const bridgeKey = 'HomeSecurityAndroidOAuth';
const deadline = 180000;
const token = /^[A-Za-z0-9._~-]{8,2048}$/;
const statePattern = /^[a-f0-9]{64}$/;

export const isAndroidNative = userAgent => /\bHomeSecurityNative\/\S+ Android\b/.test(userAgent);
export function androidOAuthBridge(value = globalThis[bridgeKey]) {
  return typeof value?.postMessage === 'function' && typeof value?.addEventListener === 'function' &&
    typeof value?.removeEventListener === 'function' ? value : null;
}

function requestResult({ bridge, state, signal }) {
  let cancel;
  const result = new Promise((resolve, reject) => {
    const handle = event => {
      let data;
      try { data = JSON.parse(event.data); } catch { return; }
      if (!data || data.type !== 'result' || data.state !== state) return;
      clean();
      if (typeof data.verifier !== 'string' || !token.test(data.verifier)) {
        reject(new Error('Nie udało się potwierdzić powrotu do aplikacji. Zacznij logowanie ponownie.'));
      } else resolve(data.verifier);
    };
    const clean = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      bridge.removeEventListener('message', handle);
    };
    cancel = () => {
      clean();
      try { bridge.postMessage(JSON.stringify({ type: 'cancel', state })); } catch {}
      reject(new Error('Logowanie Google nie zostało zakończone.'));
    };
    const timer = setTimeout(cancel, deadline);
    signal?.addEventListener('abort', cancel, { once: true });
    bridge.addEventListener('message', handle);
  });
  return { result, cancel };
}

export async function beginAndroidNeonAuthorization({
  signal, bridge = androidOAuthBridge(), fetchRequest = fetch,
  random = result => crypto.getRandomValues(result), here = globalThis.location,
} = {}) {
  if (!bridge || signal?.aborted || here?.origin !== origin || here.pathname !== '/kamera/panel.html')
    throw new Error('Zacznij logowanie w zaufanej aplikacji HOME SECURITY.');
  const state = Array.from(random(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
  if (!statePattern.test(state)) throw new Error('Nie udało się rozpocząć logowania.');
  const callbackURL = new URL(returnPath, origin);
  callbackURL.searchParams.set('state', state);

  // The initiating WebView holds the server challenge and is the only context
  // allowed to redeem the verifier. Credentials never cross the Android bridge.
  const response = await fetchRequest(service, {
    method: 'POST', credentials: 'include', redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider: 'google', callbackURL: callbackURL.href, disableRedirect: true }),
    signal,
  });
  if (!response.ok || signal?.aborted) throw new Error('Nie udało się rozpocząć logowania Google w Neon.');
  const data = await response.json();
  if (!validNeonAuthorizeUrl(data?.url) || signal?.aborted) throw new Error('Nie potwierdzono bezpiecznego adresu logowania.');
  const pending = requestResult({ bridge, state, signal });
  try { bridge.postMessage(JSON.stringify({ type: 'open', state, url: data.url })); }
  catch { pending.cancel(); }
  return pending.result;
}
