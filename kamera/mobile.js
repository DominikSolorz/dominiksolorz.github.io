import {detailLabel} from "./mobile-detail-language.mjs?v=1";
import {toolLabel} from "./mobile-tools-language.mjs?v=1";
// HOME SECURITY Mobile: osobny układ PWA dla właściciela.
// Przełącza tylko widoki istniejącej strony — transmisja i nagrywanie działają dalej.
// index.html wybiera tryb urządzenia przed narysowaniem strony. To obejmuje
// aplikację instalowaną oraz zwykły Chrome na telefonie/tablecie.
import { createMobileLanguage, languages as phoneLanguages } from "./mobile-ui-language.mjs?v=1";
import { createRouter } from "./core/router.mjs";
import { mountMobileCameraFrame } from './mobile-camera-frame.mjs?v=1';
import { mountMobileCameraInfo } from './mobile-camera-status.mjs?v=1';
import { createViewMemory } from './core/view-memory.mjs?v=1';
import { mountEventWorkspace, mountDiagnosticWorkspace } from "./workspace-panels.mjs?v=6";
import { mountLocationMap } from "./mobile-map.mjs?v=9";
import { ICONS, mountLiveOverlay } from "./home-dashboard.mjs?v=3";
import { systemStore } from "./core/store.mjs";
import { mirrorLivePreview } from "./workspace-panels.mjs?v=6";
import { mountLiveRewind } from "./live-rewind-ui.mjs?v=4";
// „Łączenie…” mówi więcej: z czym się łączymy (pomysł z rundy Replit).
const clarifyConnectionText=()=>{const node=document.getElementById("placeholder");if(!node)return;const fix=()=>{if(node.textContent.trim()==="Łączenie…")node.textContent="Łączenie z komputerem z kamerą…";};const watch=new MutationObserver(fix);watch.observe(node,{childList:true,characterData:true,subtree:true});fix();window.addEventListener("pagehide",()=>watch.disconnect(),{once:true});};
const isMobileOwnerApp = document.documentElement.classList.contains("mobileOwnerMode");
const isNativeShell = /HomeSecurityNative/i.test(navigator.userAgent);

if (isMobileOwnerApp) {
  const byId = id => document.getElementById(id);
  const app = byId("app");
  const phoneLanguage=createMobileLanguage({location,history,storage:()=>window.localStorage,native:isNativeShell});
  const tool=(key)=>toolLabel(phoneLanguage.language,key);
  document.body.classList.add("mobileOwnerMode");
  document.querySelectorAll('#authDialog .authBrand img, #lock .pinLogo img').forEach(image => {
    image.src = 'assets/hs-logo.webp';
    image.alt = 'HOME SECURITY';
  });
  const disposeCameraFrame=mountMobileCameraFrame(byId('stage'),byId('video'));
  clarifyConnectionText();
  window.addEventListener('pagehide',event=>{if(!event.persisted)disposeCameraFrame();});
  const cameraInfo=mountMobileCameraInfo({stage:byId('stage'),video:byId('video'),statusNode:byId('topStatus')});
  // Keep original media/control nodes: changing orientation must never reopen the camera.
  const zoomControls=byId('zoomBar');
  if(zoomControls){zoomControls.classList.add('mobileZoomControls');byId('stage').after(zoomControls);}
  const listeningControls=byId('audioHud');
  if(listeningControls){listeningControls.classList.add('mobileListeningControls');(zoomControls||byId('stage')).after(listeningControls);}
  byId('watchPanel')?.after(cameraInfo.element);
  const infoToggle=document.createElement('button');
  infoToggle.type='button';infoToggle.className='mobileCameraInfoToggle';infoToggle.textContent='Szczegóły';
  infoToggle.setAttribute('aria-expanded','false');infoToggle.setAttribute('aria-label','Pokaż szczegóły kamery');
  infoToggle.addEventListener('click',()=>{const expanded=cameraInfo.element.classList.toggle('expanded');infoToggle.setAttribute('aria-expanded',String(expanded));infoToggle.textContent=expanded?'Zwiń':'Szczegóły';});
  cameraInfo.element.append(infoToggle);
  window.addEventListener('pagehide',event=>{if(!event.persisted)cameraInfo.dispose();});

  const mobileHeader = document.createElement("section");
  mobileHeader.className = "mobileAppHeader";
  mobileHeader.innerHTML = `
    <button id="mobileMenuBtn" type="button" aria-label="Otwórz menu" aria-controls="mobileSideMenu" aria-haspopup="dialog" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
    <div class="mobileBrandBlock"><img class="mobileBrandLogo" src="assets/hs-logo.webp" width="48" height="48" alt="HOME SECURITY"><div><span class="mobileBrandName">HOME <b>SECURITY</b></span><small class="mobileBrandSub">System Monitoringu Domowego</small><h1 id="mobilePageTitle">Pulpit</h1><p class="mobileOnlineLine"><i></i><span id="mobileOnline">Sprawdzam połączenie…</span></p></div></div>
    <div class="hsHeadActions"><button id="hsPhoneBell" class="hsPhoneBell" type="button" aria-label="Zdarzenia">${ICONS.bell}<span id="hsPhoneBellBadge" class="hsPhoneBadge" hidden>0</span></button><button id="hsPhoneAvatar" class="hsPhoneAvatar" type="button" data-open-mobile-profile aria-label="Mój profil"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="9" r="3.6"/><path d="M5.5 19.5c1.3-3.3 3.8-4.8 6.5-4.8s5.2 1.5 6.5 4.8"/></svg></button></div>`;
  app?.insertBefore(mobileHeader, app.firstChild);
  // Awatar w nagłówku pokazuje zdjęcie profilu, gdy użytkownik je dodał (zdarzenie z profilu / po zalogowaniu).
  document.addEventListener("hs-profile-avatar", event => {
    const button = byId("hsPhoneAvatar"), url = String(event.detail?.url || "");
    if (!button) return;
    button.classList.toggle("hasPhoto", Boolean(url));
    button.style.backgroundImage = url ? `url("${url.replace(/"/g, "%22")}")` : "";
  });
  const makePage = (id, title, intro, content) => {
    const page = document.createElement('section');
    page.id = id; page.className = 'mobileFunctionPage mobileHidden';
    page.innerHTML = `<header class="mobileFunctionHeading"><h2>${title}</h2><p>${intro}</p></header>${content}`;
    document.querySelector('.mainCol')?.append(page);
    return page;
  };
  const menuPage = makePage('mobileMenuPage','Menu','Wybierz funkcję. Każda otwiera osobny ekran.',`
    <div class="mobileFunctionLinks">
      <button type="button" data-open-mobile-view="home">Monitoring <span>›</span></button>
      <button type="button" data-open-mobile-profile>Mój profil <span>›</span></button>
      <button type="button" data-open-mobile-view="camera">Kamery <span>›</span></button>
      <button type="button" data-open-mobile-view="recordings">Nagrania <span>›</span></button>
      <button type="button" data-open-mobile-view="alerts">Zdarzenia <span>›</span></button>
      <button type="button" data-open-mobile-map>Mapa <span>›</span></button>
      <button type="button" data-open-mobile-view="cloud">Chmura i miejsce zapisu <span>›</span></button>
      <button type="button" data-open-mobile-view="appearance">Wygląd i urządzenie <span>›</span></button>
      <button type="button" data-open-mobile-view="updates">Aktualizacje i wersja <span>›</span></button>
      <button type="button" data-open-mobile-view="playback">Mini-okno kamery <span>›</span></button>
      <a href="https://dominiksolorz.github.io/kamera/dokumenty.html" target="_blank" rel="noopener">Instrukcja i dokumenty ↗</a>
      <a href="https://dominiksolorz.github.io/kamera/usun-konto.html" target="_blank" rel="noopener">Usuń konto i dane ↗</a>
    </div><div class="mobileAccountOptions"></div>`);
  const menuTrigger = byId('mobileMenuBtn');
  const menuDrawer = document.createElement('dialog');
  menuDrawer.id = 'mobileSideMenu';
  menuDrawer.setAttribute('aria-labelledby', 'mobileSideMenuTitle');
  menuDrawer.innerHTML = '<header class="mobileDrawerHead"><h2 id="mobileSideMenuTitle">Menu</h2><button type="button" class="mobileDrawerClose" aria-label="Zamknij menu" autofocus>×</button></header>';
  menuDrawer.append(menuPage.querySelector('.mobileFunctionLinks').cloneNode(true));
  const drawerLinks = menuDrawer.querySelector('.mobileFunctionLinks');
  const drawerLogout = document.createElement('button');
  drawerLogout.type = 'button';
  drawerLogout.id = 'mobileDrawerLogout';
  drawerLogout.hidden = true;
  drawerLogout.textContent = 'Wyloguj się';
  drawerLinks.prepend(drawerLogout);
  const originalLogout = byId('lockBtn');
  // The drawer runs the same confirmed, local sign-out as the account controls.
  // Never run it in a public receiver link or before the owner has unlocked.
  drawerLogout.addEventListener('click', () => {
    if (drawerLogout.hidden || drawerLogout.disabled || app.hidden) return;
    if (menuDrawer.open) menuDrawer.close();
    originalLogout.click();
  });
  const cardIcons={home:ICONS.home,camera:ICONS.camera,recordings:ICONS.play,alerts:ICONS.bell,cloud:ICONS.storage,appearance:ICONS.gear,updates:ICONS.calendar,playback:ICONS.full};
  for (const card of menuPage.querySelectorAll('.mobileFunctionLinks > button')) {
    const icon=document.createElement('span');
    icon.className='mobileMenuTileIcon';icon.setAttribute('aria-hidden','true');
    icon.innerHTML=cardIcons[card.dataset.openMobileView] || (card.hasAttribute('data-open-mobile-profile') ? ICONS.shield : ICONS.signal);
    card.append(icon);
  }
  app.append(menuDrawer);
  menuDrawer.querySelector('.mobileDrawerClose').addEventListener('click', () => menuDrawer.close());
  menuDrawer.addEventListener('close', () => {
    menuTrigger.setAttribute('aria-expanded', 'false');
    if (!app.hidden && document.activeElement === document.body) menuTrigger.focus();
  });
  menuDrawer.addEventListener('click', event => {
    if (event.target.closest('button,a') && event.target !== menuDrawer) {
      if (!event.target.closest('.mobileDrawerClose') && menuDrawer.open) menuDrawer.close();
    } else if (event.target === menuDrawer) {
      const r = menuDrawer.getBoundingClientRect();
      if (event.clientX > r.right || event.clientX < r.left || event.clientY > r.bottom || event.clientY < r.top) menuDrawer.close();
    }
  });
  const drawerGuard = new MutationObserver(() => { if (app.hidden && menuDrawer.open) menuDrawer.close(); });
  drawerGuard.observe(app, { attributes:true, attributeFilter:['hidden'] });
  const updatesPage = makePage('mobileUpdatesPage','Aktualizacje','Sprawdź dostępność nowej wersji panelu.',
    '<p id="mobileBuild"></p><button type="button" data-web-update>Sprawdź aktualizacje</button><p id="mobileUpdateStatus" role="status" aria-live="polite"></p><button type="button" data-open-project-gallery>Projekty interfejsu</button>');
  makePage('mobilePlaybackPage','Mini-okno kamery','Ustaw zachowanie podglądu po przełączeniu aplikacji.','<div class="mobileOptionsBody"></div>');
  // Retain the original profile/logout controls and their security handlers.
  const accountOptions=menuPage.querySelector('.mobileAccountOptions');
  const accountNav = document.querySelector('.topbar .nav');
  const moveAccountActions = () => {
    const actions = (mobileHeader.querySelector('.accountActions') || accountNav?.querySelector('.accountActions'));
    if (actions) accountOptions.append(actions);
    drawerLogout.hidden = !originalLogout?.closest('.accountActions') || originalLogout.hidden;
    drawerLogout.disabled = Boolean(originalLogout?.disabled);
  };
  const accountObserver = new MutationObserver(moveAccountActions);
  accountObserver.observe(mobileHeader, { childList: true });
  if (accountNav) accountObserver.observe(accountNav, { childList: true });
  if (originalLogout) accountObserver.observe(originalLogout, { attributes: true, attributeFilter: ['hidden', 'disabled'] });
  moveAccountActions();
  window.addEventListener('pagehide',event=>{if(!event.persisted)accountObserver.disconnect();});
  const platformName=({android:'Android',ios:'iPhone / iPad'})[document.documentElement.dataset.phonePlatform]||'Telefon';
  byId('mobileBuild').textContent=`Panel ${document.querySelector('meta[name="home-security-build"]')?.content||'—'} · ${platformName}`;
  updatesPage.querySelector('[data-web-update]').addEventListener('click',()=>document.dispatchEvent(new Event('hs-check-web-update')));
  document.dispatchEvent(new Event('hs-web-update-ui-ready'));
  const backHome=document.createElement('button');
  backHome.type='button';backHome.id='mobileBackHome';backHome.hidden=true;
  backHome.setAttribute('aria-label','Wstecz');
  backHome.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg><span class="hsSrOnly">Wstecz</span>';
  const headerControls = document.createElement('div');
  headerControls.className = 'mobileHeaderControls';
  menuTrigger.before(headerControls);
  headerControls.append(menuTrigger, backHome);

  const deviceSheet = document.createElement("section");
  deviceSheet.id = "mobileAppearancePage";
  deviceSheet.className = "mobileFunctionPage mobileAppearance mobileHidden";

  deviceSheet.innerHTML = `
    <div class="deviceLayoutCard" aria-labelledby="deviceLayoutTitle">
      <p>UKŁAD APLIKACJI</p><h2 id="deviceLayoutTitle">Na czym oglądasz?</h2>
      <span>Zmienia się tylko wielkość i układ ekranu. Nadajnik kamery pozostaje w programie Windows.</span>
      <div>
        <button type="button" data-ui-mode="auto"><b>↔</b><strong>Automatycznie</strong><small>dopasuj do tego urządzenia i ekranu — zalecane</small></button>
        <button type="button" data-ui-mode="phone"><b>▯</b><strong>Telefon</strong><small>duży obraz, osobne ekrany, obsługa dotykiem</small></button>
        <button type="button" data-ui-mode="computer"><b>▣</b><strong>Komputer</strong><small>panel boczny, pełny pulpit i więcej informacji</small></button>
      </div>
    </div>
    <div class="deviceLayoutCard" aria-labelledby="deviceThemeTitle">
      <p>MOTYW</p><h2 id="deviceThemeTitle">Ciemny czy jasny?</h2>
      <span>Zmienia tylko kolory panelu na tym urządzeniu.</span>
      <div>
        <button type="button" data-theme-mode="dark"><b>☾</b><strong>Ciemny</strong><small>czarny z czerwonymi akcentami — wygodny nocą</small></button>
        <button type="button" data-theme-mode="light"><b>☀</b><strong>Jasny</strong><small>biały z czerwonymi akcentami — czytelny w dzień</small></button>
      </div>
    </div>`;
  document.querySelector(".mainCol")?.append(deviceSheet);
  deviceSheet.addEventListener("click", event => {
    const themeButton = event.target.closest("[data-theme-mode]");
    if (themeButton) {
      const light = themeButton.dataset.themeMode === "light";
      document.documentElement.classList.toggle("hsLight", light);
      try { localStorage.setItem("hs-theme-v1", light ? "light" : "dark"); } catch (_) { /* tryb prywatny */ }
      return;
    }
    const button = event.target.closest("[data-ui-mode]");
    if (!button) return;
    const automatic = button.dataset.uiMode === "auto";
    try {
      localStorage.setItem("hs-layout-mode-v2", automatic ? "auto" : "manual");
      localStorage.setItem("hs-layout-choice-v2", automatic ? "" : button.dataset.uiMode);
    } catch (_) { /* tryb prywatny */ }
    const url = new URL(location.href);
    ["ui", "view", "desktop"].forEach(key=>url.searchParams.delete(key));
    url.searchParams.set("layout", automatic ? "auto" : "manual");
    if (!automatic) url.searchParams.set("ui", button.dataset.uiMode);
    location.assign(url.toString());
  });

  // Jedna brama do ustawień. Kategorie pokazują wyłącznie elementy, których dotyczą;
  // nie są kopią ekranów rozmieszczoną pod podglądem.
  const settingsHome = document.createElement("section");
  settingsHome.id = "mobileSettingsHome";
  settingsHome.className = "mobileSettingsHome";
  settingsHome.innerHTML = `
    <header class="settingsTitle"><div><h2>Ustawienia</h2><p>Dostosuj swój system</p></div></header>
    <div class="mobileSettingCategories">
      <button type="button" data-setting-section="controls"><b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/></svg></b><span><strong>Urządzenia i kamery</strong><small>Połączone źródła obrazu</small></span><i>›</i></button>
      <button type="button" data-setting-section="image"><b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3.2"/><path d="M7 8h.01"/></svg></b><span><strong>Obraz i dźwięk</strong><small>Jakość, mikrofon i odsłuch</small></span><i>›</i></button>
      <button type="button" data-setting-section="recording"><b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/></svg></b><span><strong>Nagrywanie i archiwum</strong><small>Zapis i przechowywanie</small></span><i>›</i></button>
      <button type="button" data-settings-events><b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg></b><span><strong>Powiadomienia</strong><small>Zdarzenia i alerty</small></span><i>›</i></button>
      <button type="button" data-settings-remote><b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg></b><span><strong>Dostęp zdalny</strong><small>Komputer i połączenia</small></span><i>›</i></button>
      <button type="button" data-settings-account><b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6z"/><rect x="9" y="10.5" width="6" height="5" rx="1"/><path d="M10.2 10.5V9a1.8 1.8 0 0 1 3.6 0v1.5"/></svg></b><span><strong>Bezpieczeństwo</strong><small>Konto i kod PIN</small></span><i>›</i></button>
      <a href="https://dominiksolorz.github.io/kamera/dokumenty.html" target="_blank" rel="noopener"><b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4"/><path d="M9.5 12h6M9.5 15.5h6"/></svg></b><span><strong>Prywatność i dokumenty</strong><small>Zgody i informacje</small></span><i>›</i></a>
    </div>
    <button id="deviceLayoutBtn" type="button" class="settingsAbout" data-open-mobile-view="appearance">Wygląd i urządzenie <span>›</span></button>
    <button type="button" class="settingsAbout" data-setting-section="system">ⓘ Informacje o aplikacji <span>›</span></button>
    <p class="settingsVersion">HOME SECURITY · ustawienia konta i urządzeń</p>`;
  document.querySelector(".mainCol")?.append(settingsHome);
  const backSettings = document.createElement("button");
  backSettings.type = "button";
  backSettings.className = "mobileSettingsBack";
  backSettings.setAttribute("aria-label", "Kategorie ustawień");
  backSettings.innerHTML = backHome.innerHTML.replace("Wstecz", "Kategorie ustawień");
  const mediaTabs = document.createElement("div");
  mediaTabs.className = "mobileMediaTabs";
  mediaTabs.innerHTML = '<button type="button" data-setting-section="image">Obraz</button><button type="button" data-setting-section="sound">Dźwięk</button>';
  document.querySelector(".mainCol")?.prepend(mediaTabs);
  headerControls.append(backSettings);
  backSettings.addEventListener("click", () => { document.body.dataset.mobileSettings = "root"; paintMobileTitle("settings"); });

  const overview = document.createElement("section");
  overview.id = "mobileOverview";
  overview.className = "mobileOverview mobileHidden";
  overview.innerHTML = `
    <section class="hsPhoneLive hsOnlyLive" data-frame="fill" aria-labelledby="hsPhoneLiveTitle">
      <h2 id="hsPhoneLiveTitle" class="hsSrOnly">Podgląd kamery na żywo</h2>
      <button type="button" class="hsPhoneLiveTile" id="hsPhoneLiveTile" aria-label="Włącz podgląd" aria-pressed="false">
        <video muted playsinline autoplay hidden></video>
        <span class="hsPhoneLiveEmpty"><span class="hsPlay">${ICONS.play}</span><b id="hsHomePreviewAction">Włącz podgląd</b><small id="hsHomePreviewStatus" aria-live="polite"></small></span>
        <span class="hsChip"><i class="hsDot" id="hsPhoneCamDot"></i>Kamera główna</span><span class="hsLiveBadge" id="hsPhoneLiveBadge" hidden>• NA ŻYWO</span>
      </button>
      <div class="hsHomeSound" id="hsHomeSound" role="group" aria-label="Dźwięk podglądu" hidden>
        <div class="hsHomeSoundButtons">
          <button type="button" id="hsHomeListen" aria-label="Włącz odsłuch" title="Włącz odsłuch" aria-pressed="false" aria-describedby="hsHomeSoundStatus" disabled><span aria-hidden="true">🔈</span></button>
          <button type="button" id="hsHomeTalk" aria-label="Rozmawiaj z komputerem" title="Rozmawiaj z komputerem" aria-pressed="false" aria-describedby="hsHomeSoundStatus" disabled><span aria-hidden="true">🎙</span></button>
        </div><span id="hsHomeSoundStatus" role="status"></span>
      </div>
      <button type="button" class="hsHomeStop" id="hsHomeStop" aria-label="Zatrzymaj podgląd na tym urządzeniu" hidden>Zatrzymaj</button>
      <button type="button" class="hsHomeZoomReset" id="hsHomeZoomReset" aria-label="Wyzeruj przybliżenie" hidden>1×</button>
      <button type="button" class="hsHomeFrameToggle" id="hsHomeFrameToggle" aria-pressed="false" aria-label="Pokaż cały kadr" hidden>Cały kadr</button>
      <button type="button" class="hsHomeFullscreen" id="hsHomeFullscreen" aria-pressed="false" aria-label="Pełny ekran" title="Pełny ekran" disabled>${ICONS.full}</button>
    </section>`;
  const mapCard = mountLocationMap();
  mapCard.classList.add("hsPhoneMapCard");
  app.append(mapCard);
  document.querySelector(".mainCol")?.prepend(overview);
  const homeTile=byId("hsPhoneLiveTile");
  const homePlaceholder=overview.querySelector(".hsPhoneLiveEmpty");
  const homeFrame=byId("hsHomeFrameToggle");
  const homeArea=homeFrame.parentElement;
  const rewindUI=mountLiveRewind({target:homeArea,
    read:at=>new Promise((resolve,reject)=>{
      let handled=false;
      document.dispatchEvent(new CustomEvent("hs-live-rewind-read",{detail:{at,reply:result=>{handled=true;resolve(result);}}}));
      if(!handled)reject(Error("Panel nie jest jeszcze połączony."));
    }),
    onReview:on=>{if(on)document.dispatchEvent(new Event("hs-live-rewind-review"));},
    onArchive:()=>setView("recordings")
  });
  const homeVideo=homeTile.querySelector("video");
  homeVideo.id="hsHomeLiveVideo";
  const homeFullscreen=byId("hsHomeFullscreen");
  const homeZoomReset=byId("hsHomeZoomReset");
  const zoom={scale:1,x:0,y:0};
  const fingers=new Map();
  let gesture=null,ignoreTouchClick=false;
  const bound=(n,max)=>Math.max(-max,Math.min(max,n));
  const applyZoom=(scale,x,y)=>{
    const box=homeTile.getBoundingClientRect();
    zoom.scale=Math.max(1,Math.min(4,scale));
    zoom.x=bound(x,box.width*(zoom.scale-1)/2);
    zoom.y=bound(y,box.height*(zoom.scale-1)/2);
    homeVideo.style.setProperty("--hs-home-zoom",`translate(${zoom.x}px,${zoom.y}px) scale(${zoom.scale})`);
    homeArea.dataset.zoomed=String(zoom.scale>1);
    homeZoomReset.hidden=zoom.scale<=1;
  };
  const resetZoom=()=>{
    fingers.clear();
    gesture=null;
    applyZoom(1,0,0);
  };
  const readFingers=()=>{
    const [a,b]=fingers.values();
    if(!a) return null;
    const rect=homeTile.getBoundingClientRect();
    return {
      x:(b?(a.x+b.x)/2:a.x)-rect.left-rect.width/2,
      y:(b?(a.y+b.y)/2:a.y)-rect.top-rect.height/2,
      distance:b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0
    };
  };
  const startGesture=()=>{
    const point=readFingers();
    gesture=point?{...point,...{scale:zoom.scale,zoomX:zoom.x,zoomY:zoom.y}}:null;
  };
  homeTile.addEventListener("pointerdown",event=>{
    if(event.pointerType!=="touch")return;
    if(!fingers.size)ignoreTouchClick=false;
    if(homeArea.dataset.gestures!=="true" || fingers.size>=2)return;
    fingers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    try { homeTile.setPointerCapture(event.pointerId); } catch (_) { /* capture is optional */ }
    if(fingers.size===2)ignoreTouchClick=true;
    startGesture();
  });
  homeTile.addEventListener("pointermove",event=>{
    if(!fingers.has(event.pointerId)||!gesture)return;
    fingers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    const p=readFingers();
    const moved=Math.abs(p.x-gesture.x)>5||Math.abs(p.y-gesture.y)>5;
    if(gesture.distance&&p.distance){
      const next=Math.max(1,Math.min(4,gesture.scale*p.distance/gesture.distance));
      const ratio=next/gesture.scale;
      applyZoom(next,p.x-(gesture.x-gesture.zoomX)*ratio,p.y-(gesture.y-gesture.zoomY)*ratio);
    }else if(moved||ignoreTouchClick){
      ignoreTouchClick=true;
      if(zoom.scale>1)applyZoom(gesture.scale,gesture.zoomX+p.x-gesture.x,gesture.zoomY+p.y-gesture.y);
    }
  });
  const endGesture=event=>{
    if(fingers.delete(event.pointerId))startGesture();
  };
  for(const name of ["pointerup","pointercancel","lostpointercapture"])homeTile.addEventListener(name,endGesture);
  homeZoomReset.style.touchAction="manipulation";
  let resetTouch=null;
  homeZoomReset.addEventListener("pointerdown",event=>{
    if(event.pointerType==="touch")resetTouch={id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  homeZoomReset.addEventListener("pointercancel",()=>{resetTouch=null;});
  homeZoomReset.addEventListener("pointerup",event=>{
    const touch=resetTouch;
    resetTouch=null;
    if(touch?.id===event.pointerId && Math.hypot(event.clientX-touch.x,event.clientY-touch.y)<=8){
      event.preventDefault();
      resetZoom();
    }
  });
  homeZoomReset.addEventListener("click",resetZoom);
  window.addEventListener("resize",()=>{ if(zoom.scale>1)resetZoom(); });
  const inHomeFullscreen=()=>document.fullscreenElement===homeArea ||
    Boolean(homeVideo.webkitDisplayingFullscreen) || homeArea.classList.contains("hsHomeInFullscreen");
  const syncFullscreen=()=>{
    const active=inHomeFullscreen();
    const label=tool(active?"exitFull":"full");
    homeFullscreen.setAttribute("aria-label",label);
    homeFullscreen.setAttribute("aria-pressed",String(active));
    homeFullscreen.title=label;
  };
  const fullFallback=(active)=>{
    homeArea.classList.toggle("hsHomeInFullscreen",active);
    syncFullscreen();
  };
  const leaveHomeFullscreen=()=>{
    if(document.fullscreenElement===homeArea) void document.exitFullscreen().catch(()=>{});
    else if(homeVideo.webkitDisplayingFullscreen && typeof homeVideo.webkitExitFullscreen==="function") {
      try { homeVideo.webkitExitFullscreen(); } catch (_) { /* browser handles its native player */ }
    } else fullFallback(false);
  };
  homeFullscreen.addEventListener("click",()=>{
    if(inHomeFullscreen()) { leaveHomeFullscreen(); return; }
    if(homeFullscreen.disabled || app.hidden) return;
    if(document.fullscreenEnabled && typeof homeArea.requestFullscreen==="function") {
      try {
        Promise.resolve(homeArea.requestFullscreen()).catch(()=>{
          if(!app.hidden && document.body.dataset.mobileView==="home" && !homeFullscreen.disabled) fullFallback(true);
        });
        return;
      } catch (_) { /* unsupported for this embedding */ }
    }
    // The native iOS player cannot preserve the app’s gesture controls.
    if(!navigator.maxTouchPoints && typeof homeVideo.webkitEnterFullscreen==="function" && homeVideo.webkitSupportsFullscreen!==false && homeVideo.readyState>=1) {
      try { homeVideo.webkitEnterFullscreen(); return; } catch (_) { /* use the app viewport */ }
    }
    fullFallback(true);
  });
  const fullscreenGuard=new MutationObserver(()=>{ if(app.hidden && inHomeFullscreen()) leaveHomeFullscreen(); });
  fullscreenGuard.observe(app,{attributes:true,attributeFilter:["hidden"]});
  document.addEventListener("fullscreenchange",syncFullscreen);
  for(const name of ["webkitbeginfullscreen","webkitendfullscreen"]) homeVideo.addEventListener(name,syncFullscreen);
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape" && homeArea.classList.contains("hsHomeInFullscreen")) {
      event.preventDefault();
      fullFallback(false);
      homeFullscreen.focus();
    }
  });
  function paintHomeFrame(){
    const fit=homeFrame.getAttribute("aria-pressed")==="true";
    homeFrame.textContent=tool(fit?"fill":"fit");
    homeFrame.setAttribute("aria-label",tool(fit?"fillAria":"fitAria"));
  }
  homeFrame.addEventListener("click",()=>{
    const fit=homeFrame.getAttribute("aria-pressed") !== "true";
    homeFrame.setAttribute("aria-pressed",String(fit));
    paintHomeFrame();
    homeFrame.parentElement.dataset.frame=fit ? "fit" : "fill";
    resetZoom();
  });
  const disposeLiveMirror=mirrorLivePreview(byId("video"), homeVideo, homePlaceholder, { followAudioControl:true });
  window.addEventListener("pagehide",event=>{if(!event.persisted)disposeLiveMirror();});
  const homeSound=byId("hsHomeSound"), homeListen=byId("hsHomeListen"), homeTalk=byId("hsHomeTalk");
  const sourceListen=byId("soundBtn"), sourceTalk=byId("talkbackBtn"), talkStatus=byId("talkbackState");
  function syncHomeSound(live) {
    const listening=sourceListen.getAttribute("aria-pressed")==="true";
    const talking=sourceTalk?.getAttribute("aria-pressed")==="true";
    homeSound.hidden=!live&&!talking;
    const listenName=tool(sourceListen.disabled?"noSound":listening?"mute":"listen");
    const talkName=tool(talking?"endTalk":"talk");
    homeListen.disabled=!live||sourceListen.disabled;
    homeTalk.disabled=(!live&&!talking)||!sourceTalk||sourceTalk.hidden||sourceTalk.disabled;
    for(const [button,name,on,icon] of [[homeListen,listenName,listening,listening?"🔊":"🔈"],[homeTalk,talkName,talking,talking?"🔴":"🎙"]]){
      button.setAttribute("aria-label",name);
      button.title=name;
      button.setAttribute("aria-pressed",String(on));
      button.firstElementChild.textContent=icon;
    }
    const note=talkStatus?.textContent || (sourceListen.disabled && live ? tool("noSound") : "");
    const status=byId("hsHomeSoundStatus");
    if(status.textContent!==note)status.textContent=note;
  }
  homeListen.addEventListener("click",()=>{if(!homeListen.disabled)sourceListen.click();});
  homeTalk.addEventListener("click",()=>{if(!homeTalk.disabled)sourceTalk.click();});
  const homeSoundObserver=new MutationObserver(()=>syncHomeSound(homePreview && Boolean(byId("topStatus")?.classList.contains("live"))));
  for (const node of [sourceListen,sourceTalk,talkStatus]) if(node)homeSoundObserver.observe(node,{attributes:true,childList:true,characterData:true,subtree:true});
  const homeStop=byId("hsHomeStop");
  let homePreview=false,waitNotice=0,slowConnection=false;
  const clearWaitNotice=()=>{
    if(waitNotice)window.clearTimeout(waitNotice);
    waitNotice=0;
    slowConnection=false;
  };
  const syncHomePreview=()=>{
    const live=homePreview && Boolean(byId("topStatus")?.classList.contains("live"));
    homeArea.dataset.gestures=String(live);
    if(!live && (fingers.size || zoom.scale>1))resetZoom();
    byId("hsPhoneLiveBadge").hidden=!live;
    rewindUI.setAvailable(live);
    syncHomeSound(live);
    homeFrame.hidden=!live;
    homeFullscreen.disabled=!live && !inHomeFullscreen();
    byId("hsPhoneCamDot").classList.toggle("on",live);
    if(!homePreview || live)clearWaitNotice();
    else if(!waitNotice && !slowConnection)waitNotice=window.setTimeout(()=>{
      waitNotice=0;
      slowConnection=true;
      syncHomePreview();
    },10000);
    homeStop.hidden=!homePreview;
    paintHomeMessages(live);
  };
  function paintHomeMessages(live){
    const action=tool(homePreview?(live?"previewLive":slowConnection?"waiting":"connecting"):"previewOn");
    byId("hsHomePreviewAction").textContent=action;
    const details=homePreview&&!live ? byId("placeholder")?.textContent.trim() || "" : "";
    const status=slowConnection ? [details,tool("checkComputer")].filter(Boolean).join(" ") : details;
    const statusNode=byId("hsHomePreviewStatus");
    if(statusNode.textContent!==status)statusNode.textContent=status;
    homeTile.setAttribute("aria-label",action);
    homeTile.setAttribute("aria-pressed",String(homePreview));
    homeTile.setAttribute("aria-disabled",String(homePreview));
  }
  const setHomePreview=(active)=>{
    homePreview=active;
    document.dispatchEvent(new CustomEvent("hs-mobile-home-preview",{detail:{active}}));
    syncHomePreview();
  };
  homeTile.addEventListener("click",event=>{
    if(event.detail && ignoreTouchClick && event.pointerType!=="mouse"){
      ignoreTouchClick=false;
      return;
    }
    if(!homePreview && router.current==="home" && !app.hidden)setHomePreview(true);
  });
  homeStop.addEventListener("click",()=>{
    if(router.current!=="home" || app.hidden || !homePreview)return;
    if(inHomeFullscreen())leaveHomeFullscreen();
    setHomePreview(false);
    homeTile.focus({preventScroll:true});
  });
  const previewObserver=new MutationObserver(syncHomePreview);
  for (const id of ["topStatus","placeholder"]) {
    const node=byId(id);
    if(node)previewObserver.observe(node,{attributes:true,childList:true,subtree:true,characterData:true});
  }
  mountLiveOverlay(byId("stage"), { video: byId("video"), phone: true });
  const tabBar = document.createElement("nav");
  tabBar.className = "hsTabBar"; tabBar.setAttribute("aria-label", "Główne sekcje");
  const gridIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>';
  tabBar.innerHTML = [["home","Monitoring",ICONS.home],["recordings","Nagrania",ICONS.play],["menu","Więcej",gridIcon]]
    .map(([v,l,i]) => `<button type="button" data-hs-tab="${v}">${i}<span>${l}</span></button>`).join("");
  if (!isNativeShell) { app?.append(tabBar); document.body.classList.add("hsHasTabBar"); }
  const phoneLanguageLabel=document.createElement('label');
  phoneLanguageLabel.className='deviceLayoutCard';
  phoneLanguageLabel.style.display='grid';
  phoneLanguageLabel.style.gap='.4rem';
  const phoneLanguageName=document.createElement('strong');
  const phoneLanguageSelect=document.createElement('select');
  phoneLanguageSelect.id='hsMobileLanguage';
  phoneLanguageSelect.style.minHeight='44px';
  phoneLanguageSelect.style.fontSize='16px';
  const languageScope=document.createElement('small');
  for(const [code,name] of Object.entries(phoneLanguages)){
    const option=document.createElement('option');
    option.value=code;option.lang=code;option.textContent=name;phoneLanguageSelect.append(option);
  }
  phoneLanguageLabel.append(phoneLanguageName,phoneLanguageSelect,languageScope);
  if(!isNativeShell)settingsHome.querySelector('.settingsTitle')?.after(phoneLanguageLabel);
  // Only painted, author-supplied controls. Private names, logs, status messages
  // and recordings are neither enumerated nor translated.
  const textControls=[
    ['#mobileSideMenuTitle','menu'],['#mobileBackHome span','back'],
    ['#mobileSettingsHome .settingsTitle h2','settings'],['#mobileSettingsHome .settingsTitle p','settingsIntro'],
    ['#mobileSettingsHome [data-setting-section="controls"] strong','sources'],
    ['#mobileSettingsHome [data-setting-section="image"] strong','media'],
    ['#mobileSettingsHome [data-setting-section="recording"] strong','recording'],
    ['#mobileSettingsHome [data-settings-events] strong','notifications'],
    ['#mobileSettingsHome [data-settings-remote] strong','remote'],
    ['#mobileSettingsHome [data-settings-account] strong','account'],
    ['#mobileSettingsHome a[href$="/dokumenty.html"] strong','legal'],
    ['.hsTabBar [data-hs-tab="home"] span','home'],
    ['.hsTabBar [data-hs-tab="recordings"] span','recordings'],
    ['.hsTabBar [data-hs-tab="menu"] span','more']
  ];
  const ariaControls=[
    ['#mobileMenuBtn','openMenu'],['.mobileDrawerClose','closeMenu'],
    ['#mobileBackHome','back'],['#hsPhoneBell','alerts'],['#hsPhoneAvatar','profile'],['.hsTabBar','categories']
  ];
  function paintMobileTitle(view){
    const title=byId('mobilePageTitle');
    if(title){title.textContent=phoneLanguage.label(view)||phoneLanguage.label('panel');title.lang=phoneLanguage.language;}
  }
  const detail=key=>detailLabel(phoneLanguage.language,key);
  const sectionHeads={controls:"controlsHead",image:"imageHead",sound:"soundHead",recording:"recordingHead",system:"systemHead"};
  function paintSettingSection(section){
    if(!Object.hasOwn(sectionHeads,section))return;
    const title=byId('mobilePageTitle'),card=byId('setCard');
    if(title){title.textContent=detail(section);title.lang=phoneLanguage.language;}
    if(card){
      card.setAttribute('aria-label',detail(sectionHeads[section]));
      const heading=card.querySelector('h2');
      if(heading){heading.textContent=detail(sectionHeads[section]);heading.lang=phoneLanguage.language;}
    }
  }
  function paintSettingsDetails(){
    for(const [selector,key] of [
      ['[data-setting-section="controls"] small','sourcesHint'],
      ['[data-setting-section="image"] small','mediaHint'],
      ['[data-setting-section="recording"] small','recordingHint'],
      ['[data-settings-events] small','eventsHint'],
      ['[data-settings-remote] small','remoteHint'],
      ['[data-settings-account] small','accountHint'],
      ['a[href$="/dokumenty.html"] small','legalHint'],
    ]){
      const node=settingsHome.querySelector(selector);
      if(node){node.textContent=detail(key);node.lang=phoneLanguage.language;}
    }
    for(const [node,key] of [[byId('deviceLayoutBtn'),'device'],[settingsHome.querySelector('[data-setting-section="system"]'),'about']]){
      const direct=node&&[...node.childNodes].find(n=>n.nodeType===3&&n.data.trim());
      if(direct){direct.data=(key==='about'?'ⓘ ':'')+detail(key)+' ';node.lang=phoneLanguage.language;}
    }
    settingsHome.querySelector('.settingsVersion').textContent='HOME SECURITY · '+detail('settingsFoot');
    backSettings.setAttribute('aria-label',detail('categories'));backSettings.lang=phoneLanguage.language;
    const backCaption=backSettings.querySelector('span');
    if(backCaption)backCaption.textContent=detail('categories');
    mediaTabs.querySelectorAll('button[data-setting-section]').forEach(node=>{
      node.textContent=detail(node.dataset.settingSection);node.lang=phoneLanguage.language;
    });
    if(document.body.dataset.mobileView==='settings')paintSettingSection(document.body.dataset.mobileSettings);
  }
  function paintMobileLanguage(){
    document.documentElement.dataset.hsMobileLanguage=phoneLanguage.language;
    phoneLanguageLabel.lang=phoneLanguage.language;
    phoneLanguageName.textContent=phoneLanguage.label('language');
    languageScope.textContent=phoneLanguage.label('scope');
    phoneLanguageSelect.value=phoneLanguage.language;
    for(const [selector,key] of textControls)document.querySelectorAll(selector).forEach(node=>{
      node.textContent=phoneLanguage.label(key);node.lang=phoneLanguage.language;
    });
    for(const [selector,key] of ariaControls)document.querySelectorAll(selector).forEach(node=>{
      node.setAttribute('aria-label',phoneLanguage.label(key));node.lang=phoneLanguage.language;
    });
    const functions={home:'home',camera:'camera',recordings:'recordings',alerts:'alerts',cloud:'cloud',appearance:'appearance',updates:'updates',playback:'playback'};
    for(const node of document.querySelectorAll('.mobileFunctionLinks button')){
      const key=node.hasAttribute('data-open-mobile-profile')?'profile':node.hasAttribute('data-open-mobile-map')?'map':functions[node.dataset.openMobileView];
      const direct=[...node.childNodes].find(n=>n.nodeType===3&&n.data.trim());
      if(key&&direct){direct.data=phoneLanguage.label(key)+' ';node.lang=phoneLanguage.language;}
    }
    paintMobileTitle(document.body.dataset.mobileView||'home');
    paintSettingsDetails();
    for(const id of ['hsPhoneLiveTitle','hsHomePreviewAction','hsPhoneLiveBadge','hsHomeStop','hsHomeFrameToggle','hsHomeFullscreen','hsHomeListen','hsHomeTalk']){
      const node=byId(id);if(node)node.lang=phoneLanguage.language;
    }
    byId("hsPhoneLiveTitle").textContent=tool("previewLive");
    byId("hsPhoneLiveBadge").textContent="• "+tool("live");
    const stop=byId("hsHomeStop");stop.textContent=tool("stopPreview");stop.setAttribute("aria-label",tool("stopPreview"));
    byId("hsHomeZoomReset").setAttribute("aria-label",tool("resetZoom"));
    paintHomeFrame();syncFullscreen();
    const live=homePreview&&Boolean(byId("topStatus")?.classList.contains("live"));
    paintHomeMessages(live);syncHomeSound(live);
    document.dispatchEvent(new CustomEvent("hs-mobile-language",{detail:{lang:phoneLanguage.language}}));

  }
  phoneLanguageSelect.addEventListener('change',()=>{if(phoneLanguage.select(phoneLanguageSelect.value))paintMobileLanguage();});
  if(!isNativeShell)window.addEventListener('storage',e=>{if(e.key==='hs-public-language'&&phoneLanguage.select(e.newValue))paintMobileLanguage();});
  paintMobileLanguage();

  const sizeHomeTile=()=>{
    if (document.body.dataset.mobileView!=="home" || app.hidden) return;
    const viewport=window.visualViewport;
    const viewportBottom=viewport ? viewport.offsetTop+viewport.height : document.documentElement.clientHeight;
    const navTop=tabBar.isConnected ? tabBar.getBoundingClientRect().top : viewportBottom;
    const height=Math.max(100,Math.floor(Math.min(viewportBottom,navTop)-Math.max(0,homeTile.getBoundingClientRect().top)));
    const value=height+"px";
    if (homeTile.style.getPropertyValue("--hs-home-height")!==value) homeTile.style.setProperty("--hs-home-height",value);
  };
  const homeResize=new ResizeObserver(sizeHomeTile);
  homeResize.observe(mobileHeader);
  homeResize.observe(app);
  if(tabBar.isConnected) homeResize.observe(tabBar);
  window.addEventListener("resize",sizeHomeTile);
  window.visualViewport?.addEventListener("resize",sizeHomeTile);
  tabBar.addEventListener("click", event => {
    const b = event.target.closest("[data-hs-tab]"); if (!b) return;
    setView(b.dataset.hsTab);
  });
  systemStore.subscribe(() => {
    const events=systemStore.read("cameraEvents",86400000).items||[];
    const badge=byId("hsPhoneBellBadge");
    if(badge){badge.textContent=String(events.length);badge.hidden=!events.length;}
  });
  document.addEventListener("hs-open-recordings-at", () => { if (router.current !== "recordings") setView("recordings"); });

  const views = {
    home: ["mobileOverview"],
    camera: ["mobileCameraInfo", "stage", "zoomBar", "audioHud", "watchPanel"],
    alerts: ["mobileEventsWorkspace"],
    recordings: ["dvrCard", "dvrListCard"],
    cloud: ["mobileCloudHeading", "mobileRecordingStorage"],
    menu: ["mobileMenuPage"],
    appearance: ["mobileAppearancePage"],
    updates: ["mobileUpdatesPage"],
    playback: ["mobilePlaybackPage"],
    settings: ["modeCard", "ctrlBar", "systemPanel", "setCard", "diagCard", "mobileDiagnosticWorkspace"]
  };
  const viewMemory=createViewMemory({key:'hs-mobile-view-v2',routes:Object.keys(views),fallback:'home'});
  const eventsWorkspace=document.createElement("section");eventsWorkspace.id="mobileEventsWorkspace";eventsWorkspace.className="card mobileHidden";mountEventWorkspace(eventsWorkspace);
  const diagnosticWorkspace=document.createElement("section");diagnosticWorkspace.id="mobileDiagnosticWorkspace";diagnosticWorkspace.className="card mobileHidden";mountDiagnosticWorkspace(diagnosticWorkspace);
  document.querySelector(".mainCol")?.append(eventsWorkspace,diagnosticWorkspace);
  makePage('mobileCloudHeading','Chmura i miejsce zapisu','Wybierz, gdzie komputer zapisuje i wysyła nagrania.','');
  const recordingStorage = document.createElement("details");
  recordingStorage.id = "mobileRecordingStorage";
  recordingStorage.className = "card mobileRecordingStorage mobileHidden";
  recordingStorage.open = true;
    recordingStorage.innerHTML = `<summary>Miejsce zapisu nagrań</summary>
    <p id="mobileRecordingState" role="status">Oczekuję na stan komputera nagrywającego.</p>
    <details class="localRecordingDetails"><summary>Szczegóły zapisu i diagnostyka</summary><p id="mobileRecordingDetails"></p><p class="muted small">Starsza kolejka w szczegółach pochodzi z panelu komputera. Aktualny stan miejsca zapisu i wysyłania pokazuje panel powyżej.</p></details>
    <p class="muted small">Wybierz komputer, Google Drive albo oba miejsca. Telefon przekazuje ustawienie do komputera z kamerą.</p>
    <div id="mobileRecordingFolderControls"><button type="button" id="mobileChooseComputerFolder">📁 Wybierz folder komputera</button></div>
    <p class="muted small">Komputer musi być włączony. Widzisz miejsce wcześniej zatwierdzone w programie Windows; możesz otwierać podfoldery, tworzyć je i wybierać miejsce zapisu.</p>`;
  document.querySelector(".mainCol")?.append(recordingStorage);
  // Chmura: trzy przyciski zamiast listy i „Zastosuj”. Każdy ustawia to samo pole
  // [data-storage-mode] i wywołuje istniejące polecenie zapisu na komputerze z kamerą.
  const storageChoice = byId("recordingStorageChoice");
  const storageMode = storageChoice?.querySelector("[data-storage-mode]");
  const storageApply = storageChoice?.querySelector("[data-storage-apply]");
  if (storageChoice && storageMode && storageApply) {
    const pick = document.createElement("div");
    pick.className = "hsStoragePick"; pick.setAttribute("role", "group"); pick.setAttribute("aria-label", "Gdzie zapisywać nowe nagrania");
    pick.innerHTML = [["local","Komputer","Folder na dysku"],["cloud","Google Drive","Tylko chmura"],["both","Oba miejsca","Komputer i Drive"]]
      .map(([m,t,d]) => `<button type="button" data-storage-pick="${m}" aria-pressed="false"><strong>${t}</strong><small>${d}</small></button>`).join("");
    storageChoice.querySelector("h3")?.after(pick);
    const syncPick = () => pick.querySelectorAll("[data-storage-pick]").forEach(b => { b.setAttribute("aria-pressed", String(b.dataset.storagePick === storageMode.value)); b.disabled = storageMode.disabled; });
    pick.addEventListener("click", event => {
      const b = event.target.closest("[data-storage-pick]"); if (!b || b.disabled) return;
      storageMode.value = b.dataset.storagePick; syncPick(); storageApply.click();
    });
    const storageStatus = storageChoice.querySelector("[data-storage-status]");
    if (storageStatus) new MutationObserver(syncPick).observe(storageStatus, { childList: true, characterData: true, subtree: true });
    syncPick();
  }
  const managed = [...new Set([...Object.values(views).flat(),"viewEventsCard"])];

  const viewHistory = [];
  function renderView(view) {
    paintMobileTitle(view);
    const visible = new Set(views[view] || views.home);
    document.body.dataset.mobileView = view;
    document.querySelectorAll(".hsTabBar [data-hs-tab]").forEach(b => b.classList.toggle("active", b.dataset.hsTab === view));
    document.body.dataset.mobileSettings = view === "settings" ? "root" : "";
    backHome.hidden = view === 'home' && viewHistory.length === 0;
    if (menuDrawer.open) menuDrawer.close();
    settingsHome.classList.toggle("mobileHidden", view !== "settings");
    if(view!=="home" && inHomeFullscreen()) leaveHomeFullscreen();
    if(view!=="home" && homePreview) setHomePreview(false);
    managed.forEach(id => {
      const el = byId(id);
      if (!el) return;
      el.classList.toggle("mobileHidden", !visible.has(id));
      if (visible.has(id) && (id === "dvrCard" || id === "dvrListCard")) el.hidden = false;
    });
    try { sessionStorage.setItem("hs-mobile-view", view); } catch (_) { /* tryb prywatny */ }
    viewMemory.save(view);
    document.dispatchEvent(new CustomEvent("hs-mobile-view-change", { detail: { view } }));
    window.scrollTo({ top: 0, behavior: view==="home" ? "instant" : "smooth" });
    if(view==="home")requestAnimationFrame(sizeHomeTile);
  }

  const router = createRouter({ routes: Object.keys(views), render: renderView });
  const setView = view => {
    if (!Object.hasOwn(views, view)) return false;
    if (router.current === view) return true;
    if (router.current) {
      viewHistory.push(router.current);
      if (viewHistory.length > 30) viewHistory.shift();
    }
    return router.navigate(view);
  };
  const goBack = () => {
    if (app.hidden || document.body.classList.contains('accessPending')) return null;
    if(inHomeFullscreen()) { leaveHomeFullscreen(); return "home"; }
    const archiveFullscreen=byId("dvrFullscreen");
    if(archiveFullscreen?.open) { archiveFullscreen.querySelector("header button")?.click(); return "recordings"; }
    if (menuDrawer.open) { menuDrawer.close(); return router.current || 'home'; }
    if (router.current === 'settings' && !['','root'].includes(document.body.dataset.mobileSettings || '')) {
      backSettings.click();
      return 'settings';
    }
    if (!viewHistory.length && (router.current === 'home' || !router.current)) return null;
    const previous = viewHistory.pop() || 'home';
    router.navigate(previous);
    return previous;
  };
  if (isNativeShell) {
    window.hsMobileBack = goBack;
    window.hsMobileNavigate = view => !app.hidden && !document.body.classList.contains('accessPending') && setView(view);
  }
  document.addEventListener("hs-open-program-settings", event => { event.preventDefault(); setView("settings"); });
  menuTrigger.addEventListener('click',()=>{
    if (menuDrawer.open) { menuDrawer.close(); return; }
    if (app.hidden) return;
    menuDrawer.showModal();
    menuDrawer.scrollTop = 0;
    menuTrigger.setAttribute('aria-expanded', 'true');
  });
  backHome.addEventListener('click',goBack);
  byId('hsPhoneBell')?.addEventListener('click',()=>setView('alerts'));
  app.addEventListener('click',event=>{
    const button=event.target.closest('[data-open-mobile-view]');
    if(button)setView(button.dataset.openMobileView);
  });
  // Mapa z menu „Więcej”: ten sam pełnoekranowy widok z przyciskiem „‹ Wstecz”.
  app.addEventListener("click", event => {
    if (event.target.closest('[data-open-mobile-map]')) mapCard.querySelector(".mobileMapOpen")?.click();
  });
  app.addEventListener("click", event => {
    if (event.target.closest('[data-open-mobile-profile]')) {
      accountOptions.querySelector('.accountActions > button')?.click();
    }
  });
  settingsHome.addEventListener("click", event => {
    if(event.target.closest('[data-settings-home]')) return setView('home');
    if(event.target.closest('[data-settings-events]')) return setView('alerts');
    if(event.target.closest('[data-settings-remote]')) return document.querySelector('.hsRemoteEntry')?.click();
    if(event.target.closest('[data-settings-account]')) return accountOptions.querySelector('.accountActions > button')?.click();
  });
  const openSettingSection = event => {
    const button = event.target.closest("button[data-setting-section]");
    if (!button) return;
    document.body.dataset.mobileSettings = button.dataset.settingSection;
    paintSettingSection(button.dataset.settingSection);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  settingsHome.addEventListener("click", openSettingSection);
  byId("deviceLayoutBtn")?.addEventListener("click",()=>setView("appearance"));
  mediaTabs.addEventListener("click", openSettingSection);

  const topStatus = byId("topStatus");
  const updateStatus = () => {
    syncHomePreview();
    const label = byId("mobileOnline");
    const connected = topStatus?.classList.contains("live");
    mobileHeader.classList.toggle("online", Boolean(connected));
    if (label && topStatus) label.textContent = connected ? "Transmisja aktywna" : topStatus.textContent?.trim() || "Sprawdzam połączenie…";
  };
  new MutationObserver(updateStatus).observe(topStatus || document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class"] });
  updateStatus();
  // Powrót z archiwum lub ustawień nie może wyrzucać użytkownika na początek.
  let legacyView = "home";
  try { legacyView = sessionStorage.getItem("hs-mobile-view") || "home"; } catch (_) { /* tryb prywatny */ }
  const requestedMobileView=new URLSearchParams(location.search).get('mobileView');
  const rememberedView=viewMemory.read(requestedMobileView,legacyView);
  const initialView=rememberedView === "camera" && !(isNativeShell && requestedMobileView === "camera") ? "home" : rememberedView;
  setTimeout(() => setView(views[initialView] ? initialView : "home"), 350);
}
