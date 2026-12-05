import {mountDesktopUpdateOverlay} from "./desktop-update-overlay.mjs?v=5";
import {desktopUpdatePresentation} from "./desktop-update-presentation.mjs?v=1";
import {iconMarkup} from "./ui-icons.mjs?v=1";
import {mountWindowsLocale, translateWindows, windowsLanguage} from "./desktop-locale.mjs?v=1";
// HOME SECURITY Desktop: nakładka robocza dla dużego ekranu.
// Używa tego samego silnika transmisji, zapisu i archiwum co index.html.
// Nie uruchamia kamery ani nie zmienia jej konfiguracji samodzielnie.
import { createRouter } from "./core/router.mjs";
import { createViewMemory } from './core/view-memory.mjs?v=1';
import { systemStore } from "./core/store.mjs";
import { operatorStatus } from "./core/operator-status.mjs?v=1";
import { mountCameraWorkspace } from './camera-workspace.mjs?v=4';
import { mountEventWorkspace, mountDiagnosticWorkspace, mirrorLivePreview, diagnosticCards } from "./workspace-panels.mjs?v=7";
import { mountLocationMap } from "./mobile-map.mjs?v=9";
import { ICONS, mountRecentEvents, mountLiveOverlay, systemStatus } from "./home-dashboard.mjs?v=3";
// „Łączenie…” mówi więcej: z czym się łączymy (pomysł z rundy Replit).
const clarifyConnectionText=()=>{const node=document.getElementById("placeholder");if(!node)return;const fix=()=>{if(node.textContent.trim()==="Łączenie…")node.textContent="Łączenie z komputerem z kamerą…";};const watch=new MutationObserver(fix);watch.observe(node,{childList:true,characterData:true,subtree:true});fix();window.addEventListener("pagehide",()=>watch.disconnect(),{once:true});};

function mountWindowsRecordingStrip({header, status, app, controls, badge, timer, start, stop}) {
  if (![header, status, app, controls, badge, timer, start, stop].every(Boolean)) return;
  const strip = document.createElement("div");
  strip.className = "desktopRecordingStrip";
  strip.innerHTML = '<span class="desktopRecordingClock" aria-label="Stan i czas nagrywania"><i aria-hidden="true"></i><span>REC</span><time>—</time></span><button type="button" class="desktopRecordingAction"></button>';
  const indicator = strip.querySelector(".desktopRecordingClock");
  const elapsed = strip.querySelector("time");
  const action = strip.querySelector("button");
  const allowed = () => !app.hidden && !controls.hidden && !document.body.classList.contains("accessPending");
  const running = () => !badge.hidden;
  function paint() {
    const active = running();
    strip.hidden = !allowed();
    strip.dataset.recording = String(active);
    const pending = start.disabled || stop.disabled;
    const value = active ? timer.textContent.trim() || "00:00:00" : "wył.";
    if(elapsed.textContent!==value)elapsed.textContent=value;
    action.setAttribute("aria-busy", String(pending));
    indicator.setAttribute("aria-label", active ? "Nagrywanie aktywne" : "Nagrywanie nieaktywne");
    const label = pending ? "Czekaj…" : active ? "Zatrzymaj zapis" : "Nagrywaj";
    if(action.textContent!==label)action.textContent=label;
    action.disabled = pending;
  }
  function place() {
    // The archive/fullscreen header is outside the normal Windows toolbar.
    const host = document.querySelector(".dvrFullscreen[open] .dvrFullscreenHeader")
      || document.querySelector(".archiveModal .archiveModalHead") || header;
    if (strip.parentElement === host) return;
    if (host === header) status.after(strip);
    else host.insertBefore(strip, host.querySelector("button"));
  }
  action.addEventListener("click", () => {
    if (!allowed() || start.disabled || stop.disabled) return;
    if (running()) {
      if (window.confirm(translateWindows("Zatrzymać nagrywanie? Podgląd na żywo pozostanie włączony.", document.documentElement.dataset.hsWindowsLanguage || "pl"))) stop.click();
    } else start.click();
    paint();
  });
  const stateObserver = new MutationObserver(paint);
  for (const node of [app, controls, badge, start, stop])
    stateObserver.observe(node, {attributes:true, attributeFilter:["hidden", "disabled"]});
  stateObserver.observe(timer, {childList:true, characterData:true, subtree:true});
  stateObserver.observe(document.body, {attributes:true, attributeFilter:["class"]});
  const routeObserver = new MutationObserver(place);
  routeObserver.observe(document.body, {childList:true});
  window.addEventListener("pagehide", () => { stateObserver.disconnect(); routeObserver.disconnect(); }, {once:true});
  paint();
  place();
}

const isTransmitter = location.hash === "#nadaj";
// Tryb urządzenia jest rozstrzygany raz, przed załadowaniem CSS w index.html.
// Dzięki temu Chrome w telefonie i wersja instalowana PWA nie rozchodzą się
// z desktopowym panelem przy kolejnych aktualizacjach.
const desktopRequested = !isTransmitter && document.documentElement.classList.contains("desktopMode");

if (desktopRequested) {
  const $ = id => document.getElementById(id);
  const windowsPanel = document.documentElement.dataset.clientRuntime === "windows";
  const locale = () => windowsPanel && windowsLanguage()==="en" ? "en-GB" : "pl-PL";
  let cameraWorkspace = null;
  document.documentElement.classList.add("desktopMode");
  document.body.classList.add("desktopMode");
  if (windowsPanel) document.body.classList.add("desktopRefined");
  // Panel operatora jest elementem po zalogowaniu. Desktop tworzy strukturę
  // wcześniej, ale do pomyślnego PIN-u lewy pasek pozostaje niewidoczny.
  if ($('app')?.hidden !== false) document.body.classList.add("accessPending");

  const header = document.querySelector(".topbar");
  const desktopTopStatus = document.createElement("div");
  desktopTopStatus.className = "desktopTopStatus";
  desktopTopStatus.innerHTML = '<i></i><span><b id="desktopTopStatusText">Sprawdzam system…</b><small id="desktopTopStatusDetail">—</small></span>';
  header?.prepend(desktopTopStatus);
  if (windowsPanel) mountWindowsRecordingStrip({header, status:desktopTopStatus, app:$("app"),
    controls:$("ctrlBar"), badge:$("recBadge"), timer:$("recTime"), start:$("ctrlStart"), stop:$("ctrlStop")});
  const search = document.createElement("label");
  search.className = "desktopSearch";
  search.innerHTML = '<span aria-hidden="true">⌕</span><input id="desktopSearchInput" type="search" placeholder="Szukaj zdarzeń i nagrań…" aria-label="Szukaj zdarzeń i nagrań">';
  header?.insertBefore(search, header.querySelector(".nav"));

  const navIcon = paths => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const shell = document.createElement("aside");
  let railScroll = shell;
  shell.className = "desktopSidebar";
  shell.setAttribute("aria-label", "Nawigacja HOME SECURITY Desktop");
  shell.innerHTML = `
    <div class="desktopBrand"><img class="dsPanelLogo" src="assets/hs-logo.webp" width="54" height="54" alt="HOME SECURITY"><span><b>HOME <em>SECURITY</em></b><small>System Monitoringu Domowego</small></span><button id="desktopCollapse" type="button" aria-label="Rozwiń menu">›</button></div>
    <div class="desktopDevice"><span id="desktopLiveDot" class="desktopDot"></span><span><b id="desktopLiveState">Sprawdzam połączenie</b><small id="desktopLiveDetail">—</small></span></div>
    <nav class="desktopNav" aria-label="Moduły monitoringu">
      <button class="active" type="button" data-desktop-view="live"><i>▦</i><span><b>Pulpit</b><small>podgląd na żywo</small></span><kbd>1</kbd></button>
      <button type="button" data-desktop-view="controls"><i>◉</i><span><b>Kamery</b><small>obraz, zapis i tryb pracy</small></span><kbd>2</kbd></button>
      <button type="button" data-desktop-view="archive"><i>⏪</i><span><b>Nagrania</b><small>archiwum DVR i folder zapisu</small></span><kbd>3</kbd></button>
      <button type="button" data-desktop-view="events"><i>♧</i><span><b>Zdarzenia</b><small>zdarzenia z kamery</small></span><em class="hsNavBadge" id="hsNavEvents" hidden>0</em><kbd>6</kbd></button>
      <button type="button" class="hsNavLink" data-hs-go="map"><i>${navIcon('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/>')}</i><span><b>Mapa</b><small>pozycja i adresy</small></span></button>
      <button type="button" class="hsNavLink" data-hs-go="schedule"><i>${navIcon('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M5 3 2 6M19 3l3 3"/>')}</i><span><b>Harmonogram</b><small>godziny nagrywania</small></span></button>
      <button type="button" data-desktop-view="diagnostics"><i>⌁</i><span><b>Diagnostyka</b><small>stan systemu</small></span><kbd>5</kbd></button>
      <hr class="hsNavSep">
      <button type="button" class="hsNavLink" data-hs-go="ctrl"><i>${navIcon('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/><path d="M4 12h6M14 12h6"/><circle cx="12" cy="12" r="2.2"/>')}</i><span><b>Sterowanie</b><small>tryb pracy i zapis</small></span></button>
      <button type="button" class="hsNavLink" data-hs-go="account"><i>${navIcon('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>')}</i><span><b>Konta</b><small>profil i dostęp</small></span></button>
    </nav>
    <button type="button" class="hsSideStatus" id="hsSideStatus" data-tone="off"><span class="hsShield">${ICONS.shield}</span><span><b id="hsSideStatusTitle">Brak transmisji</b><small id="hsSideStatusDetail">Sprawdzam system…</small></span></button>
    <section class="desktopCapabilities" aria-label="Możliwości urządzenia">
      <h2>Urządzenie</h2>
      <p>Stan kamery, zapisu i sieci odczytasz w Diagnostyce.</p>
      <p class="muted">Podgląd obrazu nie potwierdza zapisanego nagrania.</p>
    </section>
`;
  // Compact navigation is intentionally limited to the installed Windows panel.
  if (document.documentElement.dataset.clientRuntime === "windows") {
    const nav = shell.querySelector(".desktopNav");
    shell.classList.add("desktopWindowsSidebar");
    const railHeader = document.createElement("div");
    railHeader.className = "desktopRailHeader";
    const brand = shell.querySelector(".desktopBrand");
    const railToggle = brand.querySelector("#desktopCollapse");
    nav.id = "desktopPrimaryNavigation";
    railToggle.setAttribute("aria-controls", nav.id);
    brand.before(railHeader);
    railHeader.append(railToggle);
    if (header) {
      brand.className = "desktopCenteredBrand";
      header.append(brand);
      header.classList.add("desktopBrandedTopbar");
    } else brand.remove();
    railScroll = document.createElement("div");
    railScroll.className = "desktopRailScroll";
    nav.before(railScroll);
    railScroll.append(nav);
    const railFooter = document.createElement("div");
    railFooter.className = "desktopRailFooter";
    const sideStatus = shell.querySelector(".hsSideStatus");
    sideStatus.before(railFooter);
    railFooter.append(sideStatus);
    if (typeof HTMLElement.prototype.showPopover === "function") {
      const searchDock = document.createElement("div");
      searchDock.className = "desktopSearchDock";
      searchDock.innerHTML = `<button type="button" class="desktopSearchTrigger" popovertarget="desktopQuickSearch" aria-label="Szukaj zdarzeń i nagrań" aria-keyshortcuts="Control+K" title="Szukaj (Ctrl+K)">
        ${navIcon('<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>')}<span>Szukaj</span><kbd>Ctrl K</kbd>
      </button><div id="desktopQuickSearch" class="desktopQuickSearch" popover aria-label="Filtr zdarzeń i nagrań"></div>`;
      searchDock.querySelector("[popover]").append(search);
      search.querySelector("input").autofocus = true;
      nav.before(searchDock);
    }
    const secondary = document.createElement("details");
    secondary.className = "desktopMore";
    const summary = document.createElement("summary");
    summary.title = "Więcej narzędzi";
    summary.setAttribute("aria-label","Więcej narzędzi");
    summary.innerHTML = '<i aria-hidden="true">···</i><span>Więcej narzędzi</span>';
    secondary.append(summary);
    const tools = document.createElement("div");
    tools.className = "desktopMoreTools";
    nav.querySelector('[data-hs-go="schedule"]')?.remove();
    nav.querySelector('[data-hs-go="ctrl"]')?.remove();
    for (const selector of ['[data-hs-go="map"]', '[data-desktop-view="diagnostics"]']) {
      const shortcut = nav.querySelector(selector);
      shortcut.title = shortcut.querySelector("b").textContent;
      tools.append(shortcut);
    }
    secondary.append(tools);
    nav.querySelector(".hsNavSep")?.replaceWith(secondary);
    const profile = nav.querySelector('[data-hs-go="account"]');
    profile.querySelector("b").textContent = "Mój profil";
    profile.title = "Mój profil";
    nav.append(profile);
    nav.querySelector('[data-desktop-view="live"] b').textContent = "Dom";
  }
  const navPaths = {
    live: '<path d="m3 10 9-7 9 7v10H3Z"/><path d="M9 20v-7h6v7"/>',
    controls: '<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
    events: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    archive: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m10 8 6 4-6 4Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    diagnostics: '<path d="M2 12h5l3-8 4 16 3-8h5"/>'
  };
  if(windowsPanel) shell.querySelectorAll('.desktopNav button').forEach(button=>{
    const label=button.querySelector('b')?.textContent?.trim();
    if(label){button.setAttribute('aria-label',label);button.title=label;}
  });
  shell.querySelectorAll('[data-desktop-view]').forEach(button => {
    button.querySelector('i').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${navPaths[button.dataset.desktopView]}</svg>`;
  });
  // Mapa (OSM, ta sama zgoda na lokalizację przy każdym otwarciu) także w programie Windows.
  const mapCard = mountLocationMap({ monitoringStatus: windowsPanel ? () => {
    const localCamera = $("layout")?.classList.contains("sender") === true;
    const state = systemStore.read("recording", 45000);
    return {
      recording: localCamera && state.freshness === "fresh" && state.status === "recording",
      live: localCamera && $("modeNow")?.dataset.mode !== "rec-only" && $("topStatus")?.classList.contains("live") === true
    };
  } : null });
  const mapDialog = mapCard.querySelector(".mobileMapDialog");
  // The sidebar hides the map card. Keep its modal outside that hidden subtree.
  document.body.append(mapDialog);
  shell.append(mapCard);
  if (windowsPanel && $("app")) {
    const app = $("app");
    new MutationObserver(() => {
      if (app.hidden && mapDialog.open) mapDialog.close();
    }).observe(app, { attributes: true, attributeFilter: ["hidden"] });
  }
  document.body.prepend(shell);
  const updateNotice = document.createElement("section");
  updateNotice.id = "desktopUpdateNotice"; updateNotice.className = "desktopUpdateNotice"; updateNotice.hidden = true;
  updateNotice.innerHTML = '<button type="button" id="desktopUpdateAction" aria-label="Zaktualizuj program HOME SECURITY" title="Aktualizacja programu"><span aria-hidden="true" class="desktopUpdateIcon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg></span> <span class="desktopUpdateLabel">Zaktualizuj</span></button><progress id="desktopUpdateProgress" max="100" hidden></progress><small id="desktopUpdateStatus" role="status" aria-live="polite"></small>';
  // Always show the available native update inside the LEFT navigation rail.
  const updateDock = windowsPanel && shell.querySelector(".desktopRailFooter");
  if (updateDock) updateDock.prepend(updateNotice);
  else railScroll.insertBefore(updateNotice, shell.querySelector(".desktopNav"));
  const updateOverlay = windowsPanel ? mountDesktopUpdateOverlay({progress:$("desktopUpdateProgress")}) : null;
  $("desktopUpdateAction").addEventListener("click", () => { if (updatePanelVisible) window.chrome?.webview?.postMessage({ type: "desktop.update.request" }); });
  window.chrome?.webview?.addEventListener("message", event => {
    const state = event.data;
    if (state?.type !== "desktop.update.state") return;
    const presentation=desktopUpdatePresentation(state);
    updateNotice.hidden = !presentation.visible;
    $("desktopUpdateAction").hidden = !presentation.visible;
    $("desktopUpdateAction").disabled = !presentation.enabled;
    const action = $("desktopUpdateAction");
    const label = presentation.label.replace(/^↻\s*/, "");
    action.querySelector(".desktopUpdateLabel").textContent=label;
    action.setAttribute("aria-label",label);
    if(windowsPanel) action.removeAttribute("title");
    else action.title=label;
    $("desktopUpdateStatus").textContent = state.message || "";
    if (updateOverlay) {
      // Before the first PIN, only an operation confirmed in the native bar can
      // report active progress. The DOM never gains permission to start it.
      startupUpdatePresentation = state.startupPresentation === true && !updatePanelEverVisible;
      if (updatePanelVisible || startupUpdatePresentation) updateOverlay.receive(state);
      else hideUpdateFeedback();
    } else {
      const progress = $("desktopUpdateProgress"); progress.hidden = !presentation.progress;
      if (Number.isFinite(state.percent)) progress.value = Math.max(0, Math.min(100, state.percent));
      else progress.removeAttribute("value");
    }
  });
  // Sidebar requests still require account login and PIN. An update already
  // authorized in the native startup bar has a display-only exception.
  function hideUpdateFeedback() { updateOverlay?.hide(); }
  let updatePanelVisible = false;
  let updatePanelEverVisible = false, startupUpdatePresentation = false;
  const syncUpdateAccess = () => {
    const app = $("app");
    updatePanelVisible = Boolean(app && !app.hidden && !document.body.classList.contains("accessPending"));
    updatePanelEverVisible ||= updatePanelVisible;
    if (updatePanelEverVisible) startupUpdatePresentation = false;
    const quickSearch = $("desktopQuickSearch");
    if (!updatePanelVisible && !startupUpdatePresentation) hideUpdateFeedback();
    if (!updatePanelVisible && quickSearch?.matches(":popover-open")) quickSearch.hidePopover();
    window.chrome?.webview?.postMessage({ type: "desktop.update.visibility", visible: updatePanelVisible });
  };
  const updateAccessObserver = new MutationObserver(syncUpdateAccess);
  updateAccessObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  if ($("app")) updateAccessObserver.observe($("app"), { attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("hs-panel-ready", syncUpdateAccess);
  syncUpdateAccess();
  window.chrome?.webview?.postMessage({ type: "desktop.update.query" });

  const context = document.createElement("section");
  context.className = "desktopContext";
  context.setAttribute("aria-label", "Kontekst pulpitu");
  context.innerHTML = `
    <span class="hsPageIcon" aria-hidden="true"></span><div><p>Pulpit <span>/</span> Na żywo</p><h1>Monitoring domu</h1><small class="hsSubtitle">Podgląd na żywo, zdarzenia i ustawienia systemu</small></div>
    <div class="hsHeadCards"><div class="hsClockCard" aria-live="off">${ICONS.calendar}<span><small id="hsDate">—</small><b id="hsTime">--:--:--</b></span></div><button type="button" class="hsRecCard" id="hsRecCard" role="switch" aria-checked="false"><span class="hsRecIcon">${ICONS.shield}</span><span><small>Tryb ochrony</small><b id="hsRecCardText">Sprawdzam…</b></span><i class="hsSwitch" aria-hidden="true"></i></button></div>
    <div class="hsHeadActions"><button type="button" class="hsStatusPill" id="hsStatusPill" data-tone="off"><span class="hsShield">${ICONS.shield}</span><b id="hsStatusPillText">Brak transmisji</b></button><button type="button" class="hsRoundBtn" id="hsHeadTheme" aria-label="Przełącz motyw jasny lub ciemny" title="Motyw jasny / ciemny"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v2M12 19v2M5 5l1.4 1.4M17.6 17.6 19 19M3 12h2M19 12h2M5 19l1.4-1.4M17.6 6.4 19 5"/><circle cx="12" cy="12" r="4"/></svg></button><button type="button" class="hsRoundBtn" id="hsHeadEvents" aria-label="Zdarzenia">${ICONS.bell}<em class="hsBellBadge" id="hsBellBadge" hidden>0</em></button><button type="button" class="hsRoundBtn" id="hsHeadSettings" aria-label="Ustawienia">${ICONS.gear}</button><a class="hsRoundBtn" id="hsHeadHelp" href="pomoc.html" target="_blank" rel="noopener" aria-label="Pomoc" title="Pomoc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.6"/><circle cx="12" cy="17" r=".6" fill="currentColor"/></svg></a></div>
    <div class="desktopContextActions">
      <span id="desktopCameraCount" class="desktopCameraCount">Kamery: sprawdzam…</span>
      <div class="desktopLayouts" role="group" aria-label="Układ kamer">
        <button type="button" id="desktopAddCamera" title="Dodaj osobne źródło obrazu">＋ Dodaj kamerę</button>
        <button type="button" id="desktopOpenLive" title="Otwórz aktualny obraz w pełnym ekranie">⛶ Pełny ekran</button>
      </div>
    </div>`;
  // Strona informacyjna również ma <main>. Pulpit i kamera muszą być
  // montowane w chronionym panelu #app, a nie w publicznej stronie głównej.
  const main = $("app");
  const layout = main?.querySelector(".layout");
  if (main && layout) main.insertBefore(context, layout);
  const scenes = document.createElement("section");
  scenes.className = "hsScenes"; scenes.setAttribute("aria-label", "Tryby pracy kamery");
  const sceneIcon = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  scenes.innerHTML = `<h2>${sceneIcon('<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>')}<span>Tryby pracy</span></h2>` + [
    ["record", "Na żywo + zapis", '<path d="m3 10 9-7 9 7v10H3Z"/><path d="M9 20v-7h6v7"/>'],
    ["rec-only", "Tylko zapis", '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5h8v2M3 12h18"/>'],
    ["once", "Zapis jednorazowy", '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/>'],
    ["preview", "Sam podgląd", '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M8 5v4M16 5v4"/>'],
    ["off", "Wyłącz kamerę", '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>']
  ].map(([mode, label, icon]) => `<button type="button" data-scene="${mode}">${sceneIcon(icon)}<span>${label}</span></button>`).join("") + `<button type="button" class="hsScenesEdit" data-scene-edit>${sceneIcon('<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>')}<span>Sterowanie kamerą</span></button>`;
  context.insertAdjacentElement("afterend", scenes);
  const syncScenes = () => scenes.querySelectorAll("[data-scene]").forEach(b => { const on = !!document.querySelector(`#modeCard [data-mode="${b.dataset.scene}"].on`); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  scenes.addEventListener("click", event => {
    const b = event.target.closest("[data-scene],[data-scene-edit]"); if (!b) return;
    if (b.dataset.scene) document.querySelector(`#modeCard [data-mode="${b.dataset.scene}"]`)?.click(); else setActive("controls");
    setTimeout(syncScenes, 50);
  });
  if ($("modeCard")) new MutationObserver(syncScenes).observe($("modeCard"), { subtree: true, attributes: true, attributeFilter: ["class"] });
  syncScenes();
  const topActions = context.querySelector(".hsHeadActions"), topbarNav = header?.querySelector(".nav");
  if (topActions && header) header.insertBefore(topActions, topbarNav || null);

  // Pulpit jest jednym stanowiskiem operatora, nie stroną z powielonymi
  // kartami. Pokazuje tylko prawdziwy obraz jednej kamery oraz pełną oś DVR.
  // Pozostałe funkcje są w bocznych modułach — nie dokładamy pustych kafelków
  // ani sterowania pod obrazem.
  const mainCol = document.querySelector(".mainCol");
  const liveStage = document.querySelector(".mainCol > .stage");
  const eventCard = $("viewEventsCard");
  const ctrlBar = $("ctrlBar");
  const overview = document.createElement("section");
  overview.className = "desktopOverview";
  if (windowsPanel) overview.classList.add("desktopCameraFocus");
  overview.setAttribute("aria-label", "Pulpit podglądu kamer");
  overview.innerHTML = `
    <section class="desktopLiveScene" aria-label="Obraz z kamery na żywo">
      <article class="desktopCameraTile desktopCameraLive"><div class="desktopTileMeta"><strong>Kamera główna</strong><span class="desktopCameraSource">podgląd z wybranego źródła</span></div></article>
    </section>
    <section class="desktopTimelineDock" aria-label="Oś czasu nagrań bieżącej kamery"></section>
    <section class="desktopControlDock" aria-label="Sterowanie transmisją i nagrywaniem"><div class="desktopControlLocked" hidden><span>🔒</span><div><b>Sterowanie właściciela</b><small>Start, Stop i Restart są dostępne wyłącznie na komputerze-kamerze lub po zalogowaniu PIN-em właściciela.</small></div></div></section>
    <section class="hsStats" aria-label="Najważniejsze wskaźniki">
      <article class="hsStat" data-stat="cams"><span class="hsStatIcon">${ICONS.record}</span><span><small>Kamery</small><b id="hsStatCams">1</b><em id="hsStatCamsNote">Sprawdzam…</em></span></article>
      <article class="hsStat" data-stat="rec"><span class="hsStatIcon">${ICONS.camera}</span><span><small>Nagrania</small><b id="hsStatRec">—</b><em id="hsStatRecNote">Sprawdzam…</em></span></article>
      <article class="hsStat" data-stat="events"><span class="hsStatIcon">${ICONS.bell}</span><span><small>Zdarzenia</small><b id="hsStatEvents">0</b><em id="hsStatEventsNote">ostatnie 24 h</em></span></article>
      <article class="hsStat" data-stat="system"><span class="hsStatIcon">${ICONS.signal}</span><span><small>System</small><b id="hsStatSystem">—</b><em id="hsStatSystemNote">Sprawdzam…</em></span></article>
      <article class="hsStat" data-stat="storage"><span class="hsStatIcon">${ICONS.storage}</span><span><small>Pamięć</small><b id="hsStatStorage">—</b><i class="hsStatBar"><i id="hsStatStorageBar"></i></i><em id="hsStatStorageNote">Sprawdzam…</em></span></article>
    </section>
    <aside class="hsSideCol" aria-label="Zdarzenia i stan systemu">
      <article class="hsCard hsEventsCard"></article>
      <article class="hsCard hsStatusCard"><header class="hsCardHead"><h2>${ICONS.shield} Status systemu</h2><button type="button" class="hsLink" data-hs-view="diagnostics">Szczegóły →</button></header>
        <button type="button" class="hsStatusRow" id="hsStatusRow" data-tone="off" hidden><span><b id="hsStatusTitle">Brak transmisji</b><small id="hsStatusDetail">Sprawdzam…</small></span></button>
        <ul class="hsStatusList" id="hsStatusList"></ul></article>
    </aside>
    <section class="hsBottomRow" aria-label="Sterowanie, zasoby i aktywność">
      <article class="hsCard hsQuickCard"><header class="hsCardHead"><h2>${ICONS.bolt} Szybkie sterowanie</h2></header><div class="hsQuickGrid">
        <button type="button" class="hsQuick" id="hsQuickRecord">${ICONS.record}<b>Nagrywaj</b></button>
        <button type="button" class="hsQuick" id="hsQuickSnap">${ICONS.camera}<b>Zdjęcie</b></button>
        <button type="button" class="hsQuick" id="hsQuickArchive">${ICONS.list}<b>Nagrania</b></button>
        <button type="button" class="hsQuick" data-hs-view="controls">${ICONS.gear}<b>Sterowanie</b></button>
      </div></article>
      <article class="hsCard hsResourcesCard"><header class="hsCardHead"><h2>${ICONS.signal} Wykorzystanie zasobów</h2></header><ul class="hsBars"><li><span>Łącze</span><i><i id="hsResNet"></i></i><b id="hsResNetText">—</b></li><li><span>Klatki</span><i><i id="hsResFps"></i></i><b id="hsResFpsText">—</b></li><li><span>Opóźnienie</span><i><i id="hsResRtt"></i></i><b id="hsResRttText">—</b></li><li><span>Pamięć</span><i><i id="hsResMem"></i></i><b id="hsResMemText">—</b></li></ul></article>
      <article class="hsCard hsActivityCard"><header class="hsCardHead"><h2>${ICONS.signal} Aktywność (24 h)</h2><small id="hsActivityTotal">0 zdarzeń</small></header><svg class="hsActivityChart" id="hsActivityChart" viewBox="0 0 240 80" preserveAspectRatio="none" aria-hidden="true"></svg><div class="hsActivityAxis"><span>−24 h</span><span>−12 h</span><span>teraz</span></div></article>
    </section>
    <details class="desktopEventsDrawer" aria-label="Ostatnie zdarzenia" hidden><summary><span>Ostatnie zdarzenia</span><small>ruch i dźwięk</small><b id="desktopEventCount">—</b></summary></details>`;
  if (context.parentElement) context.insertAdjacentElement("afterend", overview);
  const homeGuide = document.createElement("section");
  homeGuide.className = "desktopHomeGuide";
  homeGuide.id = "desktopHomeGuide";
  homeGuide.setAttribute("aria-label", "Najważniejsze funkcje pulpitu");
  homeGuide.innerHTML = `<div><h2>Twój podgląd i nagrania</h2><p id="desktopHomeOperation" role="status">Oczekiwanie na aktualny stan urządzenia.</p></div><nav aria-label="Skróty pulpitu"><button type="button" data-home-view="controls">Sterowanie kamerą</button><button type="button" data-home-view="archive">Nagrania</button><button type="button" data-home-view="diagnostics">Sprawdź stan</button></nav>`;
  overview.insertAdjacentElement("beforebegin", homeGuide);
  const liveTile = overview.querySelector(".desktopCameraLive");
  if (liveStage && liveTile) liveTile.append(liveStage);
  clarifyConnectionText();
  // Projekt „Monitoring domu”: przyciski na obrazie, miniatura kamery, karty pod obrazem.
  mountLiveOverlay(liveStage, { video: $("video"), onMore: () => setActive("settings") });
  if (liveStage && $("liveBadge")) liveStage.querySelector(".hsCamName")?.after($("liveBadge"));
  if (windowsPanel && liveStage) {
    const top = liveStage.querySelector(".hsLiveTop");
    const bar = liveStage.querySelector(".hsLiveBar");
    const actions = bar.querySelector(".hsLiveActions");
    const tools = document.createElement("div");
    tools.className = "desktopStageTools";
    liveStage.classList.add("desktopWindowsStage");
    top.querySelector(".hsLiveTopRight").before($("recBadge"));
    top.append(liveStage.querySelector(".monitorClock"));
    actions.querySelector(".hsRec")?.remove(); // Recording has one deliberate shortcut in the title bar.
    actions.before($("audioHud"), $("liveRewind"));
    const facePanel = liveStage.querySelector(".face-local-overlay");
    if (facePanel) tools.append(facePanel);
    // Keep the original zoom controls in the layout flow; their handlers and video stay in place.
    const zoomDock = $("zoomBar");
    if (zoomDock) tools.append(zoomDock);
    tools.append(bar);
    liveStage.append(tools);
    // The rewind range and listening buttons share the same row, never the same pixels.
    const dockRewind = () => {
      const strip = liveStage.querySelector(":scope > .hsLiveRewind");
      if (strip) bar.prepend(strip);
    };
    const rewindObserver = new MutationObserver(dockRewind);
    rewindObserver.observe(liveStage, {childList:true});
    window.addEventListener("pagehide",()=>rewindObserver.disconnect(),{once:true});
    dockRewind();
  }
  mountRecentEvents(overview.querySelector(".hsEventsCard"), { limit: 4, onAll: () => setActive("events") });
  $("hsRecCard").addEventListener("click", () => $("hsQuickRecord").click());
  const paintClock = () => { const now = new Date(); $("hsDate").textContent = now.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" }); $("hsTime").textContent = now.toLocaleTimeString(locale()); };
  paintClock(); setInterval(paintClock, 1000);
  $("hsQuickRecord").addEventListener("click", () => { const recording = systemStore.read("recording", 45000).status === "recording"; ($(recording ? "ctrlStop" : "ctrlStart"))?.click(); });
  $("hsQuickSnap").addEventListener("click", () => overview.querySelector(".hsSnap")?.click());
  $("hsQuickArchive").addEventListener("click", () => setActive("archive"));
  $("hsStatusRow").addEventListener("click", () => setActive("diagnostics"));
  $("hsSideStatus").addEventListener("click", () => setActive("diagnostics"));
  $("hsStatusPill").addEventListener("click", () => setActive("controls"));
  $("hsHeadEvents").addEventListener("click", () => setActive("events"));
  $("hsHeadSettings")?.remove();
  $("hsHeadTheme").addEventListener("click", () => {
    const light = !document.documentElement.classList.contains("hsLight");
    document.documentElement.classList.toggle("hsLight", light);
    try { localStorage.setItem("hs-theme-v1", light ? "light" : "dark"); } catch (_) { /* tryb prywatny */ }
  });
  overview.querySelectorAll("[data-hs-view]").forEach(b => b.addEventListener("click", () => setActive(b.dataset.hsView)));
  overview.querySelectorAll("[data-hs-settings]").forEach(b => b.addEventListener("click", () => { setActive("settings"); setTimeout(() => settingsScreen.querySelector(`[data-settings-group="${b.dataset.hsSettings}"]`)?.click(), 0); }));
  let lastNet = null, netMbps = null, storageUse = null;
  const gb = bytes => bytes >= 1e12 ? `${(bytes / 1e12).toFixed(1)} TB` : bytes >= 1e9 ? `${Math.round(bytes / 1e9)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`;
  const readStorage = () => navigator.storage?.estimate?.().then(e => { if (e?.quota) storageUse = { usage: e.usage || 0, quota: e.quota }; }).catch(() => {});
  readStorage(); setInterval(readStorage, 60000);
  const paintDashboard = () => {
    const live = $("topStatus")?.classList.contains("live");
    const status = systemStatus({ live });
    for (const id of ["hsStatusPill", "hsStatusRow", "hsSideStatus"]) if ($(id)) $(id).dataset.tone = status.tone;
    $("hsStatusPillText").textContent = status.pill; $("hsStatusTitle").textContent = status.title; $("hsStatusDetail").textContent = status.detail;
    $("hsSideStatusTitle").textContent = status.title; $("hsSideStatusDetail").textContent = status.detail;
    $("hsSideStatus").setAttribute("aria-label", status.title + ". Szczegóły monitoringu");
    if ($("desktopTopStatusDetail")) $("desktopTopStatusDetail").textContent = status.detail;
    const recording = systemStore.read("recording", 45000);
    const on = recording.status === "recording";
    const fresh = recording.freshness === "fresh";
    $("hsQuickRecord").classList.toggle("on", on); $("hsQuickRecord").querySelector("b").textContent = on ? "Zatrzymaj" : "Nagrywaj";
    $("hsRecCard").setAttribute("aria-checked", String(on)); $("hsRecCard").dataset.on = String(on);
    $("hsRecCardText").textContent = fresh ? (on ? "Aktywny" : "Wyłączony") : "Brak danych";
    const events = systemStore.read("cameraEvents", 86400000).items || [];
    const cams = (cameraWorkspace ? cameraWorkspace.catalog.list().length : 0) + 1;
    const storage = systemStore.read("storage", 90000);
    const tone = (id, value) => { const card = overview.querySelector(`[data-stat="${id}"]`); if (card) card.dataset.tone = value; };
    $("hsStatCams").textContent = String(cams); $("hsStatCamsNote").textContent = live ? "Obraz na żywo" : "Brak obrazu"; tone("cams", live ? "ok" : "warn");
    $("hsStatRec").textContent = Number.isFinite(storage.saved) ? storage.saved.toLocaleString("pl-PL") : "—"; tone("rec", on ? "ok" : recording.status === "error" ? "bad" : "warn");
    const buckets = Array(24).fill(0), nowMs = Date.now();
    for (const e of events) { const h = Math.floor((nowMs - e.at) / 3600000); if (h >= 0 && h < 24) buckets[23 - h]++; }
    const peak = Math.max(1, ...buckets), pts = buckets.map((v, i) => `${(i * 240 / 23).toFixed(1)},${(74 - v / peak * 64).toFixed(1)}`).join(" ");
    $("hsActivityChart").innerHTML = `<polygon points="0,80 ${pts} 240,80" class="hsActArea"/><polyline points="${pts}" class="hsActLine" vector-effect="non-scaling-stroke"/>`;
    $("hsActivityTotal").textContent = `${events.length} ${events.length === 1 ? "zdarzenie" : "zdarzeń"}`;
    $("hsStatEvents").textContent = String(events.length); tone("events", events.length ? "alert" : "ok");
    $("hsStatSystem").textContent = live ? "Online" : "Offline"; $("hsStatSystemNote").textContent = status.title; tone("system", live ? "ok" : "warn");
    $("hsStatRecNote").textContent = on ? "Nagrywanie aktywne" : (Number.isFinite(storage.saved) ? "zapisane pliki" : "Brak danych");
    $("hsNavEvents").textContent = String(events.length); $("hsNavEvents").hidden = !events.length;
    $("hsBellBadge").textContent = String(events.length); $("hsBellBadge").hidden = !events.length;
    const capture = systemStore.read("capture", 45000), snap = systemStore.snapshot();
    const peer = Object.entries(snap.components).filter(([id]) => id.startsWith("webrtc:")).map(([, c]) => c).find(c => c.status === "connected");
    if (peer && Number.isFinite(peer.bytesReceived)) { const t = Date.now(); if (lastNet && t > lastNet.t) netMbps = Math.max(0, (peer.bytesReceived - lastNet.b) * 8 / ((t - lastNet.t) / 1000) / 1e6); lastNet = { b: peer.bytesReceived, t }; } else { lastNet = null; netMbps = null; }
    const bar = (k, pct, text) => { $(`hsRes${k}`).style.width = `${Math.max(0, Math.min(100, pct || 0))}%`; $(`hsRes${k}Text`).textContent = text; };
    bar("Net", netMbps == null ? 0 : netMbps / 8 * 100, netMbps == null ? "—" : `${netMbps.toFixed(1)} Mb/s`);
    bar("Fps", (capture.fps || 0) / 30 * 100, capture.fps ? `${Math.round(capture.fps)} kl/s` : "—");
    bar("Rtt", peer?.rttSeconds != null ? Math.min(100, peer.rttSeconds * 1000 / 3) : 0, peer?.rttSeconds != null ? `${Math.round(peer.rttSeconds * 1000)} ms` : "—");
    bar("Mem", storageUse ? storageUse.usage / storageUse.quota * 100 : 0, storageUse ? `${Math.round(storageUse.usage / storageUse.quota * 100)} %` : "—");
    if (storageUse) { $("hsStatStorage").textContent = `${gb(storageUse.usage)} / ${gb(storageUse.quota)}`; $("hsStatStorageBar").style.width = `${Math.min(100, storageUse.usage / storageUse.quota * 100)}%`; }
    else $("hsStatStorage").textContent = "—";
    $("hsStatStorageNote").textContent = storage.name ? `Zapis: ${storage.name}` : "Pamięć aplikacji";
    tone("storage", storageUse ? "ok" : "warn");
    const good = ["recording","track_live","ready","healthy","connected","live","ok"], bad = ["error","failed","auth_required","degraded"];
    const list = $("hsStatusList"); list.replaceChildren();
    for (const card of diagnosticCards(systemStore.snapshot()).slice(0, 5)) {
      const row = document.createElement("li"); const state = good.includes(card.state) ? "ok" : bad.includes(card.state) ? "bad" : card.state === "unknown" || card.state === "stale" ? "none" : "warn";
      row.dataset.tone = state; const name = document.createElement("span"); name.textContent = card.name; const value = document.createElement("b");
      value.textContent = { ok: "Aktywne", bad: "Błąd", warn: "Oczekuje", none: "Brak danych" }[state]; value.title = card.detail; row.append(name, value); list.append(row);
    }
  };
  systemStore.subscribe(paintDashboard); setInterval(paintDashboard, 10000);
  new MutationObserver(paintDashboard).observe($("topStatus"), { attributes: true, attributeFilter: ["class"], childList: true });
  queueMicrotask(paintDashboard);
  $('desktopAddCamera').onclick=()=>{
    if(cameraWorkspace)void cameraWorkspace.openSetup();
    else $('desktopCameraCount').textContent='Konfiguracja kamer jest dostępna po zalogowaniu właściciela.';
  };
  const mountOwnerCameras=ownerId=>{
    if(cameraWorkspace||!ownerId||$('app')?.hidden||document.body.classList.contains('accessPending'))return;
    try{
      cameraWorkspace=mountCameraWorkspace({root:overview.querySelector('.desktopLiveScene'),primaryTile:liveTile,primaryVideo:$('video'),ownerId,native:window.__HOME_SECURITY_DESKTOP__===true,
        singleView:windowsPanel,onState:(id,state)=>systemStore.component('camera:'+id,state)});
      const select=overview.querySelector('.cameraWorkspaceActions select');
      if(!windowsPanel&&select&&!overview.querySelector('.hsGridBtns')){
        const box=document.createElement('div');box.className='hsGridBtns';box.setAttribute('role','group');box.setAttribute('aria-label','Układ podglądu kamer');
        const ico=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">${p}</svg>`;
        const opts=[['auto','Układ automatyczny','<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>'],['1','Jedna kolumna','<rect x="3" y="4" width="18" height="16" rx="2"/>'],['2','Dwie kolumny','<rect x="3" y="4" width="8" height="16" rx="1.5"/><rect x="13" y="4" width="8" height="16" rx="1.5"/>'],['3','Trzy kolumny','<rect x="2" y="4" width="5.5" height="16" rx="1.2"/><rect x="9.25" y="4" width="5.5" height="16" rx="1.2"/><rect x="16.5" y="4" width="5.5" height="16" rx="1.2"/>']];
        const sync=()=>box.querySelectorAll('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layout===select.value)));
        for(const [value,label,path] of opts){const b=document.createElement('button');b.type='button';b.dataset.layout=value;b.title=label;b.setAttribute('aria-label',label);b.innerHTML=ico(path);b.addEventListener('click',()=>{select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));sync();});box.append(b);}
        const full=document.createElement('button');full.type='button';full.title='Pełny ekran';full.setAttribute('aria-label','Pełny ekran');full.innerHTML=ico('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>');full.addEventListener('click',()=>$('desktopOpenLive')?.click());box.append(full);
        select.before(box);select.addEventListener('change',sync);sync();
      }
    }catch(error){$('desktopCameraCount').textContent=error.message||'Nie udało się odczytać konfiguracji kamer.';}
  };
  document.addEventListener('hs-panel-ready',event=>mountOwnerCameras(event.detail?.ownerId));
  mountOwnerCameras(window.__HOME_SECURITY_CAMERA_OWNER__);
  // A route change only hides the workspace. Logout closes its owned previews.
  new MutationObserver(()=>{if($('app')?.hidden)cameraWorkspace?.connections.stopAll();}).observe($('app'),{attributes:true,attributeFilter:['hidden']});
  window.addEventListener('pagehide',()=>cameraWorkspace?.dispose(),{once:true});
  const eventsDrawer = overview.querySelector(".desktopEventsDrawer");
  if (eventCard && eventsDrawer) {
    eventsDrawer.append(eventCard);
    // Zdarzenia są częścią pulpitu operatorskiego, nie ukrytą kartą pod
    // obrazem. Użytkownik od razu widzi ostatnie prawdziwe wykrycia.
    eventsDrawer.open = true;
    eventCard.open = true;
  }
  const eventsScreen = document.createElement("section");
  eventsScreen.className = "desktopEventsScreen"; eventsScreen.hidden = true;
  eventsScreen.setAttribute("aria-label", "Zdarzenia");
  eventsScreen.innerHTML = '';
  context.insertAdjacentElement("afterend", eventsScreen);
  mountEventWorkspace(eventsScreen, { grouped:windowsPanel, openRecording:windowsPanel ? at => {
    if (!$("app").hidden) document.dispatchEvent(new CustomEvent("hs-open-recordings-at",{detail:{at}}));
  } : null });
  const diagnosticsScreen = document.createElement("section");
  diagnosticsScreen.className = "desktopDiagnosticsScreen"; diagnosticsScreen.hidden = true;
  diagnosticsScreen.setAttribute("aria-label", "Diagnostyka systemu");
  mountDiagnosticWorkspace(diagnosticsScreen);
  context.insertAdjacentElement("afterend", diagnosticsScreen);
  if ($("diagCard")) diagnosticsScreen.append($("diagCard"));

  // Na pulpicie operatora oś doby jest częścią głównego widoku, obok obrazu
  // i zdarzeń. Pełna lista plików pojawia się dopiero w module Archiwum DVR.
  const timelineDock = overview.querySelector(".desktopTimelineDock");
  // Archiwum jest osobnym ekranem; DVR pozostaje przygotowany w ukrytym
  // kontenerze do przeniesienia przez ten sam odtwarzacz, bez jego kopiowania.
  timelineDock.hidden = true;
  const dvrCard = $("dvrCard");
  if (dvrCard) timelineDock.append(dvrCard);
  const controlDock = overview.querySelector(".desktopControlDock");
  const deviceManager = document.createElement("section");
  deviceManager.className = "desktopDeviceManager";
  deviceManager.setAttribute("aria-label", "Kamera i mikrofon tego komputera");
  deviceManager.innerHTML = '<h2>Kamera i mikrofon</h2><div class="deviceFields"></div><div class="row"><button id="refreshCameraDevices" class="btn primary" type="button">＋ Dodaj / wykryj kamerę</button><button id="removeCameraDevice" class="btn ghost" type="button">Odłącz kamerę</button></div><p class="muted small">Podłącz kamerę USB, wykryj urządzenia i wybierz kamerę z listy, aby ją zastąpić. Zmiana urządzenia jest dostępna w programie Windows.</p>';
  const cameraFields = $("cameraSelect")?.closest(".grid");
  if (cameraFields) deviceManager.querySelector(".deviceFields").append(cameraFields);
  if ($("retryCameraBtn")) deviceManager.querySelector(".row").append($("retryCameraBtn"));
  controlDock?.append(deviceManager);
  const lockedControls = overview.querySelector(".desktopControlLocked");
  // To są oryginalne przyciski aplikacji — zmieniamy wyłącznie ich miejsce
  // na pulpicie. Start, Stop i Restart pozostają połączone z tą samą logiką.
  if (ctrlBar && controlDock) controlDock.append(ctrlBar);
  const syncControlAccess = () => {
    if (!lockedControls || !ctrlBar) return;
    lockedControls.hidden = !ctrlBar.hidden;
  };
  syncControlAccess();
  if (ctrlBar) new MutationObserver(syncControlAccess).observe(ctrlBar, { attributes: true, attributeFilter: ["hidden"] });

  const summary = document.createElement("section");
  summary.className = "desktopSummary";
  summary.setAttribute("aria-label", "Stan systemu");
  summary.innerHTML = `
    <article><span class="desktopSummaryIcon">${iconMarkup('camera')}</span><div><b>Status kamer</b><strong id="desktopSummaryCamera">Sprawdzam…</strong><small id="desktopSummaryStatus">Oczekiwanie na dane</small></div></article>
    <article><span class="desktopSummaryIcon">${iconMarkup('recording')}</span><div><b>Nagrywanie</b><strong id="desktopSummaryRecording">Sprawdzam…</strong><small id="desktopSummaryLastFile">Nie potwierdzono zapisu pliku</small></div></article>
    <article><span class="desktopSummaryIcon">${iconMarkup('storage')}</span><div><b>Miejsce zapisu</b><strong id="desktopSummaryStorage">Sprawdzam…</strong><small id="desktopSummaryStorageDetail">Folder i dostęp do zapisu</small></div></article>`;
  overview.insertAdjacentElement("afterend", summary);

  // Ustawienia są osobnym ekranem desktopowym, a nie kartą pozostawioną pod
  // podglądem. Prawdziwe kontrolki aplikacji przenosimy do nowego układu,
  // dzięki czemu nie dublujemy logiki kamery ani nie tworzymy atrap.
  const setCard = $("setCard");
  const pictureRow = $("pictureStyle")?.closest(".setRow");
  const gridRow = $("gridToggle")?.closest(".setRow");
  const settingsScreen = document.createElement("section");
  settingsScreen.className = "desktopSettingsScreen";
  settingsScreen.hidden = true;
  settingsScreen.setAttribute("aria-label", "Ustawienia kamery");
  settingsScreen.innerHTML = `
    <header class="desktopSettingsHeader">
      <span class="desktopSettingsIcon">▣</span>
      <div><h2>Ustawienia kamery</h2><p>Dostosuj obraz, dźwięk, nagrywanie i dostęp do wybranej kamery.</p></div>
    </header>
    <nav class="desktopSettingsTabs" aria-label="Kategorie ustawień kamery">
      <button type="button" data-settings-group="picture" aria-controls="desktopSettingsControls">${ICONS.camera}<span><b>Obraz</b><small>Jasność i kolory</small></span></button>
      <button type="button" data-settings-group="sound" aria-controls="desktopSettingsControls">${ICONS.sound}<span><b>Dźwięk</b><small>Mikrofon i źródło</small></span></button>
      <button type="button" data-settings-group="quality" aria-controls="desktopSettingsControls">${ICONS.record}<span><b>Jakość</b><small>Rozdzielczość nagrań</small></span></button>
      <button type="button" data-settings-group="recording" aria-controls="desktopSettingsControls">${ICONS.list}<span><b>Nagrywanie</b><small>Czas i harmonogram</small></span></button>
      <button type="button" data-settings-group="detection" aria-controls="desktopSettingsControls">${ICONS.motion}<span><b>Detekcja</b><small>Ruch i dźwięk</small></span></button>
      <button type="button" data-settings-group="devices" aria-controls="desktopSettingsControls">${ICONS.gear}<span><b>Urządzenia</b><small>Kamery i mikrofony</small></span></button>
      <button type="button" data-settings-group="access" aria-controls="desktopSettingsControls">${ICONS.shield}<span><b>Dostęp</b><small>PIN i link odbiorcy</small></span></button>
      <button type="button" data-settings-group="application" aria-controls="desktopSettingsControls">${ICONS.home}<span><b>Aplikacja</b><small>Autostart i aktualizacje</small></span></button>
    </nav>
    <div class="desktopSettingsGrid">
      <section id="desktopSettingsControls" class="desktopSettingsControls" aria-labelledby="desktopSettingsGroupTitle">
        <header class="desktopSettingsGroupHeading">
          <div><p class="desktopSettingsEyebrow">USTAWIENIA SYSTEMU</p><h2 id="desktopSettingsGroupTitle" aria-live="polite"></h2></div>
          <span class="desktopSettingsStep" aria-hidden="true"></span>
        </header>
      </section>
      <aside class="desktopSettingsSide">
        <section class="desktopSettingsPreview" aria-label="Podgląd zmian obrazu" hidden>
          <div class="desktopSettingsPreviewHead"><b>Podgląd zmian</b><span class="desktopSettingsSignal"><span>Na żywo</span><span>Brak sygnału</span></span></div>
          <div class="desktopSettingsLiveFrame">
            <video id="desktopSettingsVideo" muted playsinline aria-label="Mały podgląd aktywnej kamery" hidden></video>
            <p id="desktopSettingsNoImage">Brak obrazu z aktywnej kamery</p>
            <div class="desktopSettingsPreviewGrid" aria-hidden="true" hidden></div>
          </div>
          <button id="desktopResetPicture" class="desktopResetPicture" type="button">Przywróć ustawienia podglądu</button>
        </section>
      </aside>
    </div>
    <footer class="desktopSettingsFooter">
      <div><span id="desktopSettingsDevice">Kamera: sprawdzam…</span><span id="desktopSettingsResolution">—</span><span id="desktopSettingsFps">FPS: —</span></div>
      <button id="desktopSettingsSaved" type="button">▣ Zapis ustawień</button>
    </footer>`;
  context.insertAdjacentElement("afterend", settingsScreen);
  const settingsControls = settingsScreen.querySelector(".desktopSettingsControls");
  const settingsPreview = settingsScreen.querySelector(".desktopSettingsPreview");
  const settingsVideo = settingsScreen.querySelector("#desktopSettingsVideo");
  const settingsGridOverlay = settingsScreen.querySelector(".desktopSettingsPreviewGrid");
  let draftBrightness = null;
  const lightPick = $("lightPick");
  const clearDraftBrightness = () => {
    draftBrightness = null;
    updateSettingsPreviewFilter();
  };
  lightPick?.addEventListener("input", () => {
    const base = Number(lightPick.dataset.settingsBrightnessStart ?? lightPick.defaultValue);
    draftBrightness = 1 + (Number(lightPick.value) - base) * .10;
    updateSettingsPreviewFilter();
  });
  const startBrightnessChange = () => { lightPick.dataset.settingsBrightnessStart = lightPick.value; };
  lightPick?.addEventListener("pointerdown", startBrightnessChange);
  lightPick?.addEventListener("keydown", startBrightnessChange);
  for (const id of ["lightUp", "lightDown"]) $(id)?.addEventListener("pointerdown", startBrightnessChange);
  lightPick?.addEventListener("change", () => {
    delete lightPick.dataset.settingsBrightnessStart;
    clearDraftBrightness();
  });
  const updateSettingsPreviewFilter = () => {
    const source = $("video");
    if (!source) return;
    const sourceFilter = getComputedStyle(source).filter;
    const contrast = Number($("desktopPreviewContrast")?.value || 100);
    const saturation = Number($("desktopPreviewSaturation")?.value || 100);
    settingsVideo.style.filter = `${sourceFilter === "none" ? "" : sourceFilter + " "}contrast(${contrast}%) saturate(${saturation}%)${draftBrightness === null ? "" : ` brightness(${draftBrightness})`}`;
    settingsGridOverlay.hidden = !$("stage")?.classList.contains("frame-grid");
  };
  let releaseSettingsPreview;
  const syncSettingsPreview = () => {
    const source = $("video");
    const allowed = Boolean(source && !settingsScreen.hidden && !settingsPreview.hidden && !$("app")?.hidden && !document.body.classList.contains("accessPending"));
    if (!allowed) {
      releaseSettingsPreview?.();
      releaseSettingsPreview = undefined;
      draftBrightness = null;
      settingsVideo.hidden = true;
      $("desktopSettingsNoImage").hidden = false;
      return;
    }
    if (!releaseSettingsPreview) {
      const stop = mirrorLivePreview(source, settingsVideo, $("desktopSettingsNoImage"));
      const filterWatch = new MutationObserver(updateSettingsPreviewFilter);
      filterWatch.observe(source, {attributes:true, attributeFilter:["style"]});
      if ($("stage")) filterWatch.observe($("stage"), {attributes:true, attributeFilter:["class"]});
      releaseSettingsPreview = () => { filterWatch.disconnect(); stop(); };
    }
    updateSettingsPreviewFilter();
  };
  const settingsAccessWatch = new MutationObserver(syncSettingsPreview);
  settingsAccessWatch.observe($("app"), {attributes:true, attributeFilter:["hidden"]});
  settingsAccessWatch.observe(document.body, {attributes:true, attributeFilter:["class"]});
  settingsAccessWatch.observe(settingsScreen, {attributes:true, attributeFilter:["hidden"]});
  window.addEventListener("pagehide", event => {
    if (!event.persisted) { settingsAccessWatch.disconnect(); releaseSettingsPreview?.(); }
  });
  if (setCard && settingsControls) settingsControls.append(setCard);
  settingsControls.append(deviceManager);
  // Stały właściciel kontrolek. Zmiana ekranu nie zatrzymuje strumienia.
  const controlsScreen = document.createElement("section");
  controlsScreen.className = windowsPanel ? "desktopControlsScreen desktopCameraRoom" : "desktopControlsScreen";
  controlsScreen.hidden = true;
  controlsScreen.innerHTML = '<header><p class="desktopEyebrow">KAMERY</p><h2>Transmisja i nagrywanie</h2><p>Stop kończy zapis, ale pozostawia kamerę na żywo. Pełne wyłączenie jest osobnym trybem.</p></header>';
  context.insertAdjacentElement("afterend", controlsScreen);
  if (ctrlBar) controlsScreen.append(ctrlBar);
  if (lockedControls) controlsScreen.append(lockedControls);
  if ($("modeCard")) controlsScreen.append($("modeCard"));
  const controlWorkspace = document.createElement("div");controlWorkspace.className="controlWorkspace";
  const controlPreview = document.createElement("section");controlPreview.className="controlPreview";
  const previewVideo = document.createElement("video");previewVideo.muted=true;previewVideo.playsInline=true;previewVideo.autoplay=true;
  previewVideo.setAttribute("aria-label","Podgląd aktywnej kamery");
  const previewEmpty=document.createElement("p");previewEmpty.textContent="Oczekiwanie na obraz kamery. Uruchom podgląd przyciskiem Start.";
  const previewCaption=document.createElement("div");previewCaption.className="controlPreviewCaption";
  const previewTitle=document.createElement("span");previewTitle.textContent="Podgląd kamery";
  const previewFormat=document.createElement("output");previewFormat.setAttribute("aria-label","Rozdzielczość obrazu");
  const updatePreviewFormat=()=>{previewFormat.textContent=previewVideo.videoWidth?`${previewVideo.videoWidth} × ${previewVideo.videoHeight}`:"Oczekiwanie na sygnał";};
  previewVideo.addEventListener("loadedmetadata",updatePreviewFormat);previewVideo.addEventListener("resize",updatePreviewFormat);updatePreviewFormat();
  previewCaption.append(previewTitle,previewFormat);
  controlPreview.append(previewVideo,previewEmpty,previewCaption);
  const controlDeviceDock=document.createElement("aside");controlDeviceDock.className="controlDeviceDock";
  if ($("modeCard")) {
    if (windowsPanel) {
      $("modeCard").setAttribute("aria-label", "Tryb pracy kamery");
      $("modeCard").querySelector("h2").textContent = "Tryb pracy";
    }
    controlDeviceDock.append($("modeCard"));
  }
  controlWorkspace.append(controlPreview,controlDeviceDock);controlsScreen.querySelector("header").after(controlWorkspace);
  mirrorLivePreview($("video"),previewVideo,previewEmpty);
  controlDock.hidden = true;
  settingsScreen.querySelector(".desktopSettingsGrid").classList.add("settingsOnly");
  const settingsHelp=document.createElement("aside");settingsHelp.className="settingsHelp";
  settingsHelp.innerHTML='<h3>Warto wiedzieć</h3><p></p><small>Zmiana kategorii nie zatrzymuje kamery ani nagrywania.</small>';
  settingsScreen.querySelector(".desktopSettingsSide").append(settingsHelp);
  settingsScreen.querySelector(".desktopSettingsFooter button").remove();
  const autoSaveNote = document.createElement("p");
  autoSaveNote.className = "muted small";
  autoSaveNote.textContent = "Dostępność ustawień zależy od urządzenia i uprawnień.";
  settingsScreen.querySelector(".desktopSettingsFooter").append(autoSaveNote);

  const previewTweaks = document.createElement("section");
  previewTweaks.className = "desktopPreviewTweaks";
  previewTweaks.innerHTML = `
    <p class="desktopSettingNote">Korekta podglądu na tym urządzeniu — nie zmienia fizycznych ustawień kamery.</p>
    <label>Kontrast podglądu <input id="desktopPreviewContrast" type="range" min="70" max="140" value="100"><output>100%</output></label>
    <label>Nasycenie kolorów <input id="desktopPreviewSaturation" type="range" min="0" max="160" value="100"><output>100%</output></label>
    <label class="desktopPreviewSelect">Balans bieli <select disabled><option>Automatyczny — steruje kamera</option></select></label>
    <label class="desktopPreviewSelect">Ostrość obrazu <select disabled><option>Automatyczna — steruje kamera</option></select></label>`;
  setCard?.querySelector(".panelHead")?.insertAdjacentElement("afterend", previewTweaks);

  const recordingSettings = $("recordPlan")?.closest(".card");
  const detectionSettings = $("detectToggle")?.closest(".card");
  if (recordingSettings) settingsControls.append(recordingSettings);
  if (detectionSettings) settingsControls.append(detectionSettings);
  const settingsGroups = {
    picture: [$("ownerLight"), previewTweaks, pictureRow, gridRow],
    sound: [$("ownerMedia")],
    quality: [$("ownerQuality")],
    recording: [$("ownerOnce"), recordingSettings],
    detection: [detectionSettings],
    devices: [deviceManager, $("reloadPcBtn")],
    access: [],
    application: []
  };
  let activeSettingsGroup = "picture";
  let settingsTransition;
  const reducedSettingsMotion = matchMedia("(prefers-reduced-motion: reduce)");
  reducedSettingsMotion.addEventListener("change", event => { if (event.matches) settingsTransition?.cancel(); });
  const settingsStep = settingsScreen.querySelector(".desktopSettingsStep");
  const settingsTabs = settingsScreen.querySelector(".desktopSettingsTabs");
  const emptySettings = document.createElement("p");
  emptySettings.className = "desktopSettingsEmpty";
  const setSettingsGroup = (group, { animate = false } = {}) => {
    const previousGroup = activeSettingsGroup;
    activeSettingsGroup = settingsGroups[group] ? group : "picture";
    settingsPreview.hidden = activeSettingsGroup !== "picture";
    settingsScreen.dataset.activeSettingsGroup = activeSettingsGroup;
    syncSettingsPreview();
    settingsHelp.querySelector("p").textContent=({picture:"Kontrast i nasycenie zmieniają podgląd na tym urządzeniu, nie parametry obiektywu.",sound:"Wybierz obraz z dźwiękiem lub sam obraz. Mikrofon wymaga zgody na komputerze nadającym.",quality:"Wyższa jakość zwiększa rozmiar nagrań i obciążenie łącza. Faktyczne parametry odczytasz w Diagnostyce.",recording:"Harmonogram i długość segmentu dotyczą nowych nagrań. Zatrzymanie zapisu pozostawia podgląd na żywo.",detection:"Zdarzenia ruchu i dźwięku pojawią się w zakładce Zdarzenia. Nie są klasyfikacją osób ani pojazdów.",devices:"Podłącz urządzenie, wykryj je i wybierz z listy. Zmiana źródła wymaga dostępu do komputera.",access:"PIN odblokowuje panel. Dostęp do folderu oraz autoryzacja Google Drive są osobnymi zgodami.",application:"Program Windows działa bez Chrome. Aktualizacja jest pokazywana dopiero po wykryciu nowszej wersji."})[activeSettingsGroup]||"";
    if (activeSettingsGroup === "devices") settingsControls.append(deviceManager);
    const visible = new Set(settingsGroups[activeSettingsGroup].filter(Boolean));
    Object.values(settingsGroups).flat().filter(Boolean).forEach(row => {
      // Filtr kategorii nie może nadpisywać stanu widoczności nadanego przez panel.
      row.toggleAttribute("data-settings-filtered", !visible.has(row));
    });
    emptySettings.textContent = ({
      detection: "Detekcja ruchu i dźwięku jest konfigurowana na komputerze-kamerze. Po uruchomieniu transmisji pokażemy tu faktycznie dostępne opcje urządzenia.",
      devices: "Ta kamera korzysta obecnie z urządzenia wybranego na komputerze-kamerze. Nie zmieniamy źródła zdalnie bez potwierdzenia tego komputera.",
      access: "Dostęp właściciela jest chroniony PIN-em. Link odbiorcy pozostaje tylko do podglądu.",
      application: "Autostart działa tylko po zalogowaniu do Windows. Nie uruchamia ponownie kamery po ręcznym zatrzymaniu w tej samej sesji."
    })[activeSettingsGroup] || "";
    emptySettings.hidden = Boolean(visible.size) || !emptySettings.textContent;
    if (!emptySettings.parentElement) setCard?.append(emptySettings);
    if (setCard) setCard.hidden = ![...visible].some(row => setCard.contains(row)) && emptySettings.hidden;
    settingsTabs.querySelectorAll("button").forEach((button, index, buttons) => {
      const active = button.dataset.settingsGroup === activeSettingsGroup;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
      if (active) {
        $("desktopSettingsGroupTitle").textContent = button.querySelector("b").textContent;
        settingsStep.textContent = `${String(index + 1).padStart(2, "0")} / ${String(buttons.length).padStart(2, "0")}`;
      }
    });
    if (animate && previousGroup !== activeSettingsGroup && !reducedSettingsMotion.matches) {
      settingsTransition?.cancel();
      // Animuj tylko pola kategorii, nigdy węzeł podglądu ani strumień.
      settingsTransition = settingsControls.animate(
        [{ opacity: .76, transform: "translateY(7px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 230, easing: "cubic-bezier(.2,.8,.2,1)" }
      );
    }
  };
  if (setCard) {
    settingsTabs.addEventListener("click", event => {
      const button = event.target.closest("button[data-settings-group]");
      if (button) setSettingsGroup(button.dataset.settingsGroup, { animate: true });
    });
    setSettingsGroup(activeSettingsGroup);
  }

  const previewPrefsKey = "home-security-desktop-preview-tweaks";
  const savedPreviewTweaks = JSON.parse(localStorage.getItem(previewPrefsKey) || '{"contrast":100,"saturation":100}');
  const applyPreviewTweaks = () => {
    const contrast = Number($("desktopPreviewContrast")?.value || 100);
    const saturation = Number($("desktopPreviewSaturation")?.value || 100);
    const stage = $("stage");
    stage?.style.setProperty("--desktop-preview-contrast", `${contrast}%`);
    stage?.style.setProperty("--desktop-preview-saturation", `${saturation}%`);
    ["desktopPreviewContrast", "desktopPreviewSaturation"].forEach(id => {
      const input = $(id); const output = input?.parentElement?.querySelector("output");
      if (input && output) {
        output.value = `${input.value}%`;
        const fraction = (Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min));
        input.style.setProperty("--settings-range-position", `${100 * fraction}%`);
      }
    });
    if (!settingsPreview.hidden && !settingsScreen.hidden) updateSettingsPreviewFilter();
    localStorage.setItem(previewPrefsKey, JSON.stringify({ contrast, saturation }));
  };
  ["desktopPreviewContrast", "desktopPreviewSaturation"].forEach(id => {
    if ($(id)) $(id).value = String(savedPreviewTweaks[id === "desktopPreviewContrast" ? "contrast" : "saturation"] ?? 100);
    $(id)?.addEventListener("input", applyPreviewTweaks);
  });
  applyPreviewTweaks();
  $("desktopResetPicture")?.addEventListener("click", () => {
    if ($("pictureStyle")) { $("pictureStyle").value = "color"; $("pictureStyle").dispatchEvent(new Event("change")); }
    if ($("gridToggle")) { $("gridToggle").checked = false; $("gridToggle").dispatchEvent(new Event("change")); }
    if ($("desktopPreviewContrast")) $("desktopPreviewContrast").value = "100";
    if ($("desktopPreviewSaturation")) $("desktopPreviewSaturation").value = "100";
    applyPreviewTweaks();
  });
  $("desktopSettingsSaved")?.addEventListener("click", () => {
    $("desktopSettingsSaved").textContent = "✓ Ustawienia zapisane";
    setTimeout(() => { if ($("desktopSettingsSaved")) $("desktopSettingsSaved").textContent = "▣ Zapis ustawień"; }, 2200);
  });

  const resize = document.createElement("div");
  resize.className = "desktopResize";
  resize.id = "desktopResize";
  resize.setAttribute("role", "separator");
  resize.setAttribute("aria-orientation", "vertical");
  resize.setAttribute("aria-label", "Zmień szerokość prawego panelu");
  document.body.append(resize);

  const openExistingView = view => {
    const main = document.querySelector(".mainCol");
    // Mobilne menu używa klas focus-* do ukrywania kart. Desktop ma utrzymać
    // układ wielopanelowy, dlatego przełącza tylko aktywny moduł i przewija.
    main?.classList.remove("focus-live", "focus-controls", "focus-settings", "focus-archive");
    if (main) main.dataset.desktopView = view;
    // Każdy wpis w bocznym menu ma własny pełnoekranowy obszar. Dzięki temu
    // Diagnostyka i Archiwum nie zostawiają pustej połowy monitora.
    overview.hidden = view !== "live";
    homeGuide.hidden = true;
    settingsScreen.hidden = view !== "settings";
    controlsScreen.hidden = view !== "controls";
    eventsScreen.hidden = view !== "events";
    diagnosticsScreen.hidden = view !== "diagnostics";
    if(view==="controls"){controlDeviceDock.prepend(deviceManager);deviceManager.hidden=false;}
    const audioHud=$("audioHud");
    const soundDock=windowsPanel ? liveStage?.querySelector(".desktopStageTools .hsLiveBar") : null;
    if(audioHud){
      if(view==="controls")controlPreview?.append(audioHud);
      else if(soundDock)soundDock.insertBefore(audioHud,soundDock.querySelector(".hsLiveActions"));
      else liveStage?.append(audioHud);
    }
    if (eventCard) { eventsDrawer.append(eventCard); eventCard.open = true; }
    if (layout) layout.hidden = true;
    context.querySelector(".desktopContextActions").hidden = view !== "live";
    // Pulpit ma być roboczy: kamera, zdarzenia i oś czasu — bez dodatkowych
    // kart diagnostycznych pod spodem. Ich dane są w module Diagnostyka.
    summary.hidden = windowsPanel || view !== "controls";
    if (view === "live" && $("dvrCard")?.parentElement !== timelineDock) timelineDock.append($("dvrCard"));
    if (view === "live") $("dvrCard").hidden = false;
    if (view === "archive" && $("dvrCard")?.parentElement !== main) main?.prepend($("dvrCard"));
    const labels = {
      live: ["Pulpit", "Monitoring domu", "Twój inteligentny system monitoringu i ochrony domu."],
      controls: ["Kamery", "Kamery", "Podgląd, zapis i urządzenia w jednym miejscu."],
      events: ["Zdarzenia", "Zdarzenia", "Wykrycia ruchu i dźwięku. Transmisja i zapis działają dalej."],
      archive: ["Archiwum", "Nagrania DVR", "Odtwarzanie zapisanych nagrań i miejsce zapisu."],
      settings: ["Ustawienia", "Ustawienia", "Konfiguracja kamery, nagrań, wykrywania i dostępu."],
      diagnostics: ["Diagnostyka", "Stan systemu", "Stan kamery, zapisu, połączenia i dziennik zdarzeń."]
    };
    const label = labels[view] || labels.live;
    const crumb = context.querySelector("p");
    const heading = context.querySelector("h1");
    if (crumb) crumb.innerHTML = `${label[0]} <span>/</span> HOME SECURITY`;
    if (heading) { if (view === "live" && !windowsPanel) heading.innerHTML = "Witaj w <em>HOME SECURITY</em>"; else heading.textContent = windowsPanel && view === "live" ? "Monitoring" : label[1]; }
    context.dataset.view = view;
    const pageIcon = context.querySelector(".hsPageIcon"); if (pageIcon) pageIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${navPaths[view] || navPaths.live}</svg>`;
    scenes.hidden = windowsPanel || view !== "live";
    context.after(scenes);
    const subtitle = context.querySelector(".hsSubtitle");
    if (subtitle) subtitle.textContent = label[2];
    // Po opuszczeniu ustawień przywracamy komplet pól dla innych trybów
    // interfejsu; wybrana kategoria jest widoczna tylko w module Ustawienia.
    if (view === "settings") setSettingsGroup(activeSettingsGroup);
    if(view==="events"){window.scrollTo({top:0,behavior:"instant"});return;}
    if (["controls", "settings", "live", "diagnostics"].includes(view)) { window.scrollTo({top:0,behavior:"instant"}); return; }
    const target = { live: "desktopHomeGuide", controls: "ctrlBar", settings: "setCard", archive: "dvrCard" }[view];
    if (target) {
      main?.classList.remove("focus-live", "focus-controls", "focus-settings", "focus-archive");
      $(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const diag = $("diagCard");
    if (diag) { diag.hidden = false; diag.open = true; diag.scrollIntoView({ behavior: "smooth", block: "start" }); }
  };
  const viewMemory=createViewMemory({key:'hs-desktop-view-v1',routes:['live','controls','events','archive','settings','diagnostics'],fallback:'live'});
  const renderRoute = view => {
    viewMemory.save(view);
    if(view!=="archive"&&document.body.classList.contains("archiveOpen"))document.dispatchEvent(new Event("hs-close-recordings"));
    if (view === "archive") {
      shell.querySelectorAll("[data-desktop-view]").forEach(button => { const active = button.dataset.desktopView === "archive"; button.classList.toggle("active", active); if (active) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current"); });
      document.dispatchEvent(new Event("hs-open-recordings"));
      return;
    }
    shell.querySelectorAll("[data-desktop-view]").forEach(button => { const active = button.dataset.desktopView === view; button.classList.toggle("active", active); if (active) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current"); });
    openExistingView(view);
  };
  const router = createRouter({ routes: ["live", "controls", "events", "archive", "settings", "diagnostics"], render: renderRoute });
  const setActive = view => router.navigate(view);
  document.addEventListener("hs-open-program-settings", event => {
    if (event.detail?.group === "recording") {
      if (!windowsPanel || main.hidden || document.body.classList.contains("accessPending")) return;
      event.preventDefault();
      setActive("settings");
      const recordingTab = settingsScreen.querySelector('[data-settings-group="recording"]');
      recordingTab?.click();
      recordingTab?.focus({preventScroll:true});
      return;
    }
    event.preventDefault();
    setActive("settings");
  });
  homeGuide.querySelectorAll("[data-home-view]").forEach(button => button.addEventListener("click", () => setActive(button.dataset.homeView)));
  document.addEventListener('hs-panel-ready',()=>{if(router.current==='archive')document.dispatchEvent(new Event('hs-open-recordings'));});
  shell.querySelectorAll("[data-desktop-view]").forEach(button => button.addEventListener("click", () => setActive(button.dataset.desktopView)));
  shell.querySelectorAll("[data-hs-go]").forEach(button => button.addEventListener("click", () => {
    const go = button.dataset.hsGo;
    if (go === "ctrl") { setActive("controls"); setTimeout(() => $("ctrlBar")?.scrollIntoView({ behavior: "smooth", block: "center" }), 0); }
    else if (go === "account") document.querySelector(".topbar .accountActions>button:not(#lockBtn):not(.hsAccount)")?.click();
    else if (go === "schedule") { setActive("settings"); setTimeout(() => settingsScreen.querySelector('[data-settings-group="recording"]')?.click(), 0); }
    else if (go === "map") mapCard.querySelector(".mobileMapOpen").click();
  }));
  document.addEventListener("hs-recordings-closed", () => { if (!windowsPanel || router.current==="archive") setActive("live"); });
  const mountWindowsAccount = (actions, profile, logout) => {
    const footer = document.createElement("div");
    footer.className = "desktopProfileDock";
    footer.innerHTML = `<button type="button" class="desktopProfileTrigger" popovertarget="desktopProfileMenu" aria-label="Menu konta" title="Menu konta">
      <span class="desktopProfileAvatar" aria-hidden="true">${navIcon('<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>')}</span>
      <span class="desktopProfileName">Profil</span>
    </button>
    <div id="desktopProfileMenu" class="desktopProfileMenu" popover aria-label="Konto HOME SECURITY">
      <button type="button" data-profile-action="theme">Zmień motyw</button>
      <button type="button" data-profile-action="profile">Mój profil</button>
      <button type="button" data-profile-action="settings">Ustawienia programu</button>
      <a href="pomoc.html" target="_blank" rel="noopener">Pomoc</a>
      <button type="button" data-profile-action="logout">Wyloguj</button>
    </div>`;
    const menu = footer.querySelector(".desktopProfileMenu");
    const close = () => { if (menu.matches(":popover-open")) menu.hidePopover(); };
    menu.querySelector('[data-profile-action="theme"]').addEventListener("click", () => { close(); $("hsHeadTheme").click(); });
    menu.querySelector('[data-profile-action="profile"]').addEventListener("click", () => { close(); profile.click(); });
    menu.querySelector('[data-profile-action="settings"]').addEventListener("click", () => { close(); setActive("settings"); });
    menu.querySelector("a").addEventListener("click", close);
    menu.querySelector('[data-profile-action="logout"]').addEventListener("click", () => { close(); logout.click(); });
    shell.querySelector(".desktopRailFooter").append(footer);
    const closeWhenLocked = () => { if (main.hidden || document.body.classList.contains("accessPending")) close(); };
    const access = new MutationObserver(closeWhenLocked);
    access.observe(main, { attributes: true, attributeFilter: ["hidden"] });
    access.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    actions.classList.add("desktopAccountMoved");
    document.body.classList.add("desktopAccountInSidebar");
    shell.querySelector('[data-hs-go="account"]').hidden = true;
  };

  const accountMenu = () => {
    const actions = document.querySelector(".topbar .accountActions"), profile = actions?.querySelector("button:not(#lockBtn)"), logout = $("lockBtn");
    if (!actions || !profile) return false;
    if (actions.classList.contains("desktopAccountMoved") || actions.querySelector(".hsAccount")) return true;
    if (document.documentElement.dataset.clientRuntime === "windows" && logout && typeof HTMLElement.prototype.showPopover === "function") {
      mountWindowsAccount(actions, profile, logout);
      return true;
    }
    profile.hidden = true; 
    const trigger = document.createElement("button"); trigger.type = "button"; trigger.className = "hsAccount"; trigger.setAttribute("aria-haspopup", "menu"); trigger.setAttribute("aria-expanded", "false");
    trigger.innerHTML = '<span class="hsAvatar" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8.5" r="4.5"/><path d="M3.5 21c1.4-4.6 4.6-7 8.5-7s7.1 2.4 8.5 7Z"/></svg></span><span><b>Administrator</b><small>Konto główne</small></span><i class="hsChevron" aria-hidden="true"></i>';
    const menu = document.createElement("div"); menu.className = "hsAccountMenu"; menu.setAttribute("role", "menu"); menu.hidden = true;
    menu.innerHTML = '<button type="button" role="menuitem" data-act="profile">Mój profil</button><button type="button" role="menuitem" data-act="logout">Wyloguj</button>';
    const close = () => { menu.hidden = true; trigger.setAttribute("aria-expanded", "false"); };
    trigger.addEventListener("click", event => { event.stopPropagation(); menu.hidden = !menu.hidden; trigger.setAttribute("aria-expanded", String(!menu.hidden)); });
    menu.addEventListener("click", event => { const act = event.target.closest("[data-act]")?.dataset.act; close(); if (act === "profile") profile.click(); if (act === "logout") logout?.click(); });
    document.addEventListener("click", event => { if (!menu.hidden && !menu.contains(event.target)) close(); });
    document.addEventListener("keydown", event => { if (event.key === "Escape") close(); });
    actions.append(trigger, menu); return true;
  };
  if (!accountMenu()) { const t = setInterval(() => { if (accountMenu()) clearInterval(t); }, 500); setTimeout(() => clearInterval(t), 30000); }
  shell.querySelectorAll("[data-desktop-view]").forEach(button => { button.title = button.querySelector("b").textContent; });

  const sync = () => {
    const live = $("topStatus");
    const mode = $("systemMode");
    const isLive = live?.classList.contains("live");
    $("desktopLiveDot")?.classList.toggle("live", Boolean(isLive));
    if ($("desktopLiveState")) $("desktopLiveState").textContent = isLive ? "Transmisja aktywna" : "Brak transmisji";
    if ($("desktopLiveDetail")) $("desktopLiveDetail").textContent = mode?.textContent?.trim() || live?.textContent?.trim() || "Sprawdzam stan…";
    const choices = $("cameraSelect")?.options;
    const count = choices ? Array.from(choices).filter(option => option.value).length : 0;
    if ($("desktopCameraCount")) $("desktopCameraCount").textContent = cameraWorkspace ? `Kamery: ${cameraWorkspace.catalog.list().length+1}` : `Wykryte źródła: ${count}`;
    if ($("desktopSummaryCamera")) $("desktopSummaryCamera").textContent = cameraWorkspace ? `${cameraWorkspace.catalog.list().length+1} skonfigurowanych` : `${count} wykrytych źródeł`;
    if ($("desktopSummaryStatus")) $("desktopSummaryStatus").textContent = isLive ? "System online" : "Oczekiwanie na transmisję";
    const recordingState=systemStore.read('recording',45000),storageState=systemStore.read('storage',90000);
    const recordingLabels={recording:'Nagrywanie aktywne',waiting:'Oczekiwanie / harmonogram',idle:'Zapis zatrzymany',stopped:'Zapis zatrzymany',disabled:'Zapis wyłączony',error:'Błąd zapisu'};
    if ($("desktopSummaryRecording")) $("desktopSummaryRecording").textContent = recordingState.freshness==='fresh'?(recordingLabels[recordingState.status]||'Stan niepotwierdzony'):'Brak aktualnych danych';
    $("desktopSummaryLastFile").textContent=recordingState.lastFile?`Ostatni plik: ${recordingState.lastFile}`:'Nie potwierdzono zapisu pliku';
    $("desktopSummaryStorage").textContent=storageState.name||storageState.folderName||'Brak danych o folderze';
    $("desktopSummaryStorageDetail").textContent=storageState.message||({ready:'Dostęp do zapisu potwierdzony',permission_required:'Wymaga zatwierdzenia dostępu',error:'Błąd dostępu do folderu'}[storageState.status]||'Brak aktualnej telemetrii folderu');
    const operation=operatorStatus({isLive,recording:systemStore.read('recording',45000),storage:systemStore.read('storage',90000)});
    if ($("desktopTopStatusText")) $("desktopTopStatusText").textContent = operation.text;
    const homeOperation = $("desktopHomeOperation");
    if (homeOperation && homeOperation.textContent !== operation.text) homeOperation.textContent = operation.text;
    desktopTopStatus.classList.toggle("live", operation.severity==='active');
    desktopTopStatus.classList.toggle("warning", operation.severity==='warning');
    const mediaSettings = document.querySelector("#video")?.srcObject?.getVideoTracks?.()[0]?.getSettings?.() || {};
    if ($("desktopSettingsDevice")) $("desktopSettingsDevice").textContent = `Kamera: ${mediaSettings.deviceId ? "PC Camera" : "brak transmisji"}`;
    if ($("desktopSettingsResolution")) $("desktopSettingsResolution").textContent = mediaSettings.width && mediaSettings.height ? `${mediaSettings.width} × ${mediaSettings.height}` : "Rozdzielczość: —";
    if ($("desktopSettingsFps")) $("desktopSettingsFps").textContent = mediaSettings.frameRate ? `${Math.round(mediaSettings.frameRate)} FPS` : "FPS: —";
    const events = systemStore.read("cameraEvents").items || [];
    if ($("desktopEventCount")) $("desktopEventCount").textContent = events.length ? `${events.length} zdarzeń` : "Brak zdarzeń";
  };
  // Obserwujemy wyłącznie prawdziwe źródła stanu. Obserwowanie całego body
  // powodowałoby pętlę, bo sync() zmienia klasę własnej ikonki w sidebarze.
  const statusObserver = new MutationObserver(sync);
  [$("topStatus"), $("systemMode")].filter(Boolean).forEach(node => statusObserver.observe(node, {
    subtree: true, characterData: true, childList: true, attributes: true, attributeFilter: ["class"]
  }));
  sync();
  const stopStatusUpdates=systemStore.subscribe(sync);
  const statusFreshnessTimer=setInterval(sync,15000);
  window.addEventListener('pagehide',event=>{if(!event.persisted){stopStatusUpdates();clearInterval(statusFreshnessTimer);statusObserver.disconnect();}});

  const collapse = $("desktopCollapse");
  const savedSidebar = localStorage.getItem("home-security-desktop-sidebar");
  const collapsed = savedSidebar === "collapsed" || (windowsPanel && savedSidebar === null && innerWidth < 1050);
  document.documentElement.classList.toggle("desktopSidebarCollapsed", collapsed);
  const paintCollapse = () => {
    const isCollapsed = document.documentElement.classList.contains("desktopSidebarCollapsed");
    if (!collapse) return;
    const label = isCollapsed ? "Rozwiń menu" : "Zwiń menu";
    if (windowsPanel) {
      collapse.innerHTML = navIcon('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M9 5v14"/>');
      collapse.setAttribute("aria-expanded", String(!isCollapsed));
    } else {
      collapse.textContent = isCollapsed ? "›" : "‹";
    }
    collapse.setAttribute("aria-label", label);
    collapse.title = label;
  };
  paintCollapse();
  collapse?.addEventListener("click", () => {
    const next = !document.documentElement.classList.contains("desktopSidebarCollapsed");
    document.documentElement.classList.toggle("desktopSidebarCollapsed", next);
    localStorage.setItem("home-security-desktop-sidebar", next ? "collapsed" : "expanded");
    paintCollapse();
  });

  $("desktopOpenLive")?.addEventListener("click", () => {
    if (!cameraWorkspace?.openSelectedFullscreen()) $("fullBtn")?.click();
  });
  $("desktopSearchInput")?.addEventListener("input", event => {
    const term = String(event.target.value || "").trim().toLocaleLowerCase("pl-PL");
    document.querySelectorAll("#viewEvents li,#pcEvents li,.recList li").forEach(item => {
      item.hidden = Boolean(term) && !item.textContent.toLocaleLowerCase("pl-PL").includes(term);
    });
  });

  let resizing = false;
  resize.addEventListener("pointerdown", event => { resizing = true; resize.setPointerCapture(event.pointerId); document.body.classList.add("desktopResizing"); });
  resize.addEventListener("pointermove", event => {
    if (!resizing) return;
    const width = Math.max(300, Math.min(520, window.innerWidth - event.clientX - 18));
    document.documentElement.style.setProperty("--desktop-right-width", `${width}px`);
    localStorage.setItem("home-security-desktop-right", String(width));
  });
  const stopResize = () => { resizing = false; document.body.classList.remove("desktopResizing"); };
  resize.addEventListener("pointerup", stopResize); resize.addEventListener("pointercancel", stopResize);
  const storedWidth = Number(localStorage.getItem("home-security-desktop-right"));
  if (storedWidth >= 300 && storedWidth <= 520) document.documentElement.style.setProperty("--desktop-right-width", `${storedWidth}px`);

  window.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      if (main.hidden || document.body.classList.contains("accessPending")) return;
      event.preventDefault();
      const quickSearch = $("desktopQuickSearch");
      if (quickSearch && !quickSearch.matches(":popover-open")) quickSearch.showPopover();
      $("desktopSearchInput")?.focus();
      return;
    }
    if (event.key === "Escape") {
      if (!shell.querySelector(":popover-open")) setActive("live");
      return;
    }
    if (event.ctrlKey || event.metaKey || event.target.matches("input,select,textarea")) return;
    const view = { 1: "live", 2: "controls", 3: "archive", 5: "diagnostics", 6: "events" }[event.key];
    if (view && (event.altKey || !event.shiftKey)) { event.preventDefault(); setActive(view); }
  });

  // Link z `view=settings` otwiera od razu właściwy ekran — jest przydatny
  // dla skrótu aplikacji i eliminuje ryzyko, że użytkownik zostanie na
  // starym pulpicie po aktualizacji. Bez parametru zachowujemy Pulpit.
  const initialView = viewMemory.read(routeParams.get('view'));
  setActive(initialView);
  if (windowsPanel) {
    document.addEventListener("hs-windows-language-change", paintClock);
    mountWindowsLocale();
  }
}
