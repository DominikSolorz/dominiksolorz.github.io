// Zmieniaj wersję tylko wtedy, gdy aktualizujemy powłokę aplikacji.
// Dzięki temu zainstalowany panel nie otworzy przestarzałego index.html.
const CACHE = "kamera-domowa-shell-v306";
const SHELL = ["./desktop-update-overlay.mjs?v=5","./desktop-update-presentation.mjs?v=1", "./desktop-auth-return.js?v=1", "./desktop-oauth.mjs?v=1", "./desktop-auth.html", "./panel-entry.mjs?v=6", "./", "./index.html", "./panel.html", "./public-entry.js?v=10", "./style.css?v=185", "./workspace-ui.css?v=13", "./panel.css?v=56", "./workspace-panels.mjs?v=7", "./account-ui.mjs?v=5", "./auth.js?v=20","./neon-web-account.mjs?v=2", "./recent-accounts.mjs?v=1", "./account-security.mjs?v=1", "./access.js?v=24", "./lock.js?v=26", "./app.js?v=306&pin=24&monitor=3&archive=1&control=2&locale=3&gallery=1&account=1", "./core/reconnecting-channel.mjs?v=2", "./zoom.js?v=17", "./audio-profile.mjs?v=2", "./audio-cleaner.mjs?v=1", "./noise-gate.worklet.js?v=1", "./diskstore.js?v=12", "./close-recording-fragment.mjs?v=1", "./local-retention.mjs?v=1", "./dvr-ui.js?v=122", "./core/dvr-navigation.mjs?v=1", "./remote-folder-ui.mjs", "./communication/folder-channel.mjs", "./communication/folder-readiness.mjs", "./desktop.js?v=87", "./desktop-locale.mjs?v=1", "./desktop-locale-en.mjs?v=1", "./home-dashboard.mjs?v=3", "./camera-workspace.mjs?v=4", "./core/camera-catalog.mjs?v=2", "./core/camera-sources.mjs?v=2", "./mobile.js?v=75", "./mobile-ui-language.mjs?v=1", "./mobile-tools-language.mjs?v=1","./mobile-detail-language.mjs?v=1", "./mobile-map.mjs?v=9", "./location-history.mjs?v=1", "./mobile-camera-frame.mjs?v=1", "./mobile-camera-status.mjs?v=1", "./picture-in-picture.mjs?v=1", "./core/store.mjs", "./core/router.mjs", "./core/peer-diagnostics.mjs", "./communication/commands.mjs", "./auth-experience.mjs?v=3", "./panel-guide.mjs?v=7","./panel-book-preferences.mjs?v=2", "./panel-book-preferences.mjs?v=2", "./manifest.webmanifest?v=4", "./icons/kamera-192.svg", "./icons/apple-touch-icon.png", "./icons/kamera-512.svg", "./vendor/supabase.js?v=2.117.2"];

SHELL.push("./dokumenty.html", "./instrukcja.html", "./zasady-korzystania.html", "./polityka-prywatnosci.html", "./rodo.html", "./regulamin.html", "./legal-premium.css?v=23", "./recording-storage.mjs?v=1", "./recstore.js?v=78", "./camera-fit.mjs?v=1", "./recording-init.mjs?v=1", "./ui-icons.mjs?v=1", "./assets/ds-shield.svg", "./gallery-viewer.mjs?v=2", "./gallery-catalog.mjs?v=2", "./core/view-memory.mjs?v=1", "./recording-view-state.mjs?v=2", "./recording-time.mjs?v=1", "./recording-actions.mjs?v=2", "./native-drive-ui.mjs?v=2", "./remote-unlock-crypto.mjs?v=1", "./remote-unlock-protocol.mjs?v=2", "./remote-unlock-device-store.mjs?v=1", "./remote-unlock-host.mjs?v=2", "./remote-unlock-phone.mjs?v=2", "./core/client-layout.js?v=3", "./core/web-updates.mjs?v=3", "./core/update-navigation.mjs?v=1", "./communication/agent-telemetry.mjs?v=2", "./communication/native-agent-client.mjs");
// Reklamowy obraz startowy dostępny także w zainstalowanej PWA.
SHELL.push("./assets/hs-logo.webp");
SHELL.push("./recproto.js?v=37", "./core/live-rewind.mjs?v=3", "./live-rewind-ui.mjs?v=4");
// Trzy lekkie banery otwarcia mobilnego oraz ich kod: dostepne rowniez w PWA.
// Publiczne arkusze strony startowej także są częścią pamięci offline.
SHELL.push("./marketing-book.mjs?v=9", "./spis-podstron.html", "./document-book.mjs?v=21", "./language-picker.mjs?v=8", "./welcome-translations.mjs?v=1");
SHELL.push("./marketing.css?v=21", "./marketing-motion.css?v=10", "./marketing-motion.mjs?v=4", "./marketing-navigation.css?v=5", "./marketing-navigation.mjs?v=2", "./marketing-gallery.css?v=5", "./marketing-gallery.mjs?v=2", "./marketing-start.css?v=4", "./marketing-start.mjs?v=2", "./marketing-auto-update.css?v=3", "./marketing-auto-update.mjs?v=6", "./marketing-contact.js?v=9", "./tech-theme.css?v=10");
// Wygląd i kod pobierane z sieci z pominięciem pamięci HTTP przeglądarki,
// żeby nowy service worker nie zapisał do pamięci offline starej kopii pliku.
const FRESH_ASSET = /\.(?:css|m?js|webmanifest)$/;
const NETWORK_WAIT_MS = 4000;
// The public welcome page is safe to show from its own cache during a slow request.
const WELCOME_WAIT_MS = 1600;
const SHELL_STATE = "./__hs-shell-parts-v1";
const SHELL_INSTALL_TIMEOUT_MS = 14000;

// A bad document or image must not make the entire static application fail.
// Keep a bounded number of independent writes, each from the network.
async function installShell() {
  const cache = await caches.open(CACHE);
  await cache.delete(SHELL_STATE);
  const files = [...new Set(["./index.html","./panel.html","./spis-podstron.html",...SHELL])];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SHELL_INSTALL_TIMEOUT_MS);
  const panelFiles = files.filter(path => /^\.\/(?:panel(?:\.html|\.css|-(?:entry|guide)\.)|vendor\/supabase\.js|auth(?:-experience)?\.m?js|app\.js|access\.js|lock\.js|core\/client-layout\.js|neon-web-account\.mjs)/.test(path));
  const independentFiles = files.filter(path => !panelFiles.includes(path));
  const request = path => new Request(path,{cache:"reload",signal:controller.signal});
  let cursor = 0, saved = 0;
  try {
    // The panel entry and its first authentication modules must stay in
    // sync. Refresh them as one cohort, but never block public documents.
    const savePanel = cache.addAll(panelFiles.map(request)).then(() => { saved += panelFiles.length; }, () => {});
    const saveIndependent = Array.from({length: 8}, async () => {
      while (!controller.signal.aborted && cursor < independentFiles.length) {
        const path = independentFiles[cursor++];
        try {
          const key = request(path);
          const response = await fetch(key);
          if (!response.ok || response.status === 206) continue;
          await cache.put(key,response);
          saved++;
        } catch { /* Continue with the remaining independent assets. */ }
      }
    });
    await Promise.all([savePanel,...saveIndependent]);
  } finally { clearTimeout(timer); }
  if (!saved) throw Error("No usable HOME SECURITY shell asset");
  // A partial install must not purge an earlier usable release or its files.
  await cache.put(SHELL_STATE,new Response(saved === files.length ? "complete" : "partial")).catch(() => {});
}
self.addEventListener("install", event => {
  event.waitUntil(installShell().then(() => self.skipWaiting()));
});
// Usuwa z bieżącej pamięci arkusze i skrypty, których nie ma już na liście SHELL
// (stare wersje ?v= lub arkusze zastąpione przez panel.css). Obrazy i strony zostają.
async function pruneObsoleteAssets() {
  const cache = await caches.open(CACHE);
  const wanted = new Set(SHELL.map(path => new URL(path, self.location.href).href));
  for (const request of await cache.keys()) {
    const url = new URL(request.url);
    if (FRESH_ASSET.test(url.pathname) && !wanted.has(url.href)) await cache.delete(request);
  }
}
async function cleanAfterInstall() {
  const cache = await caches.open(CACHE);
  if (await (await cache.match(SHELL_STATE))?.text() !== "complete") return;
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith("kamera-domowa-shell-") && key !== CACHE).map(key => caches.delete(key)));
  await pruneObsoleteAssets();
}
self.addEventListener("activate", event => {
  event.waitUntil(cleanAfterInstall().catch(() => {}).then(() => self.clients.claim()));
});
// CSS/JS: najpierw sieć (zapytanie warunkowe, zwykle 304); bez sieci albo przy odpowiedzi
// dłuższej niż NETWORK_WAIT_MS — kopia offline. Nowa treść pliku jest widoczna po publikacji.
async function networkFirstAsset(request) {
  const cache = await caches.open(CACHE);
  const network = fetch(request, {cache: "no-cache"}).then(response => {
    if (response.ok) cache.put(request, response.clone()).catch(() => {});
    return response;
  });
  const cached = await cache.match(request);
  if (!cached) return network;
  const fallback = network.then(response => response.ok ? response : cached, () => cached);
  return Promise.race([fallback, new Promise(resolve => setTimeout(() => resolve(cached), NETWORK_WAIT_MS))]);
}
self.addEventListener("message", event => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  // Release metadata must never be frozen by the offline asset cache.
  if (/\/(?:desktop-update|version)\.json$/.test(url.pathname)) {
    event.respondWith(fetch(event.request, {cache: 'no-store'}));
    return;
  }
  if (event.request.mode === "navigate") {
    const panelPath = new URL("./", self.location.href).pathname;
    const homeNavigation = url.pathname === panelPath || url.pathname === panelPath + "index.html";
    const panelNavigation = url.pathname === panelPath + "panel.html";
    const pageKey = panelNavigation ? "./panel.html" : homeNavigation ? "./index.html" : url.origin + url.pathname;
    // A user-requested upgrade must not reuse the browser's old HTML cache.
    // Ordinary navigation stays network-first and revalidates the browser HTTP cache.
    const upgradeNavigation = url.searchParams.has('hs_release');
    const navigationRequest = upgradeNavigation
      ? fetch(event.request, {cache: 'no-store'})
      : fetch(event.request, {cache: 'no-cache'});
    const received = navigationRequest.then(response => {
      // Return the network stream to the browser immediately. Writing a clone
      // to storage in the background must not hold back the first paint.
      const copy = response.ok && response.headers.get("content-type")?.includes("text/html") ? response.clone() : null;
      const saved = copy ? caches.open(CACHE).then(cache => cache.put(pageKey, copy)).catch(() => {}) : Promise.resolve();
      return {response, saved};
    });
    event.waitUntil(received.then(({saved}) => saved, () => {}));
    const safeWelcome = homeNavigation && !upgradeNavigation &&
      [...url.searchParams.keys()].every(key => ["lang", "ui", "wydanie"].includes(key));
    let timer;
    const fallback = safeWelcome ? new Promise(resolve => {
      timer = setTimeout(async () => {
        try {
          const cached = await caches.match(pageKey);
          if (cached) resolve(cached);
        } catch { /* No usable cache: keep waiting for the actual network response. */ }
      }, WELCOME_WAIT_MS);
    }) : null;
    const staticPublicDoc = !panelNavigation && !upgradeNavigation &&
      url.pathname.startsWith(panelPath) && (homeNavigation || url.pathname.endsWith(".html")) &&
      [...url.searchParams.keys()].every(key => ["lang","ui","wydanie"].includes(key));
    const online = received.then(async ({response}) => {
      // A genuine removal (404/410), account callback, panel or explicit
      // update must not be presented as a fresh cached navigation.
      if (staticPublicDoc && [502,503,504].includes(response.status)) {
        try {
          const lastPage = await caches.match(pageKey);
          if (lastPage) return lastPage;
        } catch { /* The original error response remains available. */ }
      }
      return response;
    }).catch(async () => {
      // Explicit update and account flows keep their existing network and permission rules.
      if (upgradeNavigation) return new Response('Aktualizacja wymaga połączenia z internetem. Spróbuj ponownie.', {status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}});
      let cached;
      try { cached = await caches.match(pageKey); } catch { /* Fall back to an honest offline page. */ }
      if (cached) return cached;
      return new Response('<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Brak połączenia — HOME SECURITY</title><h1>Ta strona nie jest dostępna offline</h1><p>Sprawdź połączenie i spróbuj ponownie. Możesz też otworzyć inną podstronę.</p><p><a href="/kamera/">Strona główna</a> · <a href="/kamera/spis-podstron.html">Spis podstron</a></p></html>',{status:503,headers:{"Content-Type":"text/html; charset=utf-8"}});
    });
    event.respondWith(fallback ? Promise.race([online,fallback]).finally(() => clearTimeout(timer)) : online);
    return;
  }
  if (url.pathname.includes("/kamera/") && FRESH_ASSET.test(url.pathname)) {
    event.respondWith(networkFirstAsset(event.request));
    return;
  }
  event.respondWith(caches.match(event.request).then(hit => hit || fetch(event.request).then(response => { if (response.ok && url.pathname.includes("/kamera/")) { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(event.request, copy)); } return response; })));
});
