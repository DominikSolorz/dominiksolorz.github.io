// Loading policy only. Authentication, PIN and camera permissions remain in their existing modules.
export function needsPanelRuntime({ search = '', hash = '', native = false, pendingEntry = false } = {}) {
  const params = new URLSearchParams(search);
  const callback = new URLSearchParams(hash.replace(/^#/, ''));
  return native || pendingEntry || params.has('auth') || params.has('code') ||
    params.get('panel') === 'owner' || params.get('panel') === 'wlasciciel' ||
    /^cam-[a-f0-9]{32}$/.test(params.get('odbiorca') || '') || hash === '#nadaj' ||
    callback.has('access_token') || callback.has('error') || callback.get('type') === 'recovery';
}

if (typeof document !== 'undefined' && !window.__hsDesktopOAuthReturning) {
  let started = false;
  const showFailure = () => {
    const box = document.getElementById('bootError');
    if (!box || box.dataset?.kind === "neon-unavailable") return;
    box.hidden = false;
    box.textContent = 'Nie udało się pobrać panelu. Sprawdź połączenie i odśwież stronę.';
  };
  const loadStyle = source => new Promise((resolve, reject) => {
    const link = source.cloneNode(true);
    link.onload = resolve;
    link.onerror = reject;
    document.head.append(link);
  });
  const loadScript = source => new Promise((resolve, reject) => {
    // Scripts cloned directly from a template are inert: create fresh script nodes.
    const script = document.createElement('script');
    for (const attribute of source.attributes) script.setAttribute(attribute.name, attribute.value);
    script.onload = resolve;
    script.onerror = reject;
    document.body.append(script);
  });
  const start = async () => {
    if (started) return;
    started = true;
    window.__panelRuntimeStarted = true;
    window.dispatchEvent(new Event('hs-panel-runtime-started'));
    try {
      const styles = document.getElementById('panelStyles');
      const runtime = document.getElementById('panelRuntime');
      const scripts = [...runtime.content.querySelectorAll('script')];
      const readyStyles = Promise.all([...styles.content.querySelectorAll('link')].map(loadStyle));
      // Styles and the vendor do not depend on one another. Keep the vendor
      // order and wait for both before any account module evaluates.
      const readyClassic = (async () => {
        for (const script of scripts.filter(script => script.type !== 'module')) await loadScript(script);
      })();
      await Promise.all([readyStyles, readyClassic]);
      document.documentElement.classList.remove('publicLanding');
      // app.js waits at its secure entry gate. Do not await it before mounting device UI.
      for (const script of scripts.filter(script => script.type === 'module')) loadScript(script).catch(showFailure);
    } catch { showFailure(); }
  };
  window.addEventListener('hs-auth-request', () => {
    if (started) return; // Once loaded, auth.js owns this event.
    start();
    window.__authReady.then(() => window.__showAccount?.());
  });
  let pendingEntry = false;
  try { pendingEntry = !!sessionStorage.getItem('hs-device-entry-v1'); } catch { /* private mode */ }
  // Loading an owner link must not release app.js's account gate. auth.js opens
  // it only after verifying the account, profile/consent and PIN setup. Otherwise
  // a signed-out reload throws in __ensureAccountReady and kills startup even
  // when the user subsequently signs in successfully.
  if (needsPanelRuntime({ search: location.search, hash: location.hash,
    native: location.pathname.endsWith('/panel.html') || window.__HOME_SECURITY_DESKTOP__ === true || !!window.chrome?.webview, pendingEntry })) start();
}
