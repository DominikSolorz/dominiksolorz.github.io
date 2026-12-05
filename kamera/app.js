import {prepareRecordingVideo,recorderActuallyRunning,waitForRecorderData} from "./recording-init.mjs?v=1";
import {applyCameraFit,fitAction} from './camera-fit.mjs?v=1';
import {RecordingStorageClient,mountRecordingStorage,storageDescription} from './recording-storage.mjs?v=1';
import "./gallery-viewer.mjs?v=2";
// vendor/supabase.js (@supabase/supabase-js 2.117.2) ładowany w index.html przed tym modułem.
// Pliki mają numer wersji w adresie (?v=…), bo GitHub Pages trzyma je w pamięci podręcznej przez 10 min.
const { createClient } = window.supabase;
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, TURN_SERVER, DRIVE_SCRIPT_URL, driveWatchUrl } from "./config.js?v=34";
import { b64, sign, targetString } from "./pin.js?v=14";
import { mountLibrary } from "./library-ui.js?v=23";
import { requireAccess } from "./lock.js?v=25";
import { createRemoteUnlockHost } from "./remote-unlock-host.mjs?v=2";
import { mountRemoteUnlockPhone } from "./remote-unlock-phone.mjs?v=2";
import { createLocationStore } from "./location-history.mjs?v=1";
import { setLocationStore } from "./mobile-map.mjs?v=9";
import { channelFor, lock } from "./access.js?v=23";
import { createDetector, EVENT_LABEL } from "./detect.js?v=33";
import { createZoomer, normalize, MAX_ZOOM } from "./zoom.js?v=17";
import * as recstore from "./recstore.js?v=78";
import { oldRecordingPlan } from "./local-retention.mjs?v=1";
import { createRecordingDeletion } from "./recording-actions.mjs?v=2";
import { localRecordingView } from './recording-view-state.mjs?v=2';
import { mountNativeDriveUI, nativeDriveSummary } from './native-drive-ui.mjs?v=2';
import { fixMp4Duration } from "./mp4fix.js?v=3";
import * as diskstore from "./diskstore.js?v=12";
import { closeRecordingFragment } from './close-recording-fragment.mjs?v=1';
import { createPictureInPicture } from './picture-in-picture.mjs?v=1';
import { serve as serveRecordings, createClient as createRecClient } from "./recproto.js?v=37";
import { mountDvr } from "./dvr-ui.js?v=122";
import { accountLoginUrl } from "./recent-accounts.mjs?v=1";
import { accountClient, usesNeonAccounts } from "./auth.js?v=19";
import { currentAccountUser, requestPasswordReset, changeCurrentPin, rememberSignedOutAccount } from "./auth.js?v=19";
import { mountAccountUI } from "./account-ui.mjs?v=5";
import { audioConstraints, applyAudioProfile, audioStatus } from './audio-profile.mjs?v=2';
import { createCleanAudioStream } from './audio-cleaner.mjs?v=3';
import { preferCameraMicrophone } from './audio-source.mjs?v=1';
import { systemStore } from "./core/store.mjs";
import { createWebUpdates } from "./core/web-updates.mjs?v=3";
import { freshUpdateURL } from "./core/update-navigation.mjs?v=1";
import { NativeAgentClient } from "./communication/native-agent-client.mjs";
import { createAgentTelemetry } from "./communication/agent-telemetry.mjs?v=2";
import { createReconnectingChannel } from "./core/reconnecting-channel.mjs?v=2";
import { createNeonSignalClient } from "./core/neon-signal-client.mjs";
import { captureEventFrame } from "./workspace-panels.mjs?v=7";
import { captureRewindFrame, createLocalRewindStore, createRewindSession, rewindProof, validRewindRequest } from "./core/live-rewind.mjs?v=3";
import { mountLiveRewind } from "./live-rewind-ui.mjs?v=4";
import { CommandClient, CommandDispatcher } from "./communication/commands.mjs";
import { createPeerDiagnostics } from "./core/peer-diagnostics.mjs";
import { sealFolder, openFolder } from "./communication/folder-channel.mjs";
import { createRemoteFolderPicker } from "./remote-folder-ui.mjs";
import { requireFolderHost, hasLocalSaveError } from "./communication/folder-readiness.mjs";

// Wejście PIN-em: z PIN-u powstaje klucz dostępu, a z niego tajna nazwa kanału sygnalizacji.
// Supabase służy tylko do wymiany sygnałów WebRTC; obraz i dźwięk płyną peer-to-peer.
let ACCESS_KEY = null, CHANNEL = null;
// Link odbiorcy zawiera wyłącznie niezgadywalną nazwę kanału WebRTC, nigdy PIN ani klucz właściciela.
// Każdy, komu właściciel przekaże ten adres, może oglądać kamerę i archiwum przez ten link.
const receiverChannel = new URLSearchParams(location.search).get("odbiorca") || "";
const RECEIVER_ONLY = /^cam-[a-f0-9]{32}$/.test(receiverChannel);
// Ten adres jest dla właściciela na telefonie/tablecie: PIN + zdalne sterowanie,
// ale nigdy nie przejmuje kamery komputera. Obsługujemy także polską nazwę parametru.
const ownerPanel = new URLSearchParams(location.search).get("panel");
// Zwykłe wejście na adres aplikacji jest panelem właściciela po PIN-ie.
// Wyłącznie link z parametrem odbiorca pozostaje celowo tylko do podglądu.
const OWNER_PANEL = !RECEIVER_ONLY && (ownerPanel === "owner" || ownerPanel === "wlasciciel" || !ownerPanel);
const MOBILE_OWNER_APP = document.documentElement.classList.contains("mobileOwnerMode");
// Rozmowa głosowa ma być dostępna na telefonie także wtedy, gdy użytkownik
// wcześniej zapisał w Safari/Chrome ręczny układ „Komputer”. Układ zmienia
// wygląd panelu, ale nie powinien ukrywać funkcji telefonu.
const TALKBACK_AVAILABLE = MOBILE_OWNER_APP || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
// Jedynym gospodarzem sprzętu jest zainstalowany HOME SECURITY Desktop.
// Każda strona otwierana przez telefon lub zwykłą przeglądarkę jest odbiornikiem
// tego komputera: może oglądać obraz i DVR, ale nie uruchamia własnej kamery,
// mikrofonu ani nie zmienia nadajnika.
const hostChoice = new URLSearchParams(location.search).get("host");
// Ten znacznik jest wstrzykiwany przed załadowaniem strony wyłącznie przez
// WebView2 w HOME SECURITY Desktop. Sam parametr URL nie wystarcza, więc
// Chrome nie może zostać nadajnikiem nawet po ręcznym wpisaniu host=computer.
// WebView2 jest drugim, niezależnym dowodem, że strona działa w EXE Windows.
// Dzięki temu brak pojedynczego znacznika wstrzykniętego przy starcie nie
// odbiera programowi uprawnień do jego własnej kamery.
const NATIVE_DESKTOP = window.__HOME_SECURITY_DESKTOP__ === true || !!window.chrome?.webview;
// Nawigacja do logowania może usunąć parametry URL. Tożsamość nadajnika
// pochodzi z powłoki Windows i pozostaje ważna na każdej stronie konta.
const NATIVE_HOST = NATIVE_DESKTOP;
const CAN_MANAGE_CAMERA = NATIVE_HOST;
const recordingStorage = new RecordingStorageClient();
let storageSaveTail = Promise.resolve();
function spoolRecording(data,name,state) {
  const saving=storageSaveTail.then(()=>recordingStorage.save(data,name,state));
  storageSaveTail=saving.catch(()=>{});return saving;
}
const PUBLIC_PANEL_URL = "https://dominiksolorz.github.io/kamera/";
const VERSION = "306"; // musi się zgadzać z version.json
const rewindRing = createRewindSession({store:createLocalRewindStore()});
const recClient = createRecClient(); // telefon: nagrania z komputera-kamery przez kanał danych WebRTC
// Komputer-kamera: ta sama oś czasu, ale nagrania czytane prosto z własnej pamięci (bez kanału danych).
const localRecClient = {
  connected: true,
  set onopen(fn) { /* zawsze połączony */ },
  days: () => archive.local.days(),
  list: day => archive.local.list(day),
  upload: name => archive.local.upload(name),
  remove: name => executeControl('recording-delete',{recordingName:name}),
  get: async name => { const f = await archive.local.file(name); if (!f) throw new Error("nie ma takiego nagrania"); return f; },
};
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

// Komputer (nie telefon) z kamerą dostaje duży przycisk „Włącz kamerę”, gdy nikt nie nadaje.
const IS_DESKTOP = !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) && !!navigator.mediaDevices?.getUserMedia;
// Pełna jakość dla telefonu właściciela. Przy słabszym łączu WebRTC obniża obraz
// automatycznie zamiast zrywać połączenie.
const MAX_VIEWERS = 12;
// Podgląd: Full HD, do 60 kl./s i do 6 Mb/s na oglądającego.
// Odbiornik (telefon/tablet) dostaje dokładnie ten sam strumień; WebRTC obniży
// bitrate przy słabszym łączu zamiast zrywać połączenie.
const LIVE_MAX_BITRATE = 6000000;
const LIVE_FPS = 60;

// Tylko zainstalowany program Windows zapisuje lokalnie ten minimalny raport.
// Nie ma w nim PIN-u, obrazu, nagrań ani danych osobowych; pozwala natomiast
// odróżnić brak urządzenia, zgodę WebView2 i aktywną transmisję.
function reportNativePanelState(state) {
  try {
    if (window.__HOME_SECURITY_DESKTOP__ === true && window.chrome?.webview) {
      window.chrome.webview.postMessage(JSON.stringify({ type: "camera-state", at: Date.now(), ...state }));
    }
  } catch { /* raport nie może wpływać na transmisję */ }
}
const LIVE_SEND_WIDTH = 1920, LIVE_SEND_FPS = 60;
// Wirtualne kamery (OBS, Snap, ManyCam…) pokazują zastępczy obrazek, gdy ich program nie działa — pomijamy je.
const VIRTUAL_CAM = /obs|virtual|snap camera|manycam|xsplit|ndi|splitcam|vcam|droidcam|epoccam|camo|iriun/i; // wirtualne kamery — nigdy nieużywane
const HEARTBEAT_MS = 15000;
const OFFLINE_AFTER_MS = 45000;
const PREFS_KEY = "prywatna-kamera-v2";
const retryDelay = n => Math.min(30000, 2000 * 2 ** n);
const $ = id => document.getElementById(id);
const errText = e => (e instanceof Error ? e.message : String(e));
const pad = n => String(n).padStart(2, "0");
const fmtTime = s => `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
const nameTime = n => { const m = /(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})/.exec(n || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : 0; };
const stamp = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;

const iceServers = () => {
  const s = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
  if (TURN_SERVER) s.push(TURN_SERVER);
  return s;
};

// ---------- Diagnostyka WebRTC (bez adresów IP i bez danych dostępu) ----------
// STUN pomaga znaleźć drogę bezpośrednią. Tylko TURN daje typ "relay", który
// jest niezbędny, gdy NAT operatora lub router blokuje połączenie P2P.
const webRtcDiagnostics = createPeerDiagnostics({ turnConfigured: !!TURN_SERVER,
  report: webrtc => reportNativePanelState({ role: "webrtc", webrtc }) });

// ---------- Ustawienia (pamiętane w przeglądarce) ----------
const DEFAULTS = { role: null, cameraId: "", audio: true, detect: true, detectSound: false, sensitivity: "medium", recQuality: "max", segmentMin: 10, retentionDays: 1, mode: "record", recordPlan: "always", pictureStyle: "color", pictureGrid: false, media: "av", light: 0 };
// Jasność kamery: −3 … +3 (0 = pierwotny, automatyczny obraz kamery). Ustawiana w samej
// kamerze, więc działa na podgląd i nagrania. Gdy sterownik nie ma regulacji — rozjaśnienie programowe (lightSw).
const LIGHT_LABEL = { "-3": "−3 (najciemniej)", "-2": "−2", "-1": "−1", 0: "0 (neutralnie)", 1: "+1", 2: "+2", 3: "+3 (najjaśniej)" };
const clampLight = n => Math.max(-3, Math.min(3, Math.round(Number(n) || 0)));
const swFilter = n => (n ? `brightness(${(1 + n * 0.18).toFixed(2)}) contrast(${(1 + Math.abs(n) * 0.03).toFixed(2)})` : "none");
let lightSw = 0;
// Źródło transmisji i zapisu: "av" = obraz + dźwięk, "v" = tylko obraz, "a" = tylko dźwięk.
const MEDIA_LABEL = { av: "obraz + dźwięk", v: "tylko obraz", a: "tylko dźwięk" };
// Tryby, w których powstają pliki ("rec-only" = zapis bez transmisji na żywo).
const RECORDING_MODES = new Set(["record", "rec-only"]);

// 360p tworzy mały plik, pozostałe ustawienia zachowują pełny kadr. Wysoka i maksymalna
// jakość używają stałej przepływności, aby obraz nie stawał się rozmyty.
const REC_QUALITY = {
  p360: { bps: 400000, height: 360, label: "Niska — 360p (ok. 30 MB / 10 min)", short: "niska 360p" },
  eco:  { bps: 600000, label: "Oszczędna — pełna rozdzielczość (ok. 45 MB / 10 min)", short: "oszczędna" },
  high: { bps: 1500000, cbr: true, label: "Wysoka — wyraźny obraz (ok. 110 MB / 10 min)", short: "wysoka" },
  max:  { bps: 8000000, cbr: true, label: "Full HD 60 — najwyższa jakość (ok. 600 MB / 10 min)", short: "Full HD 60" },
};
const recQuality = () => REC_QUALITY[prefs.recQuality] || REC_QUALITY.high;
function loadPrefs() { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") }; } catch { return { ...DEFAULTS }; } }
function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* tryb prywatny */ } }
const prefs = loadPrefs();
// Właściciel poprosił o jaśniejszy obraz. Dotyczy to wyłącznie podglądu —
// surowe nagranie zachowuje naturalne piksele jako materiał archiwalny.
// Wymuszony filtr „Rozjaśnienie + ostrość” nakładał się na rozjaśnienie w samej kamerze (obraz prześwietlony).
// Jasność ustawia teraz suwak „Jasność kamery”; podgląd wraca do naturalnych kolorów.
if (!prefs.lightFix1) { if (prefs.brightPreview1 && prefs.pictureStyle === "brightsharp") prefs.pictureStyle = "color"; prefs.lightFix1 = true; savePrefs(); }
// Pełny powrót do obrazu początkowego na każdym urządzeniu po aktualizacji.
if (!prefs.restoreCameraOriginal4) { prefs.light = 0; prefs.pictureStyle = "color"; prefs.restoreCameraOriginal4 = true; savePrefs(); }
// Profil naturalny: na komputerze-kamerze nie zachowujemy dawnych sztucznych
// korekt jasności. Kamera ma sama dobrać ekspozycję i balans bieli do pokoju.
if (!prefs.naturalAutoLight2) { prefs.light = 0; prefs.pictureStyle = "color"; prefs.naturalAutoLight2 = true; savePrefs(); }
function recordingScheduledNow() {
  if (prefs.recordUntil > Date.now()) return true; // nagranie jednorazowe — niezależnie od harmonogramu
  const hour = new Date().getHours();
  if (prefs.recordPlan === "day") return hour >= 7 && hour < 22;
  if (prefs.recordPlan === "night") return hour < 7 || hour >= 22;
  return true;
}
// Jednorazowo: nowy plik co 10 minut i przechowywanie 30 dni (biblioteka nagrań na Google Drive).
if (!prefs.lib1) { prefs.segmentMin = 10; prefs.retentionDays = 30; prefs.lib1 = true; savePrefs(); }
// Stare wydanie ustawiało 360p przy pierwszym starcie. Ta migracja przywraca
// jakość maksymalną tylko urządzeniom, które nie dostały jeszcze poprawki;
// późniejszy świadomy wybór właściciela pozostaje bez zmian.
if (!prefs.fullHd60Default1) { prefs.recQuality = "max"; prefs.fullHd60Default1 = true; savePrefs(); }
// Jednoznaczne przejście ze starych, niejasnych trybów: po aktualizacji właściciela
// komputer-kamera zawsze wraca do zapisu 24/7. Późniejsze świadome wybory w panelu
// są zachowane, bo znacznik migracji wykonuje się tylko raz.
if (!prefs.mode85) { prefs.mode = "record"; prefs.recordPlan = "always"; prefs.recordUntil = 0; prefs.mode85 = true; savePrefs(); }
// Jednorazowo (życzenie właściciela): nagrywanie bez przerwy — dzień i noc, bez harmonogramu i bez trybu „tylko podgląd”.
// Później tryb można dowolnie zmieniać z telefonu.
if (!prefs.rec247) { prefs.mode = "record"; prefs.recordPlan = "always"; prefs.recordUntil = 0; prefs.rec247 = true; savePrefs(); }
// Komputer-kamera jest źródłem archiwum. Chmura może być kopią zapasową, ale
// nie może usuwać lokalnego nagrania po udanym wysłaniu.
if (!prefs.localArchiveHost1) { prefs.driveAuto = false; prefs.localArchiveHost1 = true; savePrefs(); }
// Właściciel wybrał krótkie, automatyczne fragmenty. Naprawia starsze profile,
// w których pozostało 30 minut z poprzednich ustawień; później wybór w panelu
// nadal może świadomie zmienić długość kolejnego segmentu.
if (!prefs.autoSegment10) { prefs.segmentMin = 10; prefs.autoSegment10 = true; savePrefs(); }


// ---------- UI pomocnicze ----------
const video = $("video");
function updateMonitorClock() {
  const now = new Date();
  $("monitorDate").textContent = now.toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit", year: "numeric" });
  $("monitorTime").textContent = now.toLocaleTimeString("pl-PL", { hour12: false });
}
updateMonitorClock(); setInterval(updateMonitorClock, 1000);
function setStatus(text) { $("status").textContent = text || ""; $("status").hidden = !text; }
function showPlaceholder(text) { $("placeholder").textContent = text; $("placeholder").hidden = !text; }
function showLive(text) {
  $("liveBadge").hidden = !text; if (text) $("liveText").textContent = text;
  $("topStatus").textContent = text ? "● na żywo" : "offline"; $("topStatus").classList.toggle("live", !!text);
  const operational = $("opLive"); if (operational) operational.textContent = text ? "Działa" : "Offline";
}

const extFor = type => (type.startsWith("video/mp4") ? "mp4" : "webm");

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---------- Pamięć folderu zapisu (IndexedDB trzyma uchwyt do folderu) ----------
const idb = {
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open("prywatna-kamera", 2);
      r.onupgradeneeded = () => { for (const s of ["kv", "queue"]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  },
  async get(k) { const db = await this.open(); return new Promise(res => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); },
  async set(k, v) { const db = await this.open(); return new Promise(res => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = () => res(); t.onerror = () => res(); }); },
  // Kolejka nagrań czekających na wysłanie (przetrwa brak internetu i odświeżenie strony).
  async qPut(k, v) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction("queue", "readwrite"); t.objectStore("queue").put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); },
  async qDel(k) { const db = await this.open(); return new Promise(res => { const t = db.transaction("queue", "readwrite"); t.objectStore("queue").delete(k); t.oncomplete = () => res(); t.onerror = () => res(); }); },
  async qKeys() { const db = await this.open(); return new Promise(res => { const q = db.transaction("queue").objectStore("queue").getAllKeys(); q.onsuccess = () => res(q.result.map(String).sort()); q.onerror = () => res([]); }); },
  async qGet(k) { const db = await this.open(); return new Promise(res => { const q = db.transaction("queue").objectStore("queue").get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); },
};

// ---------- Google Drive bez programu na komputerze: skrypt Google Apps Script (kamera/drive-skrypt.gs) ----------
// Strona wysyła każdy plik nagrania prosto przez internet na Google Drive właściciela — nic nie zależy
// od dysku C: ani od programu „Dysk Google na komputer”. Token do skryptu wyliczany jest z klucza PIN-u.
const cloud = (() => {
  const enabled = !!DRIVE_SCRIPT_URL;
  let token = null;
  async function call(action, extra = {}, timeoutMs = 60000) {
    token ??= [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`drive:${ACCESS_KEY}`)))].map(b => b.toString(16).padStart(2, "0")).join("");
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      // text/plain = bez zapytania wstępnego CORS (Apps Script go nie obsługuje).
      const res = await fetch(DRIVE_SCRIPT_URL, { method: "POST", body: JSON.stringify({ action, token, ...extra }), headers: { "Content-Type": "text/plain;charset=utf-8" }, signal: ctrl.signal });
      if (!res.ok) throw new Error(`Google Drive odpowiedział ${res.status}`);
      const out = await res.json();
      if (out.error) throw new Error(out.error);
      systemStore.component("cloudAccess", { status: "healthy", message: "Usługa chmury odpowiedziała poprawnie." });
      return out;
    } catch (e) {
      const message = e?.name === "AbortError" ? "Przekroczono czas zapytania do chmury." : errText(e);
      systemStore.component("cloudAccess", { status: /token|unauthor|401|403/i.test(message) ? "auth_required" : "degraded", message });
      throw new Error(e?.name === "AbortError" ? "przekroczono czas wysyłania" : errText(e));
    } finally { clearTimeout(t); }
  }
  let mbps = 0; // zmierzona szybkość ostatniego wysłania (Mb/s)
  let progress = null; // { name, sent, total, t0 } — bieżące wysyłanie (widoczne w stanie kamery)
  // Wysyłanie pliku zwykłym „prostym” zapytaniem (fetch, text/plain). Uwaga: nasłuch postępu w XHR
  // (xhr.upload.onprogress) wymusza zapytanie wstępne CORS, którego Apps Script nie obsługuje — wtedy nic nie wychodzi.
  async function post(body, timeoutMs, name) {
    progress = { name, size: body.length, t0: Date.now() };
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(DRIVE_SCRIPT_URL, { method: "POST", body, headers: { "Content-Type": "text/plain;charset=utf-8" }, signal: ctrl.signal });
      if (!res.ok) throw new Error(`Google Drive odpowiedział ${res.status}`);
      const out = await res.json();
      if (out.error) throw new Error(out.error);
      return out;
    } catch (e) {
      throw new Error(e?.name === "AbortError" ? `przekroczono czas wysyłania (${Math.round(timeoutMs / 60000)} min)` : errText(e));
    } finally { clearTimeout(t); progress = null; }
  }
  const toBase64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => { const u = String(r.result), i = u.indexOf("base64,"); res(i < 0 ? "" : u.slice(i + 7)); }; r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  // Wersja skryptu Google: 2+ umie wysyłanie wznawialne (duże pliki kawałkami prosto do Google Drive).
  // Dopóki skrypt jest w starej wersji, sprawdzamy co 10 min — po jego aktualizacji duże pliki ruszą same.
  let scriptVersion = 0, versionAt = 0;
  async function version() {
    if (scriptVersion < 2 && Date.now() - versionAt > 10 * 60000) {
      versionAt = Date.now();
      try { scriptVersion = Number((await call("ping", {}, 30000)).version) || 1; } catch { scriptVersion ||= 1; }
    }
    return scriptVersion;
  }
  // Jeden kawałek pliku prosto do Google Drive (adres sesji od skryptu). 308 = kawałek przyjęty, czekamy na kolejne.
  function putChunk(url, part, start, total) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("PUT", url);
      x.setRequestHeader("Content-Range", `bytes ${start}-${start + part.size - 1}/${total}`);
      x.timeout = 10 * 60000;
      x.upload.onprogress = e => { if (progress) progress.sent = start + e.loaded; };
      x.onload = () => {
        if (x.status === 308) return resolve(null);
        if (x.status === 200 || x.status === 201) { try { return resolve(JSON.parse(x.responseText)); } catch { return resolve({}); } }
        reject(new Error(`Google Drive odpowiedział ${x.status}`));
      };
      x.onerror = () => reject(new Error("przerwane połączenie z Google Drive"));
      x.ontimeout = () => reject(new Error("przekroczono czas wysyłania kawałka"));
      x.send(part);
    });
  }
  const CHUNK = 8 * 1024 * 1024; // wielokrotność 256 KB (wymóg Google)
  async function uploadResumable(blob, name, events, mime) {
    const s = await call("session", { name, mime, size: blob.size }, 60000);
    if (s.duplicate) return s;
    if (!s.url) throw new Error("Google Drive nie dał adresu wysyłania");
    progress = { name, size: blob.size, sent: 0, t0: Date.now() };
    try {
      let out = null;
      for (let start = 0; start < blob.size; start += CHUNK) out = await putChunk(s.url, blob.slice(start, Math.min(blob.size, start + CHUNK)), start, blob.size);
      if (events.length) await call("events", { name, events }).catch(() => {});
      mbps = blob.size * 8 / Math.max(1, Date.now() - progress.t0) / 1000;
      return { id: out?.id, size: Number(out?.size ?? blob.size) };
    } finally { progress = null; }
  }

  async function upload(blob, name, events = []) {
    // Typ bez kodeków („video/webm;codecs=vp9,opus” → „video/webm”) — przecinek psuł adres data: przy kodowaniu.
    const mime = (blob.type || "video/webm").split(";")[0];
    if (blob.size && await version() >= 2) {
      try { return await uploadResumable(blob, name, events, mime); }
      catch (e) {
        // Skrypt bez zgody na UrlFetchApp (brak uprawnienia „połączenia zewnętrzne”): pliki do ~30 MB
        // wysyłamy starym sposobem, który tej zgody nie potrzebuje.
        if (!/UrlFetchApp|uprawnie|permission/i.test(String(e?.message || e)) || blob.size > 30 * 1048576) throw e;
      }
    }
    const t0 = Date.now();
    token ??= [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`drive:${ACCESS_KEY}`)))].map(b => b.toString(16).padStart(2, "0")).join("");
    const body = JSON.stringify({ action: "upload", token, name, mime, events, data: await toBase64(new Blob([blob], { type: mime })) });
    const out = await post(body, 25 * 60000, name); // wolne łącze + podgląd na żywo
    if (!out.duplicate) mbps = (blob.size * 8 * 4 / 3) / Math.max(1, Date.now() - t0) / 1000;
    return out;
  }
  // Druga, niezależna kontrola po wysłaniu. Samo HTTP 200 nie wystarcza do
  // skasowania kopii tymczasowej: Drive musi jeszcze zwrócić ten sam plik z
  // właściwego dnia, o identycznym rozmiarze i (gdy jest dostępny) identyfikatorze.
  async function verifyUploaded(name, expectedSize, uploadResult = {}) {
    const m = /^kamera-(\d{4}-\d{2}-\d{2})_/.exec(name || "");
    if (!m) throw new Error("kontrola Drive: nieprawidłowa nazwa pliku");
    const listing = await call("day", { day: m[1] }, 60000);
    const candidates = (listing?.hours || []).flatMap(h => h.files || []).filter(f => f.name === name && Number(f.size) === Number(expectedSize));
    const found = uploadResult?.id ? candidates.find(f => f.id === uploadResult.id) : candidates[0];
    if (!found) throw new Error("kontrola Drive: plik nie jest jeszcze widoczny lub ma inny rozmiar");
    return found;
  }
  // Opis bieżącego wysyłania: „Wysyłam kamera-…webm (62 MB): 45%, 1.8 Mb/s” albo „… od 3 min”.
  function sending() {
    if (!progress) return "";
    const sec = Math.max(1, (Date.now() - progress.t0) / 1000);
    const mb = Math.round(progress.size / 1048576);
    if (progress.sent !== undefined) return `Wysyłam ${progress.name} (${mb} MB): ${Math.round(100 * progress.sent / progress.size)}%, ${(progress.sent * 8 / sec / 1e6).toFixed(1)} Mb/s.`;
    return `Wysyłam ${progress.name} (${mb} MB) od ${Math.floor(sec / 60)} min.`;
  }
  return { enabled, call, upload, verifyUploaded, sending, version, get big() { return scriptVersion >= 2; }, get mbps() { return mbps; } };
})();

// ---------- Nagrywanie ciągłe 24/7 → trwałe pliki na dysku komputera-kamery ----------
// Każdy 10-minutowy plik najpierw trafia do wybranego folderu na dysku. IndexedDB jest tylko podręczną
// kopią do szybkiego odtwarzania na telefonie przez WebRTC. Nowe pliki są
// automatycznie przenoszone do prywatnego Google Drive po potwierdzonym zapisie.
// Nagranie Full HD z celem 60 kl./s bez obniżania płynności podczas bezruchu.
const REC_MIME = (() => {
  if (typeof MediaRecorder === "undefined") return null;
  // MP4/H.264: odtwarza go iPhone i przyjmuje WhatsApp/Messenger; zapasowo WebM (AV1/VP9).
  // Samo „video/mp4” bez kodeka bywa VP9 w MP4, którego iPhone nie odtworzy — więc dopiero po WebM.
  return ["video/mp4;codecs=avc1,mp4a", "video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.4d0028,mp4a.40.2", "video/mp4;codecs=avc1,opus", "video/mp4;codecs=avc1",
    "video/webm;codecs=av01,opus", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find(t => MediaRecorder.isTypeSupported(t)) ?? "";
})();
const SLOW_FPS = 60, FAST_FPS = 60, FAST_HOLD_MS = 10000;
const REC_AUDIO_BPS = 64000;

const archive = (() => {
  let localSaveFailures = 0, updateSource = null;
  let folderReceipt = null, folderWriteError = "";
  let source = null, recStream = null, running = false, rec = null, segTimer = null, clock = null;
  let starting = null, startGeneration = 0, recordingError = "", firstDataReady = false, recordingMime = REC_MIME;
  let recSince = 0, saved = 0, lastName = "", lastError = "", queued = 0, sentToDrive = 0, verifiedToDrive = 0, lastVerified = "", pumping = false, retryTimer = null, looped = 0;
  let local = { count: 0, bytes: 0, oldest: 0 }, free = Infinity, persisted = false;
  let diskFiles = { count: 0, bytes: 0, oldest: 0 };
  let disk = { selected: false, name: "", ready: false, saved: 0, error: "" };
  let fast = false, slowTimer = null, segStart = 0, watermarkStop = null, recordingFps = 0;
  // Segment może mieć setki MB. Przy aktualizacji strony nie wolno przeładować
  // karty zanim MediaRecorder, zapis na dysku i kolejka Drive zakończą pracę.
  const stopped = new WeakMap(), pendingSaves = new Set();
  // Limit skryptu Google w starej wersji (bez wysyłania w kawałkach): ok. 35 MB pliku.
  const MAX_UPLOAD = 34 * 1024 * 1024;
  const oversize = new Set();
  // Wykrywanie ruchu oznacza zdarzenia na osi czasu, ale nie obniża jakości pliku.
  const adaptive = () => false;

  async function refreshLocal() {
    try { local = await recstore.stats(); free = (await recstore.space()).free; } catch { /* brak IndexedDB */ }
    try {
      const files = await diskstore.list();
      diskFiles = { count: files.length, bytes: files.reduce((sum, f) => sum + f.size, 0), oldest: files.length ? Math.min(...files.map(f => nameTime(f.name) || f.lastModified)) : 0 };
    } catch { /* folder zostanie opisany przez stan dysku */ }
    render();
  }

  // Jednorazowa naprawa starszych nagrań (zapisanych bez długości): po kolei, z przerwami, żeby nie obciążać komputera.
  async function repairOld() {
    if (prefs.durFix1) return;
    let fixed = 0;
    const pause = () => new Promise(r => setTimeout(r, 1500));
    try {
      for (const m of await recstore.list()) {
        const b = await recstore.blob(m.name); if (!b) continue;
        const out = await fixMp4Duration(b).catch(() => b);
        if (out !== b) { await recstore.replaceBlob(m.name, out); fixed++; }
        await pause();
      }
      for (const f of await diskstore.list()) {
        const out = await fixMp4Duration(f).catch(() => f);
        if (out !== f && await diskstore.save(f.name, out)) fixed++;
        await pause();
      }
      prefs.durFix1 = true; savePrefs();
      if (fixed) toastMsg(`Naprawiono ${fixed} starszych nagrań — można je przewijać.`);
    } catch { /* spróbujemy przy następnym uruchomieniu */ }
  }

  async function init() {
    setTimeout(repairOld, 60000);
    persisted = !!(await recstore.persist());
    try { disk = { ...disk, ...(await diskstore.status()) }; } catch (e) { disk.error = errText(e); }
    // Stara kolejka z ręcznego przesyłania nie może niejawnie wysłać archiwalnych
    // plików. Automatycznie dodawane są tylko nowe fragmenty po tej aktualizacji.
    if (!prefs.siteOnly) {
      try {
        for (const k of await idb.qKeys()) {
          const it = await idb.qGet(k);
          if (it?.blob && !(await recstore.meta(k))) {
            const t = nameTime(k) || Date.now();
            await recstore.put({ name: k, start: t, end: t + 600000, events: it.events || [], type: it.blob.type, uploaded: false }, it.blob);
          }
          await idb.qDel(k);
        }
        prefs.siteOnly = true; savePrefs();
      } catch { /* spróbujemy przy następnym uruchomieniu */ }
    }
    await refreshLocal();
    void resume().catch(() => {});
    pump();
    clearInterval(init.timer);
    init.timer = setInterval(refreshLocal, 60000);
  }

  // Wysyła na Google Drive kolejkę. Element może wskazywać plik w IndexedDB
  // (ref), w tymczasowym folderze Pulpitu (diskRef), albo zawierać starą kopię blob.
  async function pump() {
    if(globalThis.__HOME_SECURITY_STORAGE_BRIDGE__)return; // Native policy owns all new uploads; preserve the old queue without sending behind its controls.
    if (!cloud.enabled || pumping) return;
    pumping = true; clearTimeout(retryTimer);
    const skip = new Set();
    oversize.clear();
    const failed = (name, e) => { skip.add(name); lastError = `Nie udało się wysłać ${name} na Google Drive (${errText(e)}). Spróbuję ponownie.`; };
    try {
      // A failed preflight must release pumping and schedule a retry too.
      await cloud.version();
      for (;;) {
        const keys = await idb.qKeys();
        queued = keys.length; render();
        let key = null, item = null, data = null;
        for (const k of keys) {
          if (skip.has(k)) continue;
          const it = await idb.qGet(k);
          const b = it?.blob || (it?.ref ? await recstore.blob(it.ref) : null) || (it?.diskRef ? await diskstore.load(it.diskRef) : null);
          if (!b) { failed(k, new Error("Brak dostępu do lokalnego pliku; zachowuję kolejkę. Przywróć dostęp do folderu archiwum.")); continue; }
          if (!cloud.big && b.size > MAX_UPLOAD) { skip.add(k); oversize.add(k); continue; }
          if (!data || b.size < data.size) { key = k; item = it; data = b; }
        }
        if (!key) break;
        try {
          const uploaded = await cloud.upload(data, key, item.events || []);
          const verified = await cloud.verifyUploaded(key, data.size, uploaded);
          // Po potwierdzeniu kopii w chmurze oznaczamy plik jako wysłany, ale
          // nigdy nie usuwamy lokalnego materiału DVR z komputera-kamery.
          if (item.ref) await recstore.update(item.ref, { uploaded: true }).catch(() => {});
          await idb.qDel(key);
          sentToDrive++; verifiedToDrive++; lastVerified = `${verified.name} · ID ${verified.id}`; lastError = "";
          // Retencja działa tylko w wyznaczonym folderze nagrań Drive. Błąd
          // sprzątania nie wpływa na bezpiecznie wysłany bieżący fragment.
          cloud.call("cleanup", { days: prefs.retentionDays }).catch(() => {});
        } catch (e) { failed(key, e); }
      }
    } catch (e) {
      lastError = `Nie udało się wysłać na Google Drive (${errText(e)}). Ponawiam za minutę.`;
    } finally {
      pumping = false; render();
      if (skip.size || lastError) retryTimer = setTimeout(pump, 60000);
    }
  }

  // Ręczne „☁️ Wyślij na Google Drive” z telefonu.
  async function requestUpload(name) {
    const m = await recstore.meta(name);
    const diskFile = !m ? await diskstore.load(name) : null;
    if (!m && !diskFile) throw new Error("tego nagrania nie ma już na komputerze");
    if (m?.uploaded) return { uploaded: true };
    await idb.qPut(name, m ? { ref: name, events: m.events || [] } : { diskRef: name, events: [] });
    pump();
    return { queued: true };
  }

  let segEvents = null; // zdarzenia (ruch / dźwięk) w bieżącym pliku nagrania
  function markEvent(ev) { segEvents?.push({kind:ev.kind,at:ev.at,...(ev.thumbnail?{thumbnail:ev.thumbnail}:{})}); }

  async function save(data, name, events, start, end) {
    // Długość nagrania wpisana od razu do pliku — przewijanie działa w każdym odtwarzaczu (telefon, WhatsApp, Windows).
    data = await fixMp4Duration(data).catch(() => data);
    let nativePolicy = null, nativeQueued = false;
    if (recordingStorage.webview) {
      try { nativePolicy = await recordingStorage.refresh(); }
      catch (error) { nativePolicy=recordingStorage.state;lastError = `Nie potwierdzono miejsca zapisu: ${errText(error)}. Zachowuję plik awaryjnie.`; }
      if (nativePolicy?.connected && nativePolicy.mode !== 'local') {
        try {
          await spoolRecording(data,name,nativePolicy); nativeQueued=true;
          if(nativePolicy.mode==='cloud') {
            saved++;lastName=name;folderWriteError='';
            folderReceipt={name,bytes:data.size,folder:'bufor Google Drive — oczekuje na wysłanie',verifiedAt:Date.now()};
            render(); return;
          }
        } catch(error) { lastError=`Wysyłka Drive oczekuje na ponowienie: ${errText(error)}`; }
      }
    }
    let savedToDisk = false;
    try {
      savedToDisk = nativePolicy?.mode==='cloud' ? false : await diskstore.save(name, data);
      if (savedToDisk) {
        folderReceipt = { name, bytes: data.size, folder: disk.name, verifiedAt: Date.now() };
        folderWriteError = "";
        disk.saved++; disk.ready = true; disk.error = ""; saved++; lastName = name; lastError = "";
      }
      else if (disk.selected) { disk.ready = false; disk.error = "Brak zgody na zapis do folderu. Wybierz folder ponownie."; }
    } catch (e) { disk.error = `Nie udało się zapisać do folderu: ${errText(e)}`; }
    if (!savedToDisk) folderWriteError = nativePolicy?.mode==='cloud' ? 'Przekazanie do bufora Drive niepotwierdzone. Fragment zachowuję w pamięci awaryjnej do ponowienia.' : disk.error || "Folder nie został wybrany. Brak potwierdzenia zapisu do folderu.";
    // Bez folderu archiwum (albo gdy zapis do niego się nie udał) nagranie trafia do pamięci strony —
    // To zapis zapasowy, który również może zawieść, np. przy pełnym dysku.
    if (!savedToDisk || (nativePolicy?.mode==='both'&&!nativeQueued)) {
      try {
        await recstore.put({ name, start, end, events: events || [], thumbnail:captureEventFrame(video), type: data.type, uploaded: false,
          pendingNative:!!recordingStorage.webview&&!nativeQueued&&(!nativePolicy||nativePolicy.mode!=='local'), cloudOnly:nativePolicy?.mode==='cloud' }, data);
        saved++; lastName = name; lastError = "";
      } catch (e) { localSaveFailures++; lastError = `Nie udało się zapisać ${name}: ${errText(e)}`; }
    }
    // Kolejka powstaje dopiero po pełnym lokalnym zapisie. Gdy nie ma internetu,
    // plik pozostaje na Pulpicie i wysyłka zostanie ponowiona automatycznie.
    if (!recordingStorage.webview && prefs.driveAuto && cloud.enabled && (savedToDisk || await recstore.meta(name))) {
      await idb.qPut(name, savedToDisk
        ? { diskRef: name, events: events || [], cleanupLocal: false }
        : { ref: name, events: events || [], cleanupLocal: false });
      queued++;
    }
    refreshLocal();
    pump();
  }

  // Kopia obrazu tylko do nagrywania: pełna rozdzielczość kamery, zmienna liczba klatek
  // oraz trwały znacznik daty i godziny wewnątrz zapisanego kadru.
  async function makeRecStream(s) {
    const v = s.getVideoTracks()[0]?.clone();
    fast = !adaptive();
    if (v) { try { await v.applyConstraints({ frameRate: { ideal: fast ? FAST_FPS : SLOW_FPS } }); } catch { /* zostaje bieżąca płynność kamery */ } }
    if (!v || !HTMLCanvasElement.prototype.captureStream) return new MediaStream([...(v ? [v] : []), ...s.getAudioTracks()]);
    const input = document.createElement("video");
    input.muted = true; input.playsInline = true;
    try {
      await prepareRecordingVideo(input, new MediaStream([v]));
      const settings = v.getSettings();
      // Nie twórz sztucznie dodatkowych klatek, kiedy kamera fizycznie daje
      // mniej niż 60 FPS. Zapis zachowuje Full HD i każdą prawdziwą klatkę,
      // ale nie obciąża komputera kopiami tych samych obrazów.
      recordingFps = Math.max(1, Math.min(FAST_FPS, Math.round(settings.frameRate || FAST_FPS)));
      const srcW = settings.width || input.videoWidth || 1280, srcH = settings.height || input.videoHeight || 720;
      // 360p: mały obraz; pozostałe jakości — pełna rozdzielczość kamery.
      const scale = recQuality().height ? Math.min(1, recQuality().height / srcH) : 1;
      const width = Math.round(srcW * scale / 2) * 2, height = Math.round(srcH * scale / 2) * 2;
      const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("brak obsługi znacznika obrazu");
      // Rysujemy tylko tyle klatek, ile nagrywamy (5 kl./s w spokoju, 30 przy ruchu) — wcześniej ~60 kl./s
      // w pełnej rozdzielczości mocno grzało procesor (głośne wentylatory). Napis liczony raz na sekundę.
      let frame = 0, stopped = false, lastSec = -1, text = "";
      const draw = () => {
        if (stopped) return;
        if (input.readyState >= 2) {
          if (prefs.media === "a") { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, width, height); } // tylko dźwięk
          else { if (lightSw) ctx.filter = swFilter(lightSw); ctx.drawImage(input, 0, 0, width, height); ctx.filter = "none"; }
          const sec = Math.floor(Date.now() / 1000);
          if (sec !== lastSec) { lastSec = sec; text = `KAMERA DOMOWA · ${new Date().toLocaleString("pl-PL", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })}`; }
          const size = Math.max(20, Math.round(width / 38));
          ctx.font = `700 ${size}px Arial, sans-serif`; ctx.textBaseline = "middle";
          const pad = Math.round(size * .6), boxW = Math.ceil(ctx.measureText(text).width + pad * 2), boxH = Math.round(size * 1.8);
          const x = width - boxW - pad, y = pad;
          ctx.fillStyle = "rgba(3, 8, 22, .78)"; ctx.fillRect(x, y, boxW, boxH);
          ctx.strokeStyle = "rgba(196, 181, 253, .9)"; ctx.lineWidth = Math.max(2, Math.round(size / 13)); ctx.strokeRect(x, y, boxW, boxH);
          ctx.fillStyle = "#ffffff"; ctx.fillText(text, x + pad, y + boxH / 2);
        }
        frame = setTimeout(draw, 1000 / (fast ? recordingFps : Math.min(recordingFps, SLOW_FPS)));
      };
      draw();
      const marked = canvas.captureStream(fast ? recordingFps : Math.min(recordingFps, SLOW_FPS)).getVideoTracks()[0];
      watermarkStop = () => { stopped = true; clearTimeout(frame); input.pause(); input.srcObject = null; v.stop(); marked.stop(); };
      return new MediaStream([marked, ...s.getAudioTracks()]);
    } catch {
      input.pause(); input.srcObject = null;
      return new MediaStream([v, ...s.getAudioTracks()]);
    }
  }

  function setFps(fps) { recStream?.getVideoTracks()[0]?.applyConstraints({ frameRate: { ideal: fps, max: fps } }).catch(() => {}); }

  // Ruch lub dźwięk: od razu 30 kl./s, powrót do 5 kl./s po 10 s spokoju.
  function activity() {
    if (!running || !adaptive()) return;
    if (!fast) { fast = true; setFps(FAST_FPS); render(); }
    clearTimeout(slowTimer);
    slowTimer = setTimeout(() => { fast = false; setFps(SLOW_FPS); render(); }, FAST_HOLD_MS);
  }

  function startSegment() {
    if (!running || !recStream) return;
    const startedAt = new Date();
    segStart = startedAt.getTime();
    const opts = { ...(recordingMime ? { mimeType: recordingMime } : {}), videoBitsPerSecond: recQuality().bps, audioBitsPerSecond: REC_AUDIO_BPS, ...(recQuality().cbr ? { videoBitrateMode: "constant" } : {}) };
    let r;
    try { r = new MediaRecorder(recStream, opts); }
    catch {
      const { videoBitrateMode, ...plain } = opts; // starsza przeglądarka bez stałej przepływności
      try { r = new MediaRecorder(recStream, plain); }
      catch { r = new MediaRecorder(recStream); } // kodek niedostępny — domyślny przeglądarki
    }
    const chunks = [], events = [];
    segEvents = events;
    r.ondataavailable = e => { if (e.data.size) {chunks.push(e.data);if(rec===r&&!firstDataReady){firstDataReady=true;render();}} };
    let resolveStopped;
    const finished = new Promise(resolve => { resolveStopped = resolve; });
    stopped.set(r, finished);
    r.onstop = async () => {
      try {
        if (!chunks.length) return;
        const type = r.mimeType || REC_MIME || "video/webm";
        const file = new Blob(chunks, { type });
        if (!file.size) return; // przerwane przełączenie nigdy nie tworzy pustego „nagrania”
        const saving = save(file, `kamera-${stamp(startedAt)}.${extFor(type)}`, events, startedAt.getTime(), Date.now());
        pendingSaves.add(saving);
        try { await saving; }
        finally { pendingSaves.delete(saving); }
      } catch (e) {
        localSaveFailures++; lastError = `Nie udało się domknąć nagrania: ${errText(e)}`;
        render();
      } finally { resolveStopped(); }
    };
    r.onerror = e => { lastError = `Błąd nagrywania: ${errText(e.error || e)}`; render(); };
    firstDataReady=false;
    r.start(1000);
    rec = r;
    clearTimeout(segTimer);
    segTimer = setTimeout(rotate, Number(prefs.segmentMin) * 60000);
    return r;
  }

  // Nowy plik startuje zanim zamkniemy poprzedni — bez dziury w nagraniu.
  function rotate() {
    const old = rec;
    if (running && source) startSegment();
    if (old && old.state !== "inactive") old.stop();
  }

  async function resume() {
    if (starting) { await starting; if (!running && source) return resume(); return; }
    if (running || !source) { render(); return; }
    if (REC_MIME === null) throw new Error("Ta przeglądarka nie obsługuje nagrywania.");
    const generation=startGeneration;
    const currentSource=source;
    recordingError="";
    starting=(async()=>{
      let prepared=null;
      try {
        prepared=await makeRecStream(currentSource);
        if (generation!==startGeneration || source!==currentSource) { watermarkStop?.();watermarkStop=null;prepared.getVideoTracks().forEach(track=>track.stop()); return; }
        recStream=prepared;running=true;recSince=Date.now();
        const fallback="video/webm;codecs=vp8,opus";
        const candidates=[...new Set([recordingMime,MediaRecorder.isTypeSupported(fallback)?fallback:""])];
        let startFailure=null,accepted=false;
        for(const candidate of candidates){
          if(generation!==startGeneration)break;
          recordingMime=candidate;const attempt=startSegment();
          try{await waitForRecorderData(attempt);accepted=true;break;}
          catch(error){startFailure=error;clearTimeout(segTimer);if(attempt.state!=="inactive")attempt.stop();await stopped.get(attempt);if(rec===attempt)rec=null;}
        }
        if(!accepted)throw startFailure||new Error("Rejestrator nie potwierdził rozpoczęcia zapisu.");
        if(generation!==startGeneration)return;
        recordingError="";
        clearInterval(clock);
        clock=setInterval(()=>{$("recTime").textContent=fmtTime(Math.floor((Date.now()-recSince)/1000));},1000);
      } catch(error) {
        if(generation===startGeneration){running=false;recSince=0;clearInterval(clock);clearTimeout(segTimer);recordingError=errText(error);lastError=`Nie uruchomiono nagrywania: ${recordingError}`;watermarkStop?.();watermarkStop=null;prepared?.getVideoTracks().forEach(track=>track.stop());recStream=null;rec=null;}
        throw error;
      } finally {render();}
    })();
    try {await starting;} finally {starting=null;render();}
  }

  function halt() {
    startGeneration++;
    running = false;
    clearTimeout(segTimer); clearInterval(clock); clearTimeout(slowTimer);
    const active = rec, done = active ? stopped.get(active) : null;
    if (active && active.state !== "inactive") active.stop();
    rec = null;
    const stopWatermark = watermarkStop; watermarkStop = null;
    const rs = recStream; recStream = null;
    setTimeout(() => { stopWatermark?.(); rs?.getVideoTracks().forEach(t => t.stop()); }, 1000);
    return done || Promise.resolve();
  }

  function start(s) { source = s; return resume(); }
  function stop() { const done = halt(); source = null; render(); return done; }
  function restart() { if (running) { halt(); return resume(); } else render(); }
  async function flush(done = Promise.resolve()) {
    await done;
    // Obrót segmentu może domykać poprzedni plik równolegle — poczekaj także
    // na niego, aby aktualizacja nie urwała prawidłowo rozpoczętego zapisu.
    while (pendingSaves.size) await Promise.allSettled([...pendingSaves]);
  }

  async function sendCurrentFragment() {
    const active = rec;
    const done = active ? stopped.get(active) : Promise.resolve();
    if (running && active) rotate(); // next segment starts first; camera remains live
    await flush(done);
    await pump();
    return status();
  }
  function saveCurrentFragment() {
    return closeRecordingFragment({current:()=>running&&rec,ready:()=>disk.ready||recordingStorage.state?.mode==='cloud',receipt:()=>folderReceipt,
      rotate:active=>{const done=stopped.get(active);rotate();return done;},flush,error:()=>folderWriteError});
  }
  async function prepareUpdate() {
    updateSource = source;
    const failures = localSaveFailures;
    await flush(stop());
    if (localSaveFailures !== failures) { await abortUpdate(); throw new Error("Nie udało się bezpiecznie zapisać fragmentu."); }
  }
  async function abortUpdate() {
    if (updateSource) { source = updateSource; updateSource = null; await resume(); }
  }

  const gb = n => `${(n / 1073741824).toFixed(1)} GB`;
  function describe() {
    const activeRecording=firstDataReady && recorderActuallyRunning(rec);
    if (REC_MIME === null) return "Ta przeglądarka nie obsługuje nagrywania.";
    let text = prefs.mode === "off" ? "Kamera wstrzymana z telefonu — nie nagrywa i nie nadaje."
      : prefs.mode === "preview" ? "Tylko na żywo — bez zapisu plików."
      : prefs.mode === "rec-only" && activeRecording ? `Tylko zapis (bez transmisji na żywo), pliki co ${prefs.segmentMin} min.`
      : activeRecording && prefs.recordUntil > Date.now() ? `Nagranie jednorazowe do ${new Date(prefs.recordUntil).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}, potem tylko podgląd.`
      : activeRecording ? `Nagrywa bez przerwy (pliki co ${prefs.segmentMin} min).` : "Nagrywanie ruszy, gdy kamera będzie włączona.";
    if (recordingStorage.state?.mode==='cloud') text += ' Nowe nagrania trafiają do bufora wysyłania Drive; nie powstaje stałe archiwum w wybranym folderze komputera.';
    else if (disk.ready) text += ` Trwałe archiwum: folder „${disk.name}”; plików na dysku: ${diskFiles.count} (${gb(diskFiles.bytes)}).`;
    else if (disk.selected) text += ` ⚠ Folder „${disk.name}” czeka na ponowną zgodę Chrome (po odświeżeniu strony) — na komputerze kliknij „Przywróć dostęp do folderu”. Pliki w folderze są bezpieczne; do tego czasu nagrania zapisują się w pamięci strony.`;
    else text += " Nagrania zapisują się w pamięci strony (folder archiwum nie jest ustawiony).";
    text += recordingStorage.state ? ` ${storageDescription(recordingStorage.state)}` : prefs.driveAuto
      ? " Kopia zapasowa: lokalny folder komputera → Google Drive. Lokalna kopia pozostaje na komputerze."
      : " Nagrania pozostają lokalnie na komputerze; kopia Google Drive jest wyłączona.";
    if (local.count) text += ` W pamięci strony: ${local.count} nagrań (${gb(local.bytes)}).`;
    if (Number.isFinite(free)) text += ` Wolne miejsce dla strony: ${gb(free)}${free < 2 * 1073741824 ? " ⚠ mało miejsca — najstarsze nagrania w pamięci strony są kasowane, żeby nagrywanie nie stanęło" : ""}.${persisted ? "" : " Pamięć nietrwała."}`;
    const set = source?.getVideoTracks()[0]?.getSettings?.() || {};
    if (set.width) {
      const actualFps = Math.max(1, Math.round(set.frameRate || recordingFps || FAST_FPS));
      const outputFps = recordingFps || actualFps;
      text += ` Obraz: ${set.width}×${set.height}, kamera ${actualFps} kl./s · zapis ${outputFps} kl./s, ${(recordingMime || "").split(";")[0] || "domyślny kodek"}, jakość ${recQuality().short}.`;
    }
    if (cloud.enabled) {
      if (queued) text += ` Kolejka Google Drive: ${queued}.`;
      if (sentToDrive) text += ` Wysłano: ${sentToDrive}.`;
      if (verifiedToDrive) text += ` Kontrola Google Drive potwierdziła: ${verifiedToDrive}${lastVerified ? ` (${lastVerified})` : ""}.`;
      if (oversize.size) text += ` Za duże na starą wersję skryptu: ${oversize.size}.`;
      const now = cloud.sending();
      if (now) text += ` ${now}`;
    }
    return `${text}${disk.error ? ` ${disk.error}` : ""}${lastError ? ` ${lastError}` : ""}`;
  }

  const status = () => ({ recording: firstDataReady && recorderActuallyRunning(rec), starting: !!starting, recordingError, since: firstDataReady && recorderActuallyRunning(rec) ? recSince : 0, reason: describe(), folder: disk.ready ? disk.name : "nieustawiony", folderReceipt, folderWriteError, lastFile: lastName, saved, queued, migrated: sentToDrive, verifiedToDrive, lastVerified });

  function render() {
    systemStore.component("cloudQueue", { status: pumping ? "uploading" : queued ? "queued" : "idle", queued, verified: verifiedToDrive });
    const previousStorage=systemStore.read("storage");
    const cloudStorage=recordingStorage.state?.mode==='cloud';
    const storageState={status:cloudStorage?'ready':disk.error?"error":disk.ready?"ready":disk.selected?"permission_required":"unselected",name:cloudStorage?'Google Drive — bufor wysyłania':disk.name||"",message:cloudStorage?storageDescription(recordingStorage.state):disk.error||"",saved};
    systemStore.component("storage",storageState);
    if(previousStorage.status!==storageState.status||previousStorage.name!==storageState.name)systemStore.event({component:"storage",level:disk.error?"error":"info",message:disk.error||`Miejsce zapisu: ${disk.ready?disk.name:disk.selected?"wymagana zgoda":"nie wybrano folderu"}.`});
    if(Number.isFinite(previousStorage.saved)&&saved>previousStorage.saved)systemStore.event({component:"storage",level:"info",message:`Potwierdzono ${cloudStorage?'bufor wysyłania Drive':'lokalny zapis'} segmentu: ${lastName}`});
    $("recBadge").hidden = !running;
    $("archiveInfo").textContent = describe();
    const confirmation = $("localSaveConfirmation");
    if (confirmation) {
      confirmation.textContent = folderWriteError
        ? `BRAK POTWIERDZENIA BIEŻĄCEGO ZAPISU: ${folderWriteError}`
        : folderReceipt
          ? `Ostatni potwierdzony zapis do folderu „${folderReceipt.folder}”: ${folderReceipt.name} · ${folderReceipt.bytes.toLocaleString("pl-PL")} bajtów · ${new Date(folderReceipt.verifiedAt).toLocaleString("pl-PL")}. Sprawdzono rozmiar pliku po zamknięciu zapisu.`
          : "Brak potwierdzonego pliku w tej sesji. REC oznacza przechwytywanie, nie potwierdzenie zapisu do folderu.";
      confirmation.dataset.state = folderWriteError ? "error" : folderReceipt ? "verified" : "pending";
    }
    const operational = $("opArchive");
    if (operational) operational.textContent = cloudStorage ? 'Google Drive — sprawdź wysyłkę' : disk.ready ? `Dysk: ${diskFiles.count} pl.` : disk.selected ? "Przywróć dostęp" : "Wybierz folder";
    const btn = $("chooseArchiveDir");
    if (btn && !btn.disabled) btn.textContent = CAN_MANAGE_CAMERA ? "📁 Wybierz folder na komputerze…" : "📁 Wybierz folder komputera nadającego…";
    const restore = $("restoreArchiveDir");
    if (restore) restore.hidden = !CAN_MANAGE_CAMERA || !disk.selected || disk.ready;
  }

  // ----- Dla telefonu (kanał danych): nagrania z pamięci komputera -----
  const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const brief = m => ({ name: m.name, start: m.start, end: m.end, size: m.size, type: m.type, uploaded: !!m.uploaded, thumbnail:m.thumbnail, events: m.events || [] });
  const diskBrief = f => { const start = nameTime(f.name) || f.lastModified; return { name: f.name, start, end: start + 600000, size: f.size, type: f.type, uploaded: false, events: [] }; };
  async function savedFiles() {
    const files = new Map((await recstore.list()).map(m => [m.name, brief(m)]));
    for (const f of await diskstore.list()) if (!files.has(f.name)) files.set(f.name, diskBrief(f));
    return [...files.values()];
  }
  const local_ = {
    async days() {
      const map = {};
      for (const m of await savedFiles()) { const d = dayOf(m.start); map[d] = (map[d] || 0) + 1; }
      return Object.keys(map).sort().reverse().map(day => ({ day, count: map[day] }));
    },
    async list(day) {
      const out = (await savedFiles()).filter(m => dayOf(m.start) === day);
      // Bieżący, jeszcze nagrywany plik — żeby oś czasu sięgała do „teraz”.
      if (running && rec && dayOf(Date.now()) === day) out.push({ name: null, start: segStart, end: Date.now(), recording: true, events: [...(segEvents || [])] });
      return { files: out, now: Date.now() };
    },
    async file(name) {
      const m = await recstore.meta(name), b = m && await recstore.blob(name);
      if (b) return { blob: b, meta: brief(m) };
      const onDisk = await diskstore.load(name);
      return onDisk ? { blob: onDisk, meta: { name, size: onDisk.size, type: onDisk.type, start: nameTime(name), end: nameTime(name) + 600000, events: [] } } : null;
    },
    upload: requestUpload,
    remove: createRecordingDeletion({meta:recstore.meta,diskFile:diskstore.load,removeApp:recstore.remove,removeDisk:diskstore.removeRecording,removeQueued:name=>idb.qDel(name),refresh:refreshLocal}),
  };

  async function localHours(day) {
    const byHour = {};
    for (const f of (await local_.list(day)).files) {
      if (!f.name) continue;
      const hour = `${pad(new Date(f.start).getHours())}-00`;
      (byHour[hour] ||= []).push({ name: f.name, size: f.size, ev: { ruch: (f.events || []).filter(e => e.kind === "ruch").length, dzwiek: (f.events || []).filter(e => e.kind === "dzwiek").length } });
    }
    return Object.keys(byHour).sort().map(hour => ({ hour, files: byHour[hour].sort((a, b) => a.name.localeCompare(b.name)) }));
  }
  async function shareLocal(f) {
    const got = await local_.file(f.name);
    if (!got) throw new Error("tego pliku nie ma w archiwum na dysku");
    const file = new File([got.blob], f.name, { type: got.blob.type || "video/mp4" });
    const canShareFiles = typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
    if (canShareFiles && typeof navigator.share === "function") return navigator.share({ files: [file], title: "Nagranie z kamery" });
    download(got.blob, f.name);
    toastMsg("Pobrano plik — możesz go dodać do Messengera, WhatsAppa, SMS-a lub e-maila.");
  }

  // ----- Biblioteka Google Drive na komputerze (karta „Nagrania”) -----
  async function listDays() { return cloud.enabled ? (await cloud.call("days")).days : []; }
  async function listDay(day) { return cloud.enabled ? (await cloud.call("day", { day })).hours : []; }
  async function remove(t = {}) {
    if (!cloud.enabled) throw new Error("brak skryptu Google Drive");
    await cloud.call("remove", { target: { day: t.day, hour: t.hour, name: t.name } });
  }

  // Chrome po odświeżeniu strony pyta ponownie o zgodę na zapis do folderu — wymaga kliknięcia.
  async function regrantDisk() {
    disk = { ...disk, ...(await diskstore.status(true)) };
    if (disk.ready) { disk.error = ""; folderWriteError = ""; void refreshLocal(); }
    render();
    return disk.ready;
  }

  async function chooseDisk(options) {
    const name = await diskstore.choose(options);
    disk = { ...disk, selected: true, name, ready: true, error: "" };
    folderWriteError = ""; folderReceipt = null;
    render();
    // Folder is already persisted and write-tested. Listing a large archive is background work.
    void refreshLocal();
    return name;
  }
  async function disconnectDisk(removeEmpty = false) {
    if (removeEmpty) await diskstore.deleteEmptyCreatedFolder();
    else await diskstore.disconnect();
    disk = { selected: false, ready: false, name: "", error: "" };
    await refreshLocal(); render();
  }
  async function selectRemoteFolder(path) {
    if ((await idb.qKeys()).length) throw new Error("Najpierw zakończ wysyłanie kolejki Drive. Zmiana folderu mogłaby odłączyć jej pliki.");
    const result = await diskstore.selectRemoteFolder(path);
    disk = { selected:true, ready:true, name:result.name, error:"" };
    folderWriteError = ""; folderReceipt = null;
    await refreshLocal(); render(); return result;
  }

  return { init, chooseDisk, disconnectDisk, selectRemoteFolder, regrantDisk, get diskNeedsGrant() { return disk.selected && !disk.ready; }, start, stop, restart, flush, saveCurrentFragment, sendCurrentFragment, prepareUpdate, abortUpdate, needsGrant: () => false, listDays, listDay, remove, markEvent, activity, status, rewindSince:()=>running?recSince:0, local: local_, localHours, shareLocal };
})();
window.chrome?.webview?.addEventListener("message", async event => {
  const message = event.data;
  if (!CAN_MANAGE_CAMERA || typeof message?.id !== "string") return;
  if (message.type === "desktop.update.abort") { await archive.abortUpdate(); return; }
  if (message.type !== "desktop.update.prepare") return;
  let ok = false;
  try { await archive.prepareUpdate(); ok = true; } catch { /* native update must not restart after a failed save */ }
  window.chrome.webview.postMessage({type:"desktop.update.prepared", id:message.id, ok});
});

// ---------- Kanał sygnalizacji z automatycznym wznawianiem ----------
const signalClient = usesNeonAccounts && !RECEIVER_ONLY ? createNeonSignalClient({ api: accountClient }) : supabase;
function reconnectingChannel({ onSignal, onSubscribed, onChannelRetry, label }) {
  return createReconnectingChannel({
    client: signalClient,
    getName: () => CHANNEL,
    onSignal,
    onSubscribed,
    delayForAttempt: retryDelay,
    onError: error => setStatus(`Błąd połączenia: ${errText(error)}`),
    onRetry: (delay, status, error) => {
      onChannelRetry?.(status, error);
      setStatus(`${label}: utracono połączenie z serwerem. Ponawiam za ${Math.round(delay / 1000)} s…`);
    },
  });
}
const send = (ch, payload) => ch?.send({ type: "broadcast", event: "signal", payload });

// Polecenia zmieniające pracę komputera-kamery muszą być podpisane kluczem z PIN-u.
// Link odbiorcy zawiera tylko nazwę kanału, dlatego nie wystarcza jako uprawnienie do sterowania.
const OWNER_CONTROL = new Set(["mode-set", "quality-set", "media-set", "audio-profile-set", "light-set", "restart", "reload", "folder-browse", "folder-create", "folder-select", "folder-delete-empty", "recording-delete", "storage-snapshot", "storage-set", "storage-connect", "storage-disconnect"]);
const controlText = sig => `${sig.type}|${sig.mode || ""}|${Number(sig.minutes) || 0}|${sig.q || ""}${sig.media ? `|${sig.media}` : ""}${sig.type === "light-set" ? `|L${clampLight(sig.light)}` : ""}${(sig.type.startsWith("folder-") || sig.type.startsWith("storage-") || sig.type === "recording-delete") ? `|F${JSON.stringify(sig.folderEnvelope)}` : ""}`;
const controlSignatureText = sig => controlText(sig) + (sig.type === 'audio-profile-set' ? `|A${sig.audioProfile}` : '') + (sig.commandId ? `|v1|${sig.commandId}|${sig.clientId}|${sig.expiresAt}` : "");
async function signedOwnerControl(payload) {
  if (!ACCESS_KEY) return null;
  const ts = Date.now();
  return { ...payload, ts, mac: await sign(ACCESS_KEY, `${ts}|${controlSignatureText(payload)}`) };
}
async function validOwnerControl(sig) {
  if (!OWNER_CONTROL.has(sig.type) || !ACCESS_KEY || !Number.isFinite(sig.ts) || Math.abs(Date.now() - sig.ts) > 60000 || typeof sig.mac !== "string") return false;
  return sig.mac === await sign(ACCESS_KEY, `${sig.ts}|${controlSignatureText(sig)}`);
}

// ---------- Biblioteka nagrań: polecenia z telefonu (lista / usuwanie podpisane kluczem z PIN-u) ----------
const library = (() => {
  const nonces = new Map(); // jednorazowe numery do podpisywania poleceń usunięcia (ważne 5 min)
  let fails = 0, lockedUntil = 0;
  const newNonce = () => { const n = b64(crypto.getRandomValues(new Uint8Array(16))); nonces.set(n, Date.now() + 300000); return n; };
  setInterval(() => { const now = Date.now(); for (const [k, v] of nonces) if (v < now) nonces.delete(k); }, 60000);

  async function handle(sig, ch) {
    const reply = extra => send(ch, { type: "lib-reply", reqId: sig.reqId, nonce: newNonce(), ...extra });
    try {
      // Widok „Nagrania” ma pokazywać automatyczne pliki komputera-kamery,
      // a nie wyłącznie opcjonalną kopię Google Drive.
      if (sig.type === "lib-days") return reply({ days: await archive.local.days() });
      if (sig.type === "lib-day") return reply({ hours: await archive.localHours(sig.day) });
      if (sig.type === "lib-delete") {
        if (Date.now() < lockedUntil) return reply({ error: "Za dużo błędnych prób — spróbuj za 10 minut." });
        const exp = nonces.get(sig.nonce); nonces.delete(sig.nonce);
        const ok = exp > Date.now() && sig.mac === await sign(ACCESS_KEY, `${sig.nonce}|${targetString(sig.target || {})}`);
        if (!ok) { if (++fails >= 5) { lockedUntil = Date.now() + 600000; fails = 0; } return reply({ error: "Zły PIN.", badPin: true }); }
        fails = 0;
        await archive.remove(sig.target);
        pcLibrary?.refresh();
        return reply({ ok: true });
      }
    } catch (e) { return reply({ error: errText(e) }); }
  }

  return { handle };
})();
let pcLibrary = null;

// ---------- Wykrywanie ruchu i dźwięku (kroki, głosy) na komputerze-kamerze ----------
const fmtClock = t => new Date(t).toLocaleTimeString("pl-PL");
const recentEvents = [];
function renderEvents(listId, items) {
  systemStore.component("cameraEvents", {status:"available",items:items.slice(0,30)});
  const ul = $(listId);
  if (!ul) return;
  ul.replaceChildren(...(items.length ? items.map(e => Object.assign(document.createElement("li"), { textContent: `${fmtClock(e.at)} — ${EVENT_LABEL[e.kind] || e.kind}` }))
    : [Object.assign(document.createElement("li"), { className: "muted", textContent: "Brak zdarzeń." })]));
}
const detector = createDetector({
  getSensitivity: () => prefs.sensitivity,
  getSoundEnabled: () => !!prefs.detectSound,
  onActivity: () => archive.activity(),
  onEvent: ev => {
    const frame=captureEventFrame(video);if(frame)ev.thumbnail=frame;
    archive.markEvent(ev);
    sender.notifyViewers(ev);
    recentEvents.unshift(ev); recentEvents.length = Math.min(recentEvents.length, 30);
    renderEvents("pcEvents", recentEvents);
    renderEvents("viewEvents", recentEvents);
  },
});

// ---------- Jakość WebRTC ----------
// H.264 na pierwszym miejscu (iPhone dekoduje go sprzętowo — płynniej i mniej baterii), reszta jako zapas.
function preferH264(pc) {
  const caps = RTCRtpSender.getCapabilities?.("video");
  if (!caps) return;
  const h264 = caps.codecs.filter(c => /h264/i.test(c.mimeType));
  const rest = caps.codecs.filter(c => !/h264/i.test(c.mimeType));
  for (const t of pc.getTransceivers()) {
    if (t.sender.track?.kind === "video" && t.setCodecPreferences && h264.length) {
      try { t.setCodecPreferences([...h264, ...rest]); } catch { /* przeglądarka bez tej opcji */ }
    }
  }
}

// Chrome zaczyna od ~300 kb/s i powoli podnosi jakość — zaczynamy od razu wysoko, żeby obraz był ostry od pierwszej sekundy.
function fastStart(sdp) {
  const kbps = Math.round(LIVE_MAX_BITRATE / 1000);
  let inVideo = false, inAudio = false;
  return sdp.split("\r\n").map(line => {
    if (line.startsWith("m=")) { inVideo = line.startsWith("m=video"); inAudio = line.startsWith("m=audio"); }
    // Dźwięk na żywo w wysokiej jakości (Opus do 128 kb/s, odporny na utratę pakietów).
    if (inAudio && line.startsWith("a=fmtp:") && line.includes("useinbandfec") && !line.includes("maxaveragebitrate")) return `${line};maxaveragebitrate=128000`;
    if (inVideo && line.startsWith("a=fmtp:") && !line.includes("x-google-start-bitrate")) {
      return `${line};x-google-min-bitrate=600;x-google-start-bitrate=1000;x-google-max-bitrate=${kbps}`;
    }
    return line;
  }).join("\r\n");
}

// Wyższy limit przepływności; przy słabszym łączu równoważy ostrość i płynność.
// cropWidth: szerokość wysyłanego kadru — powyżej Full HD zmniejszamy, żeby łącze i procesor nadążały.
async function tuneVideoSender(pc, cropWidth = 0) {
  for (const sender of pc.getSenders()) {
    if (sender.track?.kind !== "video") continue;
    try {
      const p = sender.getParameters();
      if (!p.encodings?.length) p.encodings = [{}];
      p.encodings[0].scaleResolutionDownBy = Math.max(1, (cropWidth || sender.track.getSettings?.().width || 1920) / LIVE_SEND_WIDTH);
      p.encodings[0].maxBitrate = LIVE_MAX_BITRATE;
      p.encodings[0].maxFramerate = LIVE_SEND_FPS;
      // Priorytetem dla monitoringu jest czytelny, pełny kadr: przy chwilowo
      // słabszym łączu WebRTC ma najpierw zmniejszyć płynność, zamiast
      // niepostrzeżenie zrzucać obraz z Full HD do 720p.
      p.degradationPreference = "maintain-resolution";
      await sender.setParameters(p);
    } catch { /* starsza przeglądarka — zostają ustawienia domyślne */ }
  }
}

// Karta „Kontrola kamery” (komputer i telefon): czy kamera i mikrofon są podłączone, czy obraz dociera,
// czy trwa zapis i jaki był ostatni plik. Dane z komputera-kamery (heartbeat co 15 s).
function renderDiag(d, extra = []) {
  if (!$("diagList") || !d) return;
  const capture = d.camLive ? "track_live" : d.mode === "off" ? "disabled" : d.camError ? "error" : "waiting";
  systemStore.component("capture", { status: capture, camera: d.cam, width: d.w, height: d.h, fps: d.fps, message: d.camError || "" });
  systemStore.component("recording", { status: d.recordingError ? "error" : d.recording ? "recording" : ["preview", "off"].includes(d.mode) ? "idle" : "waiting", message:d.recordingError||"", lastFile: d.lastFile || null });
  systemStore.component("microphone", { status: d.micOn ? "active" : "unused", device: d.mic || null });
  const row = (status, text) => Object.assign(document.createElement("li"), {
    className: status === "error" ? "bad" : status === "warning" ? "warn" : "ok",
    textContent: `${status === "error" ? "❌" : status === "warning" ? "⚠" : "•"} ${text}`
  });
  const rtc = webRtcDiagnostics.snapshot();
  const cloud = systemStore.read("cloudAccess", 120000);
  const rows = [
    row(capture === "error" ? "error" : "info", d.camLive ? `Ścieżka kamery aktywna: ${d.cam || "kamera"} · ${d.w || "?"}×${d.h || "?"} · ustawienie ${d.fps || "?"} FPS` : capture === "disabled" ? "Kamera wyłączona wybranym trybem." : d.camError || "Oczekiwanie na telemetrię kamery."),
    row("info", d.micOn ? `Mikrofon aktywny: ${d.mic || "mikrofon"}` : "Mikrofon nieużywany — nie jest to błąd kamery."),
    ...(d.micOn && d.audioLevels ? [
      row("info", `Poziom mikrofonu przed/po filtrze: ${d.audioLevels.beforeDb} / ${d.audioLevels.afterDb} dBFS. Najcichsze fragmenty ostatniej minuty: ${d.audioLevels.quietBeforeDb} / ${d.audioLevels.quietAfterDb} dBFS. To pomiary cyfrowe, nie natężenie hałasu w pokoju.`)
    ] : []),
    ...(d.micOn && (d.audioLevels?.inputTones?.length || d.audioLevels?.outputTones?.length) ? [
      row("info", `Powtarzające się wąskie tony (przed / po filtrze): ${(d.audioLevels.inputTones || []).map(p => `${p.hz} Hz (+${p.excessDb} dB)`).join(", ") || "brak"} / ${(d.audioLevels.outputTones || []).map(p => `${p.hz} Hz (+${p.excessDb} dB)`).join(", ") || "brak"}. To wskazówka z widma, nie rozpoznanie uszkodzenia sprzętu.`)
    ] : []),
    row("info", d.recording ? "Nagrywanie aktywne." : ["preview", "off"].includes(d.mode) ? "Zapis wyłączony wybranym trybem." : "Oczekiwanie na zapis lub harmonogram."),
    row(rtc.failed ? "error" : "info", `WebRTC tego ekranu: ${rtc.last}`),
    row("info", d.lastFile ? `Ostatni zamknięty plik: ${d.lastFile}` : "Brak zamkniętego segmentu w tej sesji."),
    row(["auth_required", "degraded"].includes(cloud.status) ? "warning" : "info", `Chmura: ${cloud.status}${cloud.message ? " — " + cloud.message : ""}`),
    row("info", `Panel ${VERSION} · segment ${prefs.segmentMin} min · harmonogram ${prefs.recordPlan || "always"}`),
    ...extra
  ];
  $("diagList").replaceChildren(...rows);
  const bad = rows.filter(item => item.className === "bad").length;
  const warnings = rows.filter(item => item.className === "warn").length;
  $("diagSum").textContent = bad ? `Diagnostyka: ${bad} błędów komponentów` : warnings ? `Diagnostyka: ${warnings} ostrzeżeń` : "Diagnostyka — stan komponentów";
  $("diagCard").classList.toggle("warn", !!(bad || warnings));
  // Diagnostyka nigdy nie przejmuje aktywnego ekranu ani nie blokuje PIN-u.
  $("diagTime").textContent = new Date().toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
  $("diagCard").hidden = false;
}
const diagRow = (good, text) => Object.assign(document.createElement("li"), {
  className: good ? "ok" : "warn", textContent: `${good ? "•" : "⚠"} ${text}`
});

// Pasek pod osią czasu: licznik nagrywania (godz:min:s) i przyciski Start / Stop / Restart.
const ctrlState = { recording: false, since: 0, mode: "", until: 0, skew: 0, hasCam: true, quality: "" };
let viewingArchive = false;
function paintSystemPanel() {
  if (!$("systemPanel")) return;
  const active = RECORDING_MODES.has(ctrlState.mode) && ctrlState.recording;
  $("systemView").textContent = viewingArchive ? "Nagranie z archiwum" : ctrlState.mode === "off" ? "Brak obrazu" : "Obraz na żywo";
  $("systemMode").textContent = ctrlState.mode === "off" ? "Kamera wyłączona" : ctrlState.mode === "preview" ? "Na żywo bez zapisu" : ctrlState.mode === "rec-only" ? "Zapis bez transmisji" : active && ctrlState.until > Date.now() + ctrlState.skew ? "Zapis jednorazowy" : active ? "Nagrywanie 24/7" : "Uruchamianie kamery";
  // Na telefonie ustawienia lokalne nie są ustawieniami komputera-kamery.
  // Pokazujemy jakość z ostatniego heartbeat nadajnika, a lokalną tylko jako zapas.
  const activeQuality = REC_QUALITY[ctrlState.quality]?.short || recQuality().short;
  $("systemArchive").textContent = active ? `Plik co ${prefs.segmentMin} min · ${activeQuality.toLowerCase()}` : "Brak zapisu w tym trybie";
  const badge = $("systemStateBadge");
  badge.textContent = viewingArchive ? "ARCHIWUM" : active ? "● NAGRYWA" : ctrlState.mode === "preview" ? "PODGLĄD" : ctrlState.mode === "off" ? "WYŁĄCZONA" : "ŁĄCZENIE";
  badge.dataset.state = viewingArchive ? "archive" : active ? "record" : ctrlState.mode || "waiting";
}
function setCtrlState(s) {
  if (Object.hasOwn(s, "archive")) s.archiveReceivedAt = Date.now();
  Object.assign(ctrlState, s); paintCtrl(); paintSystemPanel();
  const mobileState = $("mobileRecordingState");
  if (mobileState) {
    const rec = Date.now() - (ctrlState.archiveReceivedAt || 0) <= OFFLINE_AFTER_MS ? ctrlState.archive : null;
    const saveError = hasLocalSaveError(rec);
    mobileState.classList.toggle("storageError",saveError);
    const view=localRecordingView(rec,{saveError});
    mobileState.textContent=view.text;
    if($('mobileRecordingDetails'))$('mobileRecordingDetails').textContent=view.details;
  }
}
setInterval(() => { if (ctrlState.archive && Date.now() - (ctrlState.archiveReceivedAt || 0) > OFFLINE_AFTER_MS) setCtrlState({ archive: null }); }, 15000);
function paintCtrl() {
  const now = Date.now() + ctrlState.skew;
  const rec = ctrlState.recording && ctrlState.since > 0;
  $("ctrlTime").textContent = fmtTime(rec ? Math.max(0, Math.floor((now - ctrlState.since) / 1000)) : 0);
  $("ctrlLabel").textContent = !ctrlState.mode ? "łączenie z kamerą…"
    : ctrlState.mode === "off" ? "kamera wyłączona"
    : !ctrlState.hasCam ? "brak obrazu z kamery"
    : rec ? (ctrlState.until > now ? `na żywo · nagrywa jednorazowo (do ${new Date(ctrlState.until).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })})` : "na żywo · nagrywa bez przerwy")
    : ctrlState.mode === "preview" ? "na żywo · bez nagrywania" : ctrlState.mode === "rec-only" ? "tylko zapis · bez transmisji na żywo" : "na żywo · zapis nieaktywny — sprawdź status i harmonogram";
  $("ctrlBar").dataset.state = ctrlState.mode === "off" ? "off" : rec ? "rec" : ctrlState.mode ? "live" : "";
}
setInterval(paintCtrl, 1000);

// Panel „Sterowanie kamerą” (telefon i komputer): podświetla bieżący tryb i pokazuje czas nagrania jednorazowego.
function paintMode(m, until = 0) {
  $("modeCard").hidden = false;
  const once = m === "record" && until > Date.now();
  const shown = once ? "once" : m;
  document.querySelectorAll("#modeCard [data-mode]").forEach(b => b.classList.toggle("on", b.dataset.mode === shown));
  $("onceLeft").textContent = once ? `zostało ${Math.max(1, Math.ceil((until - Date.now()) / 60000))} min` : "Nagraj obraz przez wybrany czas";
  $("modeNow").textContent = { record: "● Na żywo + zapis", once: "⏱ Zapis jednorazowy", "rec-only": "🎞 Tylko zapis", preview: "👁 Sam podgląd", off: "⏸ Wyłączona" }[shown] || "";
  $("modeNow").dataset.mode = shown;
}

// ---------- NADAJNIK (komputer z kamerą) ----------
const sender = (() => {
  const peers = new Map();
  let zoomer = null, cropWidth = 0; // zbliżenie: wycinany kadr z pełnej rozdzielczości kamery
  let stream = null, noisePipeline = null, live = false, heartbeat = null, reportTimer = null, keepAlive = null, camTimer = null, scheduleTimer = null, camAttempt = 0, wakeLock = null, lastCameraError = "", cameraFault = "";
  function stopCapture() {
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    noisePipeline?.close();
    noisePipeline = null;
  }
  // Dwa skróty Windows lub dwie przypadkowo otwarte karty nie mogą nagrywać tą samą kamerą równocześnie.
  // Dzierżawa jest odnawiana co 10 s i po 35 s sama wygasa, np. po awarii przeglądarki.
  const senderLockKey = "prywatna-kamera-sender-lock-v1";
  const senderLockId = crypto.randomUUID();
  let senderLockTimer = null;
  const readSenderLock = () => { try { return JSON.parse(localStorage.getItem(senderLockKey) || "null"); } catch { return null; } };
  const lockFresh = lock => lock && Number.isFinite(lock.at) && Date.now() - lock.at < 35000;
  function renewSenderLock() {
    try { localStorage.setItem(senderLockKey, JSON.stringify({ id: senderLockId, at: Date.now() })); } catch { /* tryb prywatny — kamera pozostaje uruchamialna */ }
  }
  function claimSenderLock() {
    const other = readSenderLock();
    if (lockFresh(other) && other.id !== senderLockId) return false;
    renewSenderLock();
    const check = readSenderLock();
    return !check || check.id === senderLockId;
  }
  function releaseSenderLock() {
    clearInterval(senderLockTimer); senderLockTimer = null;
    try { if (readSenderLock()?.id === senderLockId) localStorage.removeItem(senderLockKey); } catch { /* brak localStorage */ }
  }
  window.addEventListener("storage", e => {
    if (e.key !== senderLockKey || !live) return;
    let lock = null; try { lock = e.newValue && JSON.parse(e.newValue); } catch { /* zły wpis ignorujemy */ }
    if (lockFresh(lock) && lock.id !== senderLockId) {
      setStatus("Druga karta kamery jest już uruchomiona na tym komputerze — nie tworzę podwójnego nagrania.");
      stop();
    }
  });
  const chan = reconnectingChannel({
    label: "Nadajnik",
    onSignal,
    onSubscribed: ch => { if (stream) setStatus(""); send(ch, { type: "broadcaster-ready" }); },
  });

  function renderViewers() { showLive(live && stream && prefs.mode !== "off" ? "NA ŻYWO" : ""); }
  function closePeer(id) {
    const peer = peers.get(id);
    peer?.pc.close();
    peer?.talkAudio?.remove();
    peers.delete(id);
    renderViewers();
  }
  function closeAll() { peers.forEach(p => p.pc.close()); peers.clear(); renderViewers(); }

  // Głos z telefonu na głośniku komputera + potwierdzenie dla telefonu.
  function playTalk(peer, viewerId, ch) {
    const audio = peer.talkAudio;
    const report = status => { if (peers.get(viewerId) === peer) send(ch, { type: "talkback-status", viewerId, status }); };
    if (!audio) return report("waiting");
    const started = () => {
      if (!peer.talkWanted || peer.talkAudio !== audio) return;
      report("playing");
      systemStore.component("talkback", { status: "connected", message: "Rozmowa z telefonu jest odtwarzana na głośniku komputera." });
      toastMsg("🎙 Telefon mówi — głos słychać z głośnika tego komputera.");
    };
    audio.play().then(started).catch(() => {
      report("blocked");
      systemStore.component("talkback", { status: "blocked", message: "Kliknij stronę komputera, aby włączyć rozmowę." });
      toastMsg("🎙 Telefon chce rozmawiać. Kliknij dowolne miejsce w tym oknie, aby włączyć dźwięk.");
      const resume = () => { if (peer.talkWanted && peer.talkAudio === audio) audio.play().then(started).catch(() => {}); };
      document.addEventListener("pointerdown", resume, { once: true, capture: true });
      document.addEventListener("keydown", resume, { once: true, capture: true });
    });
  }

  async function connectViewer(viewerId) {
    const ch = chan.channel;
    if (!ch || !stream) return;
    if (!peers.has(viewerId) && peers.size >= MAX_VIEWERS) return send(ch, { type: "busy", viewerId });
    closePeer(viewerId);
    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    const peer = { pc, pending: [] };
    webRtcDiagnostics.attach(pc, "nadajnik");
    peers.set(viewerId, peer); renderViewers();
    // „Tylko zapis”: bez obrazu i dźwięku na żywo — zostaje kanał danych (telefon nadal przegląda nagrania).
    const out = zoomer?.stream || stream;
    if (prefs.mode !== "rec-only") out.getTracks().forEach(t => pc.addTrack(t, out));
    // Zostawiamy dwukierunkową ścieżkę audio dla rozmowy telefon ↔ komputer.
    // Gdy kamera nie nadaje dźwięku, ta transceiver nadal pozwala telefonowi
    // wysłać swój mikrofon do głośnika przy komputerze.
    const audioTransceiver = pc.getTransceivers().find(t => t.receiver?.track?.kind === "audio");
    if (audioTransceiver) audioTransceiver.direction = "sendrecv";
    else pc.addTransceiver("audio", { direction: "sendrecv" });
    // Ścieżka głosu telefonu istnieje przez całe połączenie (cisza, dopóki telefon
    // nie włączy mikrofonu), więc rozmowa nie wymaga ponownego łączenia obrazu.
    pc.ontrack = event => {
      if (event.track.kind !== "audio") return;
      const audio = document.createElement("audio");
      audio.playsInline = true;
      audio.setAttribute("aria-hidden", "true");
      audio.srcObject = event.streams[0] || new MediaStream([event.track]);
      audio.volume = 1;
      peer.talkAudio?.remove();
      peer.talkAudio = audio;
      document.body.append(audio);
      if (peer.talkWanted) playTalk(peer, viewerId, ch);
    };
    // Kanał danych: telefon ogląda i pobiera nagrania z pamięci tego komputera.
    let lastRewindRead=0;
    serveRecordings(pc.createDataChannel("nagrania", { ordered: true }), {
      ...archive.local,
      rewind: async ({at,ts,mac})=>{
        const now=Date.now();
        if(now-lastRewindRead<120)throw Error("Przesuwaj wolniej, żeby odczytać klatkę.");
        lastRewindRead=now;
        if(!ACCESS_KEY||!validRewindRequest(at,ts,now)||typeof mac!=="string"||mac!==await sign(ACCESS_KEY,rewindProof(viewerId,at,ts)))
          throw Error("Cofanie wymaga dostępu właściciela.");
        return rewindRing.read(at);
      }
    });
    preferH264(pc);
    pc.onicecandidate = e => { if (e.candidate) send(ch, { type: "ice", viewerId, from: "broadcaster", candidate: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (["failed", "closed"].includes(pc.connectionState) && peers.get(viewerId)?.pc === pc) closePeer(viewerId); };
    const offer = await pc.createOffer();
    offer.sdp = fastStart(offer.sdp);
    await pc.setLocalDescription(offer);
    await tuneVideoSender(pc, cropWidth);
    send(ch, { type: "offer", viewerId, sdp: offer });
  }

  async function onSignal(sig) {
    if (typeof sig.type === "string" && sig.type.startsWith("lib-") && sig.type !== "lib-reply") return library.handle(sig, chan.channel);
    if (sig.type === "viewer-join") return connectViewer(sig.viewerId);
    if (sig.type === "viewer-talkback") {
      const peer = peers.get(sig.viewerId);
      // Starsze telefony (bez „live”) same zrywają połączenie i czekają na nowe.
      if (!sig.live || !peer || ["failed", "closed"].includes(peer.pc.connectionState)) {
        if (peer) peer.talkWanted = !!sig.enabled;
        return connectViewer(sig.viewerId).then(() => { const next = peers.get(sig.viewerId); if (next) next.talkWanted = !!sig.enabled; });
      }
      peer.talkWanted = !!sig.enabled;
      if (peer.talkWanted) return playTalk(peer, sig.viewerId, chan.channel);
      peer.talkAudio?.pause();
      return;
    }
    if (sig.type === "zoom" && zoomer) { zoomer.set(sig); return sendZoomState(); }
    if (sig.type === "zoom-get") return sendZoomState();
    // Drugi nadajnik (inna przeglądarka lub profil na tym samym komputerze) ma już obraz z kamery,
    // a to okno nie (kamera zajęta) — wycofujemy się, żeby nie walczyć o kamerę i nie mylić stanu.
    if (sig.type === "heartbeat") {
      if (sig.from && sig.from !== INSTANCE && sig.hasCam && live && !stream) {
        // Okno, na które ktoś patrzy, wygrywa z ukrytym/zminimalizowanym — przejmuje kamerę samo.
        // Starsze okno (bez pola „visible”) nie zna przejęcia — najpierw zdalnie je odświeżamy do nowej wersji.
        // Widoczność okna nie decyduje o własności kamery. Przejęcie wymaga kliknięcia.
        yieldToOther();
      }
      return;
    }
    if (sig.type === "takeover") { if (sig.from && sig.from !== INSTANCE && live) yieldToOther(); return; }
    if (OWNER_CONTROL.has(sig.type)) {
      if (!(await validOwnerControl(sig))) return;
      if (sig.commandId) {
        if (typeof sig.clientId !== "string" || sig.clientId.length > 80) return;
        const isFolder = (sig.type.startsWith("folder-") || sig.type.startsWith("storage-") || sig.type === "recording-delete");
        const args = isFolder ? await openFolder(sig.folderEnvelope, ACCESS_KEY, sig.clientId, sig.commandId)
          : { mode: sig.mode, minutes: sig.minutes, q: sig.q, media: sig.media, light: sig.light, audioProfile: sig.audioProfile };
        const result = await commandDispatcher.execute({ v: 1, id: sig.commandId, name: sig.type, args, expiresAt: sig.expiresAt }, sig.clientId);
        if (isFolder) {
          send(chan.channel, { type:"folder-result", clientId:sig.clientId, envelope:await sealFolder(result,ACCESS_KEY,sig.clientId,sig.commandId) });
          return;
        }
        const reply = { type: "command-result", clientId: sig.clientId, result };
        reply.mac = await sign(ACCESS_KEY, JSON.stringify([reply.clientId, reply.result]));
        send(chan.channel, reply);
        return;
      }
      if (sig.type === "mode-set") return setMode(sig.mode, sig.minutes);
      if (sig.type === "quality-set") return setQuality(sig.q);
      if (sig.type === "media-set") return setMedia(sig.media);
      if (sig.type === 'audio-profile-set') return setAudioProfile(sig.audioProfile);
      if (sig.type === "light-set") return setLight(sig.light);
      if (sig.type === "restart") return restart();
      if (sig.type === "reload") return forceReload();
    }
    if (sig.type === "viewer-leave") return closePeer(sig.viewerId);
    const peer = sig.viewerId ? peers.get(sig.viewerId) : null;
    if (!peer) return;
    if (sig.type === "answer") {
      await peer.pc.setRemoteDescription(sig.sdp);
      for (const c of peer.pending.splice(0)) await peer.pc.addIceCandidate(c);
    } else if (sig.type === "ice" && sig.from === "viewer") {
      if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(sig.candidate); else peer.pending.push(sig.candidate);
    }
  }

  async function requestWakeLock() { try { wakeLock = await navigator.wakeLock?.request("screen") ?? null; } catch { /* brak wsparcia */ } }

  const mediaConstraints = deviceId => ({
    // Full HD 16:9, z preferencją 60 kl./s. "Ideal" oznacza, że słabsza
    // kamera może bezpiecznie wybrać niższą obsługiwaną płynność zamiast błędu.
    video: { width: { ideal: 1920 }, height: { ideal: 1080 }, aspectRatio: { ideal: 16 / 9 }, frameRate: { ideal: LIVE_FPS }, ...(deviceId ? { deviceId: { exact: deviceId } } : {}) },
    // Avoid automatic gain pumping up steady background noise in the default profile.
    audio: prefs.audio ? audioConstraints(prefs.audioProfile || 'clean') : false,
  });
  let cameraLight = "Jasność kamery: sprawdzam…";
  // Ustawienie 0 to prawdziwy automatyczny obraz kamery: bez ręcznego
  // ustawiania jasności, bez kontrastu i bez programowego filtra.
  // Krok ±1…±3 jest wyłącznie świadomą, ręczną korektą właściciela.
  async function optimizeCameraLight(track) {
    if (!track) return;
    const caps = track.getCapabilities?.() || {}, step = clampLight(prefs.light), advanced = {};
    if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes("continuous")) advanced.exposureMode = "continuous";
    if (Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes("continuous")) advanced.whiteBalanceMode = "continuous";
    let hw = false;
    // Na „0” nie dotykamy brightness/exposureCompensation — sterownik kamery
    // zachowuje swój naturalny, automatyczny algorytm. Ręczny krok koryguje
    // wyłącznie ekspozycję, nigdy nie zmienia balansu kolorów ani kontrastu.
    if (step) {
      const r = caps.exposureCompensation;
      if (r && Number.isFinite(r.min) && Number.isFinite(r.max) && r.max > r.min) {
        const mid = (r.min + r.max) / 2;
        let v = mid + (step >= 0 ? r.max - mid : mid - r.min) * step * 0.25;
        if (r.step > 0) v = r.min + Math.round((v - r.min) / r.step) * r.step;
        advanced.exposureCompensation = Math.max(r.min, Math.min(r.max, v));
        hw = true;
      }
    }
    try { if (Object.keys(advanced).length) await track.applyConstraints({ advanced: [advanced] }); }
    catch { hw = false; }
    lightSw = step && !hw ? step : 0;
    cameraLight = step ? `Jasność kamery: ${LIGHT_LABEL[step]}${!hw ? " · korekta programowa (kamera nie ma regulacji ekspozycji)" : ""}` : "Obraz naturalny · automatyczna ekspozycja i balans bieli";
    video.style.filter = lightSw ? swFilter(lightSw) : "";
  }
  function setLight(n) {
    prefs.light = clampLight(n); savePrefs();
    $("lightPick").value = prefs.light; $("lightVal").textContent = LIGHT_LABEL[prefs.light];
    return optimizeCameraLight(stream?.getVideoTracks()[0]).then(() => { beat(); report(); });
  }
  async function prepareCameraStream(s) {
    const track = s.getVideoTracks()[0];
    if (track) { track.contentHint = "motion"; await optimizeCameraLight(track); }
    // Web browsers otherwise capture the Windows default microphone even when
    // a different physical USB webcam was selected. Never guess by device name.
    const result = await preferCameraMicrophone(
      s, navigator.mediaDevices, audioConstraints(prefs.audioProfile || 'clean'), window.MediaStream
    );
    systemStore.component('microphoneSource', {
      status: result.selected ? 'matched' : result.reason,
      note: result.selected ? 'Mikrofon dobrany do kamery USB.' : 'Zachowano dostępny mikrofon.'
    });
    return result.stream;
  }
  const getMedia = async deviceId => {
    try {
      const s = await navigator.mediaDevices.getUserMedia(mediaConstraints(deviceId));
      return prepareCameraStream(s);
    } catch (e) {
      // Brak mikrofonu (odłączony / wyłączony) = przeglądarka odrzuca też obraz. Próbujemy sam obraz.
      if (["NotFoundError", "NotAllowedError", "NotReadableError"].includes(e?.name) && prefs.audio) {
        const s = await navigator.mediaDevices.getUserMedia({ video: mediaConstraints(deviceId).video, audio: false });
        toastMsg("Kamera działa bez dźwięku. Mikrofon jest niedostępny lub nie ma zgody — sprawdź ustawienia Windows.");
        return prepareCameraStream(s);
      }
      // Starsze/tańsze kamery czasem odrzucają 1080p/30 fps mimo że działają bez dodatkowych wymagań.
      if (e?.name !== "OverconstrainedError") throw e;
      const s = await navigator.mediaDevices.getUserMedia({ video: deviceId ? { deviceId: { exact: deviceId } } : true, audio: prefs.audio ? audioConstraints(prefs.audioProfile || 'clean') : false });
      return prepareCameraStream(s);
    }
  };

  function cameraErrorMessage(e) {
    const name = e?.name || "";
    if (name === "NotAllowedError" || name === "SecurityError") return "Brak zgody na kamerę lub mikrofon. W ustawieniach strony zezwól na dostęp, potem kliknij „Spróbuj ponownie”.";
    if (name === "NotReadableError" || name === "TrackStartError") return "Kamera jest zajęta przez inny program albo kartę. Zamknij program używający kamery (np. Teams, Zoom, OBS lub inną kartę), potem kliknij „Spróbuj ponownie”.";
    if (name === "NotFoundError" || name === "DevicesNotFoundError") return "Nie znaleziono kamery. Sprawdź kabel/USB albo wybierz kamerę z listy.";
    if (name === "AbortError") return "Uruchamianie kamery zostało przerwane. Kliknij „Spróbuj ponownie”.";
    return `Nie udało się uruchomić kamery${e?.message ? `: ${e.message}` : ""}. Kliknij „Spróbuj ponownie”.`;
  }

  // Lista kamer do wyboru + automatyczny wybór prawdziwej kamery zamiast wirtualnej.
  // Tylko prawdziwe kamery — wirtualne (OBS, Snap, ManyCam…) nie pojawiają się na liście i nigdy nie są używane.
  async function listCameras() {
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput" && !VIRTUAL_CAM.test(d.label));
    const sel = $("cameraSelect");
    sel.innerHTML = "";
    sel.append(new Option("Automatycznie", ""));
    cams.forEach((c, i) => sel.append(new Option(c.label || `Kamera ${i + 1}`, c.deviceId)));
    sel.value = cams.some(c => c.deviceId === prefs.cameraId) ? prefs.cameraId : "";
    return cams;
  }

  async function openBestCamera() {
    let s;
    try { s = await getMedia(prefs.cameraId); }
    catch (e) {
      if (!prefs.cameraId) throw e;
      prefs.cameraId = ""; savePrefs(); // zapamiętana kamera zniknęła — wybierz automatycznie
      s = await getMedia("");
    }
    const cams = await listCameras().catch(() => []);
    if (VIRTUAL_CAM.test(s.getVideoTracks()[0]?.label || "")) {
      s.getTracks().forEach(t => t.stop());
      if (prefs.cameraId) { prefs.cameraId = ""; savePrefs(); }
      if (!cams.length) throw new Error("nie znaleziono prawdziwej kamery (wirtualne kamery, np. OBS, są pomijane) — podłącz kamerę");
      s = await getMedia(cams[0].deviceId);
    }
    return s;
  }

  function missingVideoTrackMessage() {
    if (camWaitSince) return "Komputer nadal czeka na dostęp do kamery. Sprawdź stan w Monitoringu.";
    if (cameraFault) return cameraFault;
    return "Brak aktywnej ścieżki kamery. Sprawdź stan w Monitoringu.";
  }
  function publicCaptureFault(error, openingDevice) {
    if (!openingDevice) return "Nie udało się przygotować obrazu z kamery. Szczegóły są w Diagnostyce.";
    switch (error?.name) {
      case "NotAllowedError": case "SecurityError":
        return "System nie zezwolił na dostęp do kamery.";
      case "NotReadableError": case "TrackStartError":
        return "System nie udostępnił obrazu z kamery. Urządzenie może być zajęte.";
      case "NotFoundError": case "DevicesNotFoundError":
        return "System nie znalazł dostępnej kamery.";
      default:
        return "Nie udało się otworzyć kamery. Szczegóły są w Diagnostyce.";
    }
  }

  let camWaitSince = 0; // >0 = czekamy na kamerę (np. okno zgody przeglądarki)
  async function acquireCamera() {
    camWaitSince = Date.now();
    let captured = null;
    try {
      captured = await openBestCamera();
      camWaitSince = 0;
      if (!live) { captured.getTracks().forEach(t => t.stop()); return false; }
      const prepared = await createCleanAudioStream(captured, prefs.audioProfile || 'clean');
      if (!live) {
        prepared.stream.getTracks().forEach(t => t.stop());
        prepared.close();
        return false;
      }
      noisePipeline = prepared;
      const s = prepared.stream;
      stream = s;
      if (s.getAudioTracks().length) {
        try { await setAudioProfile(prefs.audioProfile || 'clean'); }
        catch(error) { if ($('audioProfileStatus')) $('audioProfileStatus').textContent=error.message; }
      }
      lastCameraError = ""; cameraFault = ""; $("retryCameraBtn").hidden = true;
      video.srcObject = s; video.muted = true;
      await video.play();
      // Na komputerze z kamerą odsłuch startuje wyciszony, aby nie powstało
      // sprzężenie. Przycisk działa wyłącznie, gdy mikrofon naprawdę przekazał
      // ścieżkę audio.
      setListeningAvailable(s.getAudioTracks().some(track => track.readyState === "live"));
      zoomer?.stop();
      zoomer = createZoomer(s, w => { cropWidth = w; peers.forEach(p => tuneVideoSender(p.pc, w)); });
      showPlaceholder("");
      renderViewers();
      s.getVideoTracks()[0]?.addEventListener("ended", () => { if (live && stream === s) cameraLost(); });
      camAttempt = 0;
      applyMedia();
      if (prefs.mode !== "preview" && recordingScheduledNow()) {
        // A recorder failure is not a capture failure. Preserve the active preview.
        try { await archive.start(s); }
        catch {
          if (live && stream === s && RECORDING_MODES.has(prefs.mode)) {
            setStatus("Nie potwierdzono rozpoczęcia nagrywania. Szczegóły są w Diagnostyce.");
          }
        }
      } else archive.stop();
      // An explicit stop/off or switch may have changed the stream while awaiting the recorder.
      if (!live || stream !== s || prefs.mode === "off") return false;
      if (prefs.detect) detector.start(s, video);
      return true;
    } catch (e) {
      camWaitSince = 0;
      if (stream) stopCapture();
      else captured?.getTracks().forEach(track => track.stop());
      cameraFault = publicCaptureFault(e, !captured);
      lastCameraError = `${cameraErrorMessage(e)} [${e?.name || "błąd"}]`;
      showPlaceholder(lastCameraError);
      $("retryCameraBtn").hidden = false;
      setStatus(`${lastCameraError} Automatyczna próba zostanie ponowiona.`);
      return false;
    }
  }

  function cameraLost() {
    cameraFault = "Utracono obraz z kamery po jej uruchomieniu.";
    archive.stop(); detector.stop(); closeAll();
    zoomer?.stop(); zoomer = null;
    stopCapture();
    video.srcObject = null; showPlaceholder("Utracono obraz z kamery…");
    setStatus("Utracono obraz z kamery — próbuję ją ponownie uruchomić…");
    scheduleCameraRetry();
  }

  function scheduleCameraRetry() {
    clearTimeout(camTimer);
    camTimer = setTimeout(async () => {
      if (!live || prefs.mode === "off") return;
      if (await acquireCamera()) { setStatus(""); send(chan.channel, { type: "broadcaster-ready" }); }
      else if (live) scheduleCameraRetry();
    }, retryDelay(camAttempt++));
  }

  // Tryb ustawiany z telefonu: „record” = podgląd + nagrywanie, „preview” = tylko podgląd, „off” = kamera wyłączona.
  // Przy „off” strona dalej słucha poleceń, więc telefon może ją w każdej chwili włączyć z powrotem.
  // „once” = nagranie jednorazowe na `minutes` minut, potem kamera sama wraca do samego podglądu.
  // Źródło (obraz/dźwięk) dla transmisji i zapisu: wyłączona ścieżka daje czarny obraz albo ciszę.
  function applyMedia() {
    stream?.getVideoTracks().forEach(t => { t.enabled = prefs.media !== "a"; });
    stream?.getAudioTracks().forEach(t => { t.enabled = prefs.media !== "v"; });
  }
  function setMedia(m) {
    if (!MEDIA_LABEL[m]) return;
    prefs.media = m; savePrefs(); applyMedia();
    if ($("mediaPick")) $("mediaPick").value = m;
    beat(); report();
  }
  async function setAudioProfile(profile) {
    audioConstraints(profile);
    const result=await applyAudioProfile(noisePipeline?.sourceTrack || stream?.getAudioTracks()[0],profile,navigator.mediaDevices.getSupportedConstraints());
    noisePipeline?.setProfile(profile);
    const configured={...result,software:!!noisePipeline?.filtered};
    prefs.audioProfile=profile;savePrefs();
    if($('audioProfilePick'))$('audioProfilePick').value=profile;
    if($('audioProfileStatus'))$('audioProfileStatus').textContent=audioStatus(configured);
    systemStore.component('audioProcessing',{status:'configured',...configured});
    return configured;
  }

  async function setMode(m, minutes) {
    if (!live || !["record", "rec-only", "once", "preview", "off"].includes(m)) return;
    prefs.recordUntil = m === "once" ? Date.now() + Math.min(240, Math.max(1, Number(minutes) || 15)) * 60000 : 0;
    if (m === "once") m = "record";
    const liveChanged = (prefs.mode === "rec-only") !== (m === "rec-only");
    prefs.mode = m; savePrefs();
    // Włączenie/wyłączenie transmisji: oglądający łączą się ponownie (z obrazem albo tylko z nagraniami).
    if (liveChanged && stream && m !== "off") { closeAll(); send(chan.channel, { type: "broadcaster-ready" }); }
    if (m === "off") {
      clearTimeout(camTimer);
      await archive.flush(archive.stop()); detector.stop(); closeAll();
      zoomer?.stop(); zoomer = null;
      stopCapture();
      video.srcObject = null; showLive(""); setStatus(""); showPlaceholder("Kamera wyłączona. Otwórz Sterowanie i wybierz Start lub Sam podgląd.");
    } else if (!stream) {
      camAttempt = 0; setStatus("Uruchamiam kamerę i mikrofon…");
      if (await acquireCamera()) { setStatus(""); send(chan.channel, { type: "broadcaster-ready" }); }
      else if (live) scheduleCameraRetry();
    } else if (RECORDING_MODES.has(m) && recordingScheduledNow()) await archive.start(stream);
    else await archive.flush(archive.stop());
    beat();
    report();
  }

  async function retryCamera() {
    if (!live) return start();
    clearTimeout(camTimer); camAttempt = 0;
    setStatus("Ponawiam uruchamianie kamery…");
    if (await acquireCamera()) { setStatus(""); send(chan.channel, { type: "broadcaster-ready" }); }
    else if (live) scheduleCameraRetry();
  }

  async function applyRecordingPlan() {
    // Koniec nagrania jednorazowego → sam podgląd.
    if (prefs.recordUntil && prefs.recordUntil <= Date.now()) { prefs.recordUntil = 0; savePrefs(); if (prefs.mode === "record") return setMode("preview"); }
    if (!live || !stream) return;
    if (RECORDING_MODES.has(prefs.mode) && recordingScheduledNow()) await archive.start(stream);
    else archive.stop();
    report();
  }

  // Zmiana kamery z listy: przełącz obraz i daj znać oglądającym, żeby połączyli się ponownie.
  // Restart: kamera i nagrywanie od nowa (bieżący plik zostaje zapisany), oglądający łączą się ponownie.
  async function restart() {
    if (!live) return start();
    if (prefs.mode === "off") return setMode("record");
    setStatus("Restartuję kamerę…");
    await switchCamera();
    beat(); report();
  }

  async function switchCamera() {
    if (!live) return;
    archive.stop(); detector.stop(); closeAll();
    zoomer?.stop(); zoomer = null;
    stopCapture();
    lastCameraError = ""; $("retryCameraBtn").hidden = true;
    if (await acquireCamera()) {
      setStatus("");
      send(chan.channel, { type: "broadcaster-ready" });
    } else scheduleCameraRetry();
  }

  let rewindCaptureTimer=0, rewindMediaTime=-1;
  const rewindCanvas=document.createElement("canvas");
  function collectRewindFrame(){
    const vt=stream?.getVideoTracks()[0];
    const since=live?archive.rewindSince():0;
    rewindRing.begin(since);
    if(!since){rewindMediaTime=-1;return;}
    // An automatic file rotation can briefly have no fresh frame. Keep the
    // recording session alive; the archive's recording clock does not reset.
    if(!archive.status().recording||!vt?.enabled||vt.readyState!=="live")return;
    if(video.currentTime===rewindMediaTime)return;
    rewindMediaTime=video.currentTime;
    const frame=captureRewindFrame(video,rewindCanvas);
    if(frame)rewindRing.capture(Date.now(),frame);
  }

  async function start() {
    if (live) return;
    if (!claimSenderLock()) {
      cameraFault = "Kamera działa już w innym oknie na tym komputerze.";
      $("startBtn").hidden = false; $("stopBtn").hidden = true;
      showLive(""); showPlaceholder("Kamera działa już w innym oknie na tym komputerze.");
      setStatus("Nie uruchomiono drugiej kamery, aby nie powstały podwójne nagrania.");
      return false;
    }
    live = true;
    if(CAN_MANAGE_CAMERA){void rewindRing.clearAbandoned();clearInterval(rewindCaptureTimer);rewindCaptureTimer=setInterval(collectRewindFrame,1000);}
    clearInterval(senderLockTimer); senderLockTimer = setInterval(renewSenderLock, 10000);
    $("startBtn").hidden = true; $("stopBtn").hidden = false;
    showLive("");
    if (prefs.mode === "off") { setStatus(""); showPlaceholder("Kamera wyłączona. Otwórz Sterowanie i wybierz Start lub Sam podgląd."); }
    else {
      setStatus("Uruchamiam kamerę i mikrofon…");
      if (!(await acquireCamera()) && live) scheduleCameraRetry();
    }
    chan.start();
    clearInterval(heartbeat);
    heartbeat = setInterval(beat, HEARTBEAT_MS);
    clearInterval(scheduleTimer);
    scheduleTimer = setInterval(()=>{void applyRecordingPlan().catch(error=>setStatus(`Nie uruchomiono nagrywania: ${errText(error)}`));}, 30000);
    clearInterval(reportTimer);
    reportTimer = setInterval(report, 60000);
    setTimeout(report, 5000);
    // Lekki sygnał do Supabase co 6 h, żeby darmowy projekt nie był uznany za nieużywany.
    clearInterval(keepAlive);
    keepAlive = setInterval(() => { fetch(`${SUPABASE_URL}/auth/v1/health`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } }).catch(() => {}); }, 6 * 3600000);
    clearInterval(updateTimer);
    // Aktualizacja jest kontrolowana: najwyżej raz na 4 godziny i tylko po
    // wydaniu nowej wersji. Nie uruchamia drugiego programu ani nie odświeża
    // kamery bez zmiany wersji.
    updateTimer = setInterval(checkUpdate, 4 * 60 * 60000);
    requestWakeLock();
  }

  function stop() {
    if (!live) return;
    live = false;
    clearInterval(rewindCaptureTimer);rewindRing.clear();rewindMediaTime=-1;
    releaseSenderLock();
    archive.stop(); detector.stop();
    clearInterval(heartbeat); clearInterval(reportTimer); clearInterval(keepAlive); clearInterval(updateTimer); clearInterval(scheduleTimer); clearTimeout(camTimer);
    if (!yielded) send(chan.channel, { type: "broadcaster-stop" }); // drugie okno nie wyłącza obrazu u oglądających
    report();
    chan.stop();
    closeAll();
    zoomer?.stop(); zoomer = null;
    stopCapture();
    video.srcObject = null;
    wakeLock?.release().catch(() => {}); wakeLock = null;
    $("startBtn").hidden = false; $("stopBtn").hidden = true;
    showLive(""); showPlaceholder("Kamera wyłączona"); setStatus("");
  }

  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && live) requestWakeLock(); });
  window.addEventListener("online", () => { if (live) chan.reconnect(); });
  window.addEventListener("beforeunload", () => { if (live) send(chan.channel, { type: "broadcaster-stop" }); releaseSenderLock(); });

  // Samoaktualizacja komputera-kamery: nowa wersja strony (version.json) = domknięcie bieżącego pliku
  // nagrania i przeładowanie — bez klikania przy komputerze. Najwyżej raz na 30 min (pamięć podręczna Pages).
  let updateTimer = null;
  // Zdalne odświeżenie z telefonu: domknięcie nagrania i wczytanie najnowszej wersji strony (z pominięciem pamięci podręcznej).
  async function forceReload() {
    setStatus("Domykam bieżące nagranie przed odświeżeniem — nie wyłączaj komputera…");
    const saved = archive.stop();
    releaseSenderLock();
    const u = new URL(location.href); u.searchParams.set("v", String(Date.now()));
    await archive.flush(saved);
    location.replace(u.href);
  }

  async function checkUpdate() {
    try {
      const v = (await (await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" })).json()).version;
      if (!v || String(v) === VERSION) return;
      const last = Number(sessionStorage.getItem("kamera-update") || 0);
      if (Date.now() - last < 30 * 60000) return;
      sessionStorage.setItem("kamera-update", String(Date.now()));
      // Native UI is bundled with its installed release. A web version change
      // must never stop recording or reload that older, coherent bundle.
      setStatus("Dostępna nowa wersja panelu. Kamera i nagrywanie pracują dalej; aktualizacja zostanie wczytana przy następnym uruchomieniu.");
    } catch { /* brak internetu — sprawdzimy później */ }
  }

  // Powiadomienie oglądających o wykrytym ruchu / dźwięku.
  function sendZoomState() {
    if (!live || !zoomer) return;
    send(chan.channel, { type: "zoom-state", ...zoomer.state, lossless: zoomer.lossless, supported: zoomer.supported, max: MAX_ZOOM });
  }

  function notifyViewers(ev) { if (live) send(chan.channel, { type: "alert", ...ev }); }

  // Co minutę zapis stanu nagrywania na serwerze — da się sprawdzić zdalnie, czy i dlaczego nie nagrywa.
  const INSTANCE = crypto.randomUUID().slice(0, 8);
  // Dlaczego nie ma obrazu — widać zdalnie (raport i telefon): błąd kamery albo czekanie na zgodę przeglądarki.
  function camProblem() {
    if (!live || stream || prefs.mode === "off") return "";
    if (lastCameraError) return lastCameraError;
    return camWaitSince ? `Czekam na kamerę od ${Math.round((Date.now() - camWaitSince) / 1000)} s (okno zgody przeglądarki?).` : "";
  }
  function diag() {
    const v = stream?.getVideoTracks()[0], a = stream?.getAudioTracks()[0], st = v?.getSettings?.() || {}, r = archive.status();
    return { cam: v ? (v.label || "kamera") : "", camLive: v?.readyState === "live", w: st.width, h: st.height, fps: Math.round(st.frameRate || 0),
      mic: a ? (a.label || "mikrofon") : "", micOn: !!a && a.enabled && a.readyState === "live", recording: r.recording, lastFile: r.lastFile,
      quality: recQuality().short, recordingError:r.recordingError, mode: prefs.mode, viewers: peers.size, version: VERSION, camError: camProblem(), light: cameraLight, webrtc: webRtcDiagnostics.snapshot(),
      audioLevels: a?.enabled && a.readyState === "live" ? (noisePipeline?.getLevels?.() || null) : null };
  }
  const beat = () => (renderDiag(diag(), [diagRow(true, `Strona nadaje obraz · oglądających teraz: ${peers.size}`)]), paintMode(prefs.mode, prefs.recordUntil), $("viewQuality").value = REC_QUALITY[prefs.recQuality] ? prefs.recQuality : "high", send(chan.channel, { type: "heartbeat", nativeDrive: nativeDriveSummary(systemStore.snapshot().components.nativeDrive), rec: archive.status(), mode: prefs.mode, until: prefs.recordUntil > Date.now() ? prefs.recordUntil : 0, quality: prefs.recQuality, media: prefs.media, light: clampLight(prefs.light), lightSw, now: Date.now(), camError: camProblem(), from: INSTANCE, hasCam: !!stream, visible: document.visibilityState === "visible", diag: diag() }), reportNativePanelState({ role: "transmitter", live: !!stream, cameraError: camProblem(), recording: archive.status().recording, camera: diag().cam, resolution: `${diag().w || 0}x${diag().h || 0}`, fps: diag().fps || 0 }), setCtrlState({ ...archive.status(), mode: prefs.mode, until: prefs.recordUntil, skew: 0, hasCam: !!stream, quality: prefs.recQuality }));
  // Zmiana jakości nagrań: bieżący plik zostaje domknięty, następny nagrywa się już w nowej jakości.
  function setQuality(q) {
    if (!REC_QUALITY[q]) return;
    prefs.recQuality = q; savePrefs();
    $("quality").value = q;
    archive.restart();
    beat(); report();
  }

  let yielded = false, lastAutoTakeover = 0, autoTries = 0;
  // Ustąpione okno, które ktoś otworzy/przywróci na ekran, samo przejmuje kamerę od ukrytego.
  function yieldToOther() {
    yielded = true;
    stop();
    showPlaceholder("Kamera działa i nagrywa w innym oknie na tym komputerze\n(często zminimalizowane okno „Kamera na żywo” z autostartu — sprawdź pasek zadań).\nTo okno niczego nie nagrywa. Możesz je zamknąć albo przejąć kamerę tutaj.");
    $("takeoverBtn").hidden = false;
    setStatus("");
  }
  // „Przejmij kamerę w tym oknie”: tamto okno oddaje kamerę (zapisuje bieżący plik), to ją przejmuje.
  function takeover(reloadOld = false) {
    $("takeoverBtn").hidden = true;
    showPlaceholder("Przejmuję kamerę od drugiego okna…");
    chan.start();
    setTimeout(async () => {
      send(chan.channel, { type: "takeover", from: INSTANCE });
      // Stare okno nie zna „takeover” — odświeżamy je (podpisane PIN-em), po odświeżeniu już ustąpi.
      if (reloadOld) { const cmd = await signedOwnerControl({ type: "reload" }); if (cmd) send(chan.channel, cmd); }
    }, 3000);
    setTimeout(() => { yielded = false; start(); }, 7000);
  }

  async function report() {
    if (yielded) return; // stan raportuje okno, które ma kamerę
    if (usesNeonAccounts) return;
    const { data: { session } } = await accountClient.auth.getSession();
    if (!session) return;
    const r = archive.status();
    const cam = camProblem() ? `KAMERA: ${camProblem()} ` : "";
    const s = { id: CHANNEL, instance: INSTANCE, live: live && !!stream, recording: r.recording, reason: cam + r.reason, folder: r.folder,
      last_file: r.lastFile, saved: r.saved, viewers: peers.size, version: VERSION, user_agent: navigator.userAgent };
    fetch(`${SUPABASE_URL}/rest/v1/rpc/report_camera_status`, {
      method: "POST", keepalive: true,
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ s }),
    }).catch(() => {});
  }

return { setAudioProfile, start, stop, restart, forceReload, takeover, setMedia, setLight, applyMedia, retryCamera, switchCamera, listCameras, applyRecordingPlan, notifyViewers, setQuality, setMode, missingVideoTrackMessage, beat: () => beat(), get live() { return live; }, get hasCamera() { return !!stream?.getVideoTracks().some(track => track.readyState === "live"); } };
})();

// ---------- PODGLĄD (telefon) ----------
const viewer = (() => {
  const viewerId = crypto.randomUUID();
  const commandClient = new CommandClient({
    send: async command => {
      if (!chan.channel) throw new Error("Brak połączenia z nadajnikiem.");
      const args = (command.name.startsWith("folder-") || command.name.startsWith("storage-") || command.name === "recording-delete") ? {folderEnvelope:await sealFolder(command.args,ACCESS_KEY,viewerId,command.id)} : command.args;
      const payload = await signedOwnerControl({ type: command.name, ...args,
        commandId: command.id, clientId: viewerId, expiresAt: command.expiresAt });
      if (!payload) throw new Error("Panel jest zablokowany.");
      const status = await send(chan.channel, payload);
      if (status !== "ok") throw new Error("Nie potwierdzono wysłania.");
    },
    onResult: result => systemStore.component("command", { status: result.status, id: result.id, code: result.code })
  });
  async function requestControl(name, args = {}) {
    const result = await commandClient.execute(name, args);
    return requireCommandSuccess(result);
  }
  let pc = null, pending = [], lastSeen = 0, lastJoin = 0, brokenSince = 0, watchdog = null, active = false, archiveOnly = false;
  let talkStream = null, talkEnabled = false, talkConfirmTimer = 0, talkSender = null;
  // Odpowiedź komputera na rozmowę: czy głos z telefonu naprawdę gra na głośniku.
  function showTalkStatus(status) {
    const state = $("talkbackState");
    if (!talkEnabled || !state) return;
    clearTimeout(talkConfirmTimer);
    if (status === "waiting") return;
    state.textContent = status === "playing"
      ? "✅ Komputer odtwarza Twój głos — mów"
      : "🔇 Komputer wyciszył rozmowę. Kliknij okno HOME SECURITY na komputerze albo zaktualizuj program.";
  }
  let camOff = false, liveNote = false, transportProblem = "", hostMicOn;
  const syncListeningTrack = () => {
    const hasTrack = !!video.srcObject?.getAudioTracks?.().some(track => track.readyState === "live");
    const available = hasTrack && hostMicOn !== false;
    if (available !== listeningAvailable) setListeningAvailable(available);
  };
  const chan = reconnectingChannel({
    label: "Podgląd",
    onSignal,
    onChannelRetry: (_status, error) => {
      if (!usesNeonAccounts || RECEIVER_ONLY) return;
      const code = error?.code;
      // Display only recognized service codes, not request data or auth details.
      const suffix = typeof code === "string" && /^(?:PGRST[0-9]{3}|[0-9A-Z]{5})$/.test(code) ? ` (${code})` : "";
      transportProblem = `Nie udało się połączyć z usługą kamery Neon${suffix}. Ponawiam połączenie…`;
      if (pc?.connectionState !== "connected") showPlaceholder(transportProblem);
    },
    onSubscribed: () => {
      transportProblem = "";
      if (pc?.connectionState !== "connected") { setStatus(""); showPlaceholder("Czekam na obraz z kamery…"); join(); }
    },
  });

  function join() { lastJoin = Date.now(); send(chan.channel, { type: "viewer-join", viewerId }); }

  function reset() {
    pc?.close(); pc = null; pending = [];
    video.srcObject = null;
    const homePlayer = $("hsHomeLiveVideo");
    if (homePlayer) { homePlayer.muted = true; homePlayer.srcObject = null; }
    showLive(""); showPlaceholder("Łączenie…"); $("startHere").hidden = true;
    setListeningAvailable(false);
  }

  // iPhone/iPad (WebKit): włączenie mikrofonu przełącza sesję audio i potrafi
  // zatrzymać lub wyciszyć odtwarzany obraz z dźwiękiem. Utrzymujemy odsłuch.
  function setPhoneAudioSession(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* brak wsparcia */ } }
  // Panel < 283 na komputerze zrywa połączenie na sygnał rozmowy, ale sam gra
  // dźwięk z telefonu. Wtedy tylko podmieniamy ścieżkę — bez sygnału.
  const legacyTalkHost = () => { const build = Number(ctrlState.hostVersion) || 0; return build > 0 && build < 283; };
  function resumeListening(wasMuted) {
    const player = listeningPlayer();
    player.muted = !listeningAvailable || (wasMuted && !listeningWanted);
    if (player.srcObject) player.play().catch(() => {});
    paintListeningControls();
  }
  function stopTalkback() {
    const wasMuted = listeningPlayer().muted;
    talkStream?.getTracks().forEach(track => track.stop());
    talkStream = null;
    setPhoneAudioSession("auto");
    resumeListening(wasMuted);
  }

  let talkAttempt = 0;
  async function toggleTalkback() {
    const button = $("talkbackBtn"), state = $("talkbackState");
    if (!active || archiveOnly || !button || !TALKBACK_AVAILABLE) return;
    if (talkEnabled) {
      talkEnabled = false;
      clearTimeout(talkConfirmTimer);
      talkSender?.replaceTrack(null).catch(() => {});
      stopTalkback();
      button.textContent = "🎙 Rozmawiaj z komputerem";
      button.setAttribute("aria-pressed", "false");
      if (state) state.textContent = "Mikrofon telefonu wyłączony";
      if (chan.channel && !(legacyTalkHost() && talkSender)) send(chan.channel, { type: "viewer-talkback", viewerId, enabled: false, live: true });
      return;
    }
    button.disabled = true;
    const attempt = ++talkAttempt;
    try {
      const wasMuted = listeningPlayer().muted;
      setPhoneAudioSession("play-and-record");
      const requested = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      if (!active || attempt !== talkAttempt) { requested.getTracks().forEach(track => track.stop()); return; }
      talkStream = requested;
      talkEnabled = true;
      resumeListening(wasMuted);
      button.textContent = "🔴 Zakończ rozmowę";
      button.setAttribute("aria-pressed", "true");
      const linked = pc?.connectionState === "connected";
      const hostBuild = Number(ctrlState.hostVersion) || 0;
      if (state) state.textContent = linked && hostBuild && hostBuild < 283
        ? `Mikrofon działa. Komputer ma starszy program (panel ${hostBuild}): głos powinien być słychać, ale komputer nie potwierdzi odtwarzania. Zaktualizuj program HOME SECURITY na komputerze (↻ Zaktualizuj).`
        : linked
        ? "Mikrofon telefonu działa · łączę z głośnikiem komputera…"
        : "Mikrofon gotowy, ale telefon nie jest połączony z komputerem z kamerą. Rozmowa zacznie się sama po połączeniu — sprawdź, czy program HOME SECURITY na komputerze jest włączony.";
      // Bez zrywania połączenia: mikrofon wchodzi w istniejącą ścieżkę głosu,
      // obraz i odsłuch z komputera grają dalej.
      if (talkSender && pc?.connectionState === "connected") await talkSender.replaceTrack(talkStream.getAudioTracks()[0] || null);
      if (!active || attempt !== talkAttempt) return;
      if (chan.channel && !(legacyTalkHost() && talkSender)) send(chan.channel, { type: "viewer-talkback", viewerId, enabled: true, live: true });
      clearTimeout(talkConfirmTimer);
      talkConfirmTimer = setTimeout(() => {
        if (talkEnabled && state && !legacyTalkHost()) state.textContent = pc?.connectionState === "connected"
          ? "Komputer nie potwierdził rozmowy. Zaktualizuj program HOME SECURITY na komputerze (↻ Zaktualizuj)."
          : "Brak połączenia z komputerem z kamerą — rozmowa czeka. Włącz program HOME SECURITY na komputerze i sprawdź internet.";
      }, 15000);
    } catch (error) {
      if (attempt !== talkAttempt) return;
      talkEnabled = false;
      stopTalkback();
      if (state) state.textContent = error?.name === "NotAllowedError" ? "Zezwól Chrome na mikrofon, aby rozmawiać" : "Nie udało się uruchomić mikrofonu telefonu";
    } finally {
      if (attempt === talkAttempt) button.disabled = false;
    }
  }

  async function onSignal(sig) {
    if (!active) return;
    if (sig.type === "folder-result") {
      if (sig.clientId !== viewerId || !ACCESS_KEY) return;
      try { commandClient.receive(await openFolder(sig.envelope,ACCESS_KEY,viewerId,sig.envelope?.id)); } catch { /* not an authenticated owner response */ }
      return;
    }
    if (sig.type === "command-result") {
      if (sig.clientId !== viewerId || !ACCESS_KEY || typeof sig.mac !== "string") return;
      if (sig.mac !== await sign(ACCESS_KEY, JSON.stringify([sig.clientId, sig.result]))) return;
      commandClient.receive(sig.result);
      return;
    }
    if (!["viewer-join", "viewer-leave"].includes(sig.type) && !(sig.type === "ice" && sig.from === "viewer")) lastSeen = Date.now();
    if (sig.type === "heartbeat") {
      hostMicOn = sig.media === "v" ? false : sig.diag?.micOn;
      syncListeningTrack();
      if (sig.rec) showRecStatus(sig.rec);
      if(sig.rec)systemStore.component("storage",{status:/InvalidBlob|Nie udało się zapisać/i.test(sig.rec.reason||"")?"error":sig.rec.folder&&sig.rec.folder!=="nieustawiony"?"ready":"unselected",name:sig.rec.folder||"",message:sig.rec.lastFile?`Ostatni plik: ${sig.rec.lastFile}`:""});
      if (sig.mode) applyMode(sig.mode, sig.until);
      if (sig.diag) renderDiag(sig.diag, [
        diagRow(pc?.connectionState === "connected", pc?.connectionState === "connected" ? "Telefon połączony z kamerą" : "Telefon nie jest jeszcze połączony z kamerą"),
        diagRow(video.videoWidth > 0, video.videoWidth > 0 ? `Obraz dociera na ten ekran (${video.videoWidth}×${video.videoHeight})` : "Obraz jeszcze nie dotarł na ten ekran"),
      ]);
      if(sig.nativeDrive)systemStore.component("nativeDrive",nativeDriveSummary(sig.nativeDrive));
      setCtrlState({ hostVersion: sig.diag?.version || "", archive: sig.rec || null, recording: !!sig.rec?.recording, since: sig.rec?.since || 0, mode: sig.mode || "", until: sig.until || 0, skew: sig.now ? sig.now - Date.now() : 0, hasCam: !sig.camError, quality: sig.quality || "" });
      if (REC_QUALITY[sig.quality] && document.activeElement !== $("viewQuality")) $("viewQuality").value = sig.quality;
      if (MEDIA_LABEL[sig.media] && document.activeElement !== $("mediaPick")) $("mediaPick").value = sig.media;
      if (sig.light !== undefined && document.activeElement !== $("lightPick")) { $("lightPick").value = clampLight(sig.light); $("lightVal").textContent = LIGHT_LABEL[clampLight(sig.light)]; }
      video.style.filter = sig.lightSw ? swFilter(clampLight(sig.lightSw)) : "";
      // Bez obrazu na żywo — powiedz dlaczego (tryb „Tylko zapis” albo transmisja samego dźwięku).
      const note = sig.mode === "rec-only" ? "Kamera tylko nagrywa — transmisja na żywo jest wyłączona.\nNagrania są dostępne na osi czasu." : sig.media === "a" ? "🎙 Transmisja tylko dźwięku (obraz wyłączony)" : "";
      if (note) { showPlaceholder(note); liveNote = true; } else if (liveNote) { liveNote = false; if (pc?.connectionState === "connected") showPlaceholder(""); }
      if (camOff) return;
      // Komputer działa, ale nie ma obrazu z kamery — pokaż przyczynę zamiast „Łączenie…”.
      if (sig.camError && pc?.connectionState !== "connected") { showPlaceholder(`Komputer działa, ale nie ma obrazu z kamery:\n${sig.camError}`); return; }
      const st = pc?.connectionState;
      if ((!st || st === "failed" || st === "closed") && Date.now() - lastJoin > 10000) join();
      return;
    }
    if (sig.type === "broadcaster-ready") { if (camOff) return; reset(); return join(); }
    if (sig.type === "broadcaster-stop") { reset(); lastSeen = 0; showPlaceholder("Kamera jest wyłączona."); return; }
    if (sig.type === "alert") return showAlert(sig);
    if (sig.type === "zoom-state") return zoomUi.apply(sig);
    if (sig.viewerId !== viewerId) return;
    if (sig.type === "talkback-status") return showTalkStatus(sig.status);
    if (sig.type === "busy") { showPlaceholder(`Ogląda już ${MAX_VIEWERS} osób — spróbuję ponownie za chwilę…`); return; }
    if (sig.type === "offer") {
      reset();
      const conn = new RTCPeerConnection({ iceServers: iceServers() });
      pc = conn;
      const filesOnly = archiveOnly;
      webRtcDiagnostics.attach(conn, "odbiornik");
      conn.ontrack = e => {
        // Minimalne opóźnienie odtwarzania (obraz „na żywo”, bez zbędnego buforowania).
        try { e.receiver.jitterBufferTarget = 0; } catch { /* brak wsparcia */ }
        try { e.receiver.playoutDelayHint = 0; } catch { /* brak wsparcia */ }
        if (pc !== conn || filesOnly) return;
        const s = e.streams[0];
        if (!s) return;
        if (video.srcObject !== s) { video.srcObject = s; video.play().catch(() => {}); }
        if (e.track.kind === "audio") e.track.addEventListener("ended", () => { if (pc === conn) syncListeningTrack(); });
        syncListeningTrack();
      };
      conn.ondatachannel = e => { if (pc === conn && e.channel.label === "nagrania") recClient.attach(e.channel); };
      conn.onicecandidate = e => { if (e.candidate) send(chan.channel, { type: "ice", viewerId, from: "viewer", candidate: e.candidate.toJSON() }); };
      conn.onconnectionstatechange = () => {
        if (pc !== conn) return;
        const st = conn.connectionState;
        if (st === "connected") {
          brokenSince = 0;
          if (filesOnly) return;
          showPlaceholder(""); showLive("NA ŻYWO"); setStatus("");
          send(chan.channel, { type: "zoom-get" });
          $("fullBtn").disabled = false;
          // Po odnowieniu połączenia komputer ma od razu znów grać rozmowę.
          if (talkEnabled && !legacyTalkHost()) send(chan.channel, { type: "viewer-talkback", viewerId, enabled: true, live: true });
        } else if (st === "failed") { showLive(""); setStatus(TURN_SERVER ? "Nie udało się zestawić połączenia WebRTC. Sprawdź diagnostykę ICE." : "Nie udało się zestawić połączenia WebRTC. Brak serwera TURN — przez LTE/5G lub restrykcyjny NAT obraz może nie przejść."); }
        else if (st === "disconnected") { showLive(""); setStatus("Połączenie przerwane — wznawiam…"); }
      };
      await conn.setRemoteDescription(sig.sdp);
      if (!active || pc !== conn) return;
      // Zawsze odpowiadamy z dwukierunkową ścieżką głosu (bez mikrofonu = cisza).
      // Włączenie rozmowy podmienia tylko ścieżkę — bez ponownego łączenia.
      const talkTransceiver = conn.getTransceivers().find(t => t.receiver?.track?.kind === "audio");
      talkSender = null;
      if (filesOnly) {
        // Archiwum negocjuje tylko kanał danych. Nie odbiera obrazu ani dźwięku na żywo.
        for (const transceiver of conn.getTransceivers()) transceiver.direction = "inactive";
      } else if (talkTransceiver) {
        talkTransceiver.direction = "sendrecv";
        talkSender = talkTransceiver.sender;
        if (talkEnabled && talkStream) await talkSender.replaceTrack(talkStream.getAudioTracks()[0] || null);
      }
      for (const c of pending.splice(0)) await conn.addIceCandidate(c);
      const answer = await conn.createAnswer();
      await conn.setLocalDescription(answer);
      if (active && pc === conn) send(chan.channel, { type: "answer", viewerId, sdp: answer });
    } else if (sig.type === "ice" && sig.from === "broadcaster") {
      if (pc?.remoteDescription) await pc.addIceCandidate(sig.candidate); else pending.push(sig.candidate);
    }
  }

  $("talkbackBtn")?.addEventListener("click", toggleTalkback);
  if (TALKBACK_AVAILABLE && $("talkbackBtn")) $("talkbackBtn").hidden = false;

  // Przyciski trybu kamery na telefonie: podświetlony = bieżący tryb komputera.
  function applyMode(m, until = 0) {
    if (RECEIVER_ONLY) return;
    paintMode(m, until);
    const off = m === "off";
    if (off && !camOff) { reset(); showPlaceholder("Kamera wstrzymana.\nNaciśnij „Nagrywaj” albo „Tylko podgląd”, aby ją włączyć."); }
    if (!off && camOff) { reset(); join(); }
    camOff = off;
  }
  async function setMode(m) {
    if (m === "off" && !confirm("Wyłączyć kamerę i zapis?")) return;
    return requestControl("mode-set", { mode: m, minutes: Number($("onceMin").value) });
  }


  function start(filesOnly = false) {
    if (active && archiveOnly === filesOnly) return;
    if (active) stop();
    archiveOnly = filesOnly;
    active = true;
    reset();
    chan.start();
    // Strażnik 24/7: wznawia zerwane połączenie, wykrywa brak nadajnika.
    watchdog = setInterval(() => {
      const now = Date.now();
      if (pc?.connectionState === "connected" || (camOff && now - lastSeen < OFFLINE_AFTER_MS)) { brokenSince = 0; return; }
      if (!brokenSince) brokenSince = now;
      const offline = !lastSeen || now - lastSeen > OFFLINE_AFTER_MS;
      if (transportProblem && pc?.connectionState !== "connected") {
        showPlaceholder(transportProblem);
      } else if (offline && chan.channel) {
        showPlaceholder(IS_DESKTOP ? "Kamera nie nadaje.\nJeśli to komputer z kamerą, kliknij przycisk poniżej." : "Kamera nie nadaje (komputer offline).\nPołączę się sam, gdy wróci.");
        $("startHere").hidden = !IS_DESKTOP;
      }
      else if (now - brokenSince > 10000 && now - lastJoin > 10000) { reset(); join(); }
    }, 5000);
  }

  function stop() {
    if (!active) return;
    active = false;
    talkAttempt++;
    talkEnabled = false;
    clearTimeout(talkConfirmTimer);
    talkSender?.replaceTrack(null).catch(() => {});
    stopTalkback();
    const talkButton = $("talkbackBtn");
    if (talkButton) {
      talkButton.disabled = false;
      talkButton.textContent = "🎙 Rozmawiaj z komputerem";
      talkButton.setAttribute("aria-pressed", "false");
    }
    if ($("talkbackState")) $("talkbackState").textContent = "";
    if (MOBILE_OWNER_APP) listeningWanted = false;
    hostMicOn = undefined;
    commandClient.disconnect();
    clearInterval(watchdog);
    send(chan.channel, { type: "viewer-leave", viewerId });
    chan.stop(); reset();
  }

  window.addEventListener("online", () => { if (active) chan.reconnect(); });
  window.addEventListener("pagehide", stop);
  window.addEventListener("beforeunload", () => { stopTalkback(); if (active) send(chan.channel, { type: "viewer-leave", viewerId }); });

  async function readRewind(at){
    if(RECEIVER_ONLY||!ACCESS_KEY||!active||!recClient.connected)throw Error("Czekam na połączenie z komputerem nagrywającym.");
    const ts=Math.round(Date.now()+(Number.isFinite(ctrlState.skew)?ctrlState.skew:0));
    const mac=await sign(ACCESS_KEY,rewindProof(viewerId,at,ts));
    try{return await recClient.rewind(at,ts,mac);}
    catch(error){
      if(String(error?.message).includes("nieznane polecenie"))throw Error("Cofanie trwającego nagrania wymaga nowej wersji na komputerze.");
      throw error;
    }
  }

  function sendZoom(st) { send(chan.channel, { type: "zoom", ...st }); }

  async function setMedia(m) { return requestControl("media-set", { media: m });
  }

  async function setLight(n) { return requestControl("light-set", { light: clampLight(n) });
  }

  async function setQuality(q) { return requestControl("quality-set", { q });
  }

  async function reloadPc() {
    const command = await signedOwnerControl({ type: "reload" });
    if (!command) return;
    send(chan.channel, command);
    setStatus("Komputer-kamera odświeża stronę i pobiera najnowszą wersję — obraz wróci za ok. 15 s…");
    setTimeout(() => setStatus(""), 8000);
  }
  async function restart() { return requestControl("restart");
  }

  return { start, stop, restart, reloadPc, sendZoom, setMode, setQuality, setMedia, setLight, requestControl, readRewind, rejoin() { reset(); setStatus("Łączę ponownie…"); join(); } };
})();

function requireCommandSuccess(result) {
  if (result.status === "succeeded") return result.result;
  const error = new Error(result.status === "unknown" ? "Wynik nieznany — sprawdź aktualny stan przed ponowieniem." : result.message || result.code || "Polecenie odrzucone.");
  error.uncertain = result.status === "unknown";
  throw error;
}
const commandDispatcher = new CommandDispatcher({ handlers: {
  'storage-snapshot': () => recordingStorage.refresh(),
  'storage-set': async ({mode}) => {const result=await recordingStorage.request('set',{mode});recordingStorage.state=result;return result;},
  'storage-connect': async ({folderId}) => {const result=await recordingStorage.request('connect',{folderId});recordingStorage.state=result;return result;},
  'storage-disconnect': async () => {const result=await recordingStorage.request('disconnect');recordingStorage.state=result;return result;},
  'recording-delete': async ({recordingName})=>{
    if(!CAN_MANAGE_CAMERA)throw new Error('Usunięcie wykonuje wyłącznie komputer z archiwum.');
    return archive.local.remove(recordingName);
  },
  "folder-browse": async ({folderPath,folderOffset=0}) => {
    if (!CAN_MANAGE_CAMERA) throw new Error("Wybór folderu wymaga programu Windows na komputerze z kamerą.");
    return diskstore.browseFolders(folderPath,folderOffset);
  },
  "folder-create": async ({folderPath,folderName}) => {
    if (!CAN_MANAGE_CAMERA) throw new Error("Brak dostępu do folderów komputera.");
    return diskstore.createRemoteFolder(folderPath,folderName);
  },
  "folder-select": async ({folderPath}) => {
    if (!CAN_MANAGE_CAMERA) throw new Error("Brak dostępu do folderów komputera.");
    return archive.selectRemoteFolder(folderPath);
  },
  "folder-delete-empty": async ({folderPath}) => {
    if (!CAN_MANAGE_CAMERA) throw new Error("Brak dostępu do folderów komputera.");
    return diskstore.deleteRemoteEmptyFolder(folderPath);
  },
  "mode-set": async ({ mode, minutes }) => {
    if (!["record", "preview", "off", "once", "rec-only"].includes(mode)) throw new Error("Nieprawidłowy tryb.");
    if (mode === "once" && (!Number.isFinite(Number(minutes)) || Number(minutes) < 1 || Number(minutes) > 1440)) throw new Error("Nieprawidłowy czas zapisu.");
    if (!sender.live && mode === "off") { prefs.mode = "off"; savePrefs(); return { mode: "off", recording: false, hasCamera: false }; }
    if (!sender.live && mode !== "off") await sender.start();
    await sender.setMode(mode, minutes);
    if (mode !== "off" && !sender.hasCamera) throw new Error(sender.missingVideoTrackMessage());
    const state=archive.status();
    const constrainedBySchedule = RECORDING_MODES.has(prefs.mode) && !recordingScheduledNow();
    if(RECORDING_MODES.has(prefs.mode)&&!constrainedBySchedule&&!state.recording)throw new Error(state.recordingError||"Rejestrator nie potwierdził startu zapisu.");
    return { mode: prefs.mode, recording: state.recording, hasCamera: sender.hasCamera, reason:state.reason,
      ...(constrainedBySchedule && !state.recording ? { recordingBlock:"outside-schedule" } : {}) };
  },
  restart: async () => {
    await sender.restart();
    if (!sender.hasCamera) throw new Error("Kamera nie uruchomiła się po restarcie.");
    return { hasCamera: true };
  },
  "quality-set": ({ q }) => { if (!REC_QUALITY[q]) throw new Error("Nieprawidłowa jakość."); return sender.setQuality(q); },
  "media-set": ({ media }) => { if (!MEDIA_LABEL[media]) throw new Error("Nieprawidłowe źródło."); return sender.setMedia(media); },
  'audio-profile-set': ({audioProfile}) => sender.setAudioProfile(audioProfile),
  "light-set": ({ light }) => { if (!Number.isFinite(Number(light))) throw new Error("Nieprawidłowa jasność."); return sender.setLight(light); }
} });
const localCommands = new CommandClient({
  send: async command => localCommands.receive(await commandDispatcher.execute(command)),
  onResult: result => systemStore.component("command", { status: result.status, id: result.id, code: result.code })
});
async function executeControl(name, args = {}) {
  if (!canControlCamera()) throw new Error("Brak uprawnień do sterowania.");
  return prefs.role === "send"
    ? requireCommandSuccess(await localCommands.execute(name, args))
    : viewer.requestControl(name, args);
}
const remoteFolderPicker = createRemoteFolderPicker({execute:(name,args)=>{
  if (prefs.role!=="send") requireFolderHost({version:ctrlState.hostVersion,receivedAt:ctrlState.archiveReceivedAt});
  return executeControl(name,args);
},onSelected:result=>toastMsg(`Komputer potwierdził folder zapisu: ${result.name}`)});
document.addEventListener("click", event => {
  if (event.target.closest("#mobileChooseComputerFolder")) {
    if (!canControlCamera()) return toastMsg("Zaloguj się jako właściciel i odblokuj panel PIN-em.");
    remoteFolderPicker.open();
  }
});

// Zdarzenie na telefonie: wyskakujące powiadomienie, wibracja, lista ostatnich zdarzeń.
const viewEvents = [];
let toastTimer = null;
// Linijka pod obrazem na telefonie: czy komputer nagrywa do Google Drive, a jeśli nie — dlaczego.
function showRecStatus(r) {
  const el = $("recStatus");
  el.hidden = false;
  el.className = `recStatus ${r.recording ? "ok" : "bad"}`;
  el.textContent = r.recording
    ? `⏺ Nagrywanie: działa — folder „${r.folder}”${r.saved ? `, zapisano ${r.saved} pl., ostatni ${r.lastFile}` : ", pierwszy plik po ~10 min"}${r.queued ? `, czeka na wysłanie: ${r.queued}` : ""}${r.migrated ? `, dosłano starych: ${r.migrated}` : ""}`
    : `⚠ ${r.reason}`;
}

function showAlert(ev) {
  viewEvents.unshift(ev); viewEvents.length = Math.min(viewEvents.length, 20);
  renderEvents("viewEvents", viewEvents);
  const t = $("toast");
  t.textContent = `${EVENT_LABEL[ev.kind] || ev.kind} — ${fmtClock(ev.at)}`;
  t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 6000);
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* brak wibracji */ }
}

// ---------- Zbliżenie na telefonie: szczypanie, przesuwanie, kółko myszy, przyciski ----------
const zoomUi = (() => {
  let state = { z: 1, cx: 0.5, cy: 0.5 }, lossless = 1, max = MAX_ZOOM, enabled = NATIVE_DESKTOP, hardware = false, timer = null;
  const pointers = new Map();
  let pinch = null;

  function paintDigitalZoom() {
    // Zapas dla zwykłych kamer/Chrome bez MediaStreamTrackProcessor: zbliża
    // tylko obraz oglądającego. Nadajnik, nagranie i pełny kadr pozostają bez zmian.
    if (hardware || !enabled || state.z <= 1.01) {
      video.style.transform = "";
      video.style.transformOrigin = "";
      return;
    }
    const origin = center => NATIVE_DESKTOP ? (state.z * center - 0.5) / (state.z - 1) : center;
    video.style.transformOrigin = `${(origin(state.cx) * 100).toFixed(2)}% ${(origin(state.cy) * 100).toFixed(2)}%`;
    video.style.transform = `scale(${state.z.toFixed(3)})`;
  }

  function label() {
    // Bez przybliżenia palec na obrazie przewija stronę; przy przybliżeniu — przesuwa kadr.
    $("stage").classList.toggle("zoomed", state.z > 1.01);
    $("zoomLabel").textContent = `${state.z.toFixed(1)}×`;
    $("zoomHint").textContent = state.z <= 1.01 ? "" : hardware ? (state.z <= lossless + 0.05 ? "pełna jakość" : `zoom cyfrowy — mniej szczegółów; pełna jakość do ${lossless.toFixed(1)}×`) : "zoom cyfrowy podglądu — mniej szczegółów";
    $("zoomIn").disabled = state.z >= max;
    $("zoomOut").disabled = state.z <= 1;
    $("zoomMax").textContent = `Maks. ${max}×`;
    paintDigitalZoom();
  }
  function push() {
    clearTimeout(timer);
    // Jeżeli kamera nie umie kadrować strumienia sprzętowo, sterowanie jest
    // lokalne — przyciski nadal działają na telefonie i nie obciążają PC.
    if (hardware) timer = setTimeout(() => viewer.sendZoom(state), 60);
    label();
  }
  function set(next) { state = normalize(next); push(); }

  function apply(sig) {
    hardware = !NATIVE_DESKTOP && !!sig.supported;
    // Przycisk zbliżenia jest zawsze dostępny dla osoby oglądającej. Na
    // wspieranej kamerze wycina prawdziwy kadr po stronie nadajnika, a na
    // pozostałych bezpiecznie powiększa tylko lokalny widok.
    enabled = NATIVE_DESKTOP || prefs.role !== "send";
    lossless = sig.lossless || 1;
    max = hardware ? Math.min(MAX_ZOOM, Math.max(1, Number(sig.max) || MAX_ZOOM)) : MAX_ZOOM;
    $("zoomBar").hidden = !enabled; $("stage").classList.toggle("zoomable", enabled);
    if (hardware && !pointers.size) state = normalize(sig);
    label();
  }

  const stage = $("stage");
  const rect = () => stage.getBoundingClientRect();
  if (NATIVE_DESKTOP) stage.querySelector(".zoomWheelHelp").textContent = "Kółko nad kamerą: przybliż / oddal";
  stage.addEventListener("pointerdown", e => { if (!enabled || prefs.role === "send" || e.target.closest("#zoomBar, #startHere, .playback")) return; stage.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
  stage.addEventListener("pointermove", e => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) set({ ...state, z: Math.min(max, state.z * dist / pinch) });
      pinch = dist;
    } else if (pointers.size === 1 && state.z > 1) {
      const r = rect();
      set({ ...state, cx: state.cx - (e.clientX - prev.x) / r.width / state.z, cy: state.cy - (e.clientY - prev.y) / r.height / state.z });
    }
  });
  const end = e => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; };
  stage.addEventListener("pointerup", end); stage.addEventListener("pointercancel", end);
  stage.addEventListener("wheel", e => {
    // On Windows, plain wheel zoom is local to the live camera preview.
    // Outside the camera, keep scrolling; never crop recording or streaming.
    if (e.ctrlKey || e.metaKey || e.shiftKey || !enabled || e.deltaY === 0) return;
    if (NATIVE_DESKTOP) {
      if (e.target !== video || !video.srcObject || video.hidden || viewingArchive ||
          stage.querySelector(".hsLiveRewindPicture:not([hidden]), .hsLiveRewindCover:not([hidden])")) return;
    } else if (!e.altKey || prefs.role === "send") return;
    const r = rect();
    if (!r.width || !r.height) return;
    e.preventDefault();
    // Zbliżaj w miejsce kursora.
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    const z = Math.min(max, Math.max(1, state.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
    set({ z, cx: state.cx + (px - 0.5) / state.z - (px - 0.5) / z, cy: state.cy + (py - 0.5) / state.z - (py - 0.5) / z });
  }, { passive: false });
  $("zoomIn").addEventListener("click", () => set({ ...state, z: Math.min(max, state.z * 1.25) }));
  $("zoomOut").addEventListener("click", () => set({ ...state, z: state.z / 1.25 }));
  $("zoomReset").addEventListener("click", () => set({ z: 1, cx: 0.5, cy: 0.5 }));
  $("zoomMax").addEventListener("click", () => set({ ...state, z: max }));
  return { apply, reset:()=>set({z:1,cx:0.5,cy:0.5}) };
})();

// ---------- Widoki ----------
// Lista nagrań na komputerze-kamerze (działa bezpośrednio na folderze Google Drive).
function showPcLibrary() {
  if (!pcLibrary) pcLibrary = mountLibrary($("pcLibrary"), { days: () => archive.local.days(), day: d => archive.localHours(d), share: f => archive.shareLocal(f) });
  else pcLibrary.refresh();
}
let faceOverlayStarted = false;
function offerLiveFaceOverlay() {
  if (!CAN_MANAGE_CAMERA || faceOverlayStarted) return;
  faceOverlayStarted = true;
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = './face-local/face-overlay.css?v=2';
  document.head.append(css);
  void import('./face-local/face-overlay.mjs?v=2').then(({ mountFaceOverlay }) => {
    mountFaceOverlay({ root: $('stage'), video, profile: $('faceProfileSettings'),
      isLive: () => CAN_MANAGE_CAMERA && sender.live && !viewingArchive && prefs.mode !== 'off' && prefs.mode !== 'rec-only',
    });
  }).catch(() => css.remove()); // Optional analysis can never interrupt camera startup or recording.
}
function showSender() {
  applyControlVisibility();
  offerLiveFaceOverlay();
  document.body.classList.add("cameraPc"); // bez animacji i rozmyć — mniej pracy dla procesora i karty graficznej
  $("sendPanel").hidden = false; $("watchPanel").hidden = true; $("viewEventsCard").hidden = true; $("layout").classList.add("sender");
  // Jedna kolumna: kamera, oś czasu, Start/Stop/Restart, sterowanie — ustawienia na dole.
  // Nowe pliki wysyłają się same i mają kolejkę ponawiania, więc ręczny przycisk
  // uploadu nie jest potrzebny ani nie może tworzyć mylącego drugiego obiegu.
  dvr ??= mountDvr({ client: localRecClient, drive: null, allowUpload: false, removeRecording:name=>executeControl('recording-delete',{recordingName:name}), canRemove:()=>canControlCamera(), root: $("dvrCard"), listRoot: $("dvrListCard"), stage: $("stage"), liveVideo: video, toast: toastMsg, onState: playback => { viewingArchive = playback; paintSystemPanel(); } });
  $("dvrCard").hidden = false;
  dvr.start();
  $("roleBtn").textContent = "Wyłącz nadawanie na tym komputerze (tylko oglądaj)";
  if (!desktopRewind && NATIVE_DESKTOP) {
    // The local recorder already populates this ring. Reading it never touches the recorder.
    desktopRewind=mountLiveRewind({target:$("stage"),read:at=>rewindRing.read(at),onArchive:()=>document.dispatchEvent(new Event("hs-open-recordings"))});
    const sync=()=>desktopRewind.setAvailable(!$("recBadge").hidden&&!$("app").hidden);
    const observer=new MutationObserver(sync);
    for(const element of [$("recBadge"),$("app")])observer.observe(element,{attributes:true,attributeFilter:["hidden"]});
    window.addEventListener("pagehide",()=>{observer.disconnect();desktopRewind.setAvailable(false);},{once:true});
    sync();
  }
  archive.init().then(showPcLibrary);
  sender.start();
  sender.beat();
}

function copyReceiverLink() {
  const url = new URL(CAN_MANAGE_CAMERA ? PUBLIC_PANEL_URL : location.href);
  url.hash = "";
  url.search = "";
  url.searchParams.set("odbiorca", CHANNEL);
  navigator.clipboard.writeText(url.href)
    .then(() => toastMsg("Skopiowano link odbiorcy. Otwiera podgląd bez PIN-u — przekaż go tylko zaufanej osobie."))
    .catch(() => prompt("Skopiuj ten link i przekaż go zaufanej osobie:", url.href));
}

function copyOwnerLink() {
  const url = new URL(CAN_MANAGE_CAMERA ? PUBLIC_PANEL_URL : location.href);
  url.hash = "";
  url.search = "";
  url.searchParams.set("panel", "owner");
  navigator.clipboard.writeText(url.href)
    .then(() => toastMsg("Skopiowano prywatny link właściciela. Po PIN-ie można oglądać i sterować komputerem-kamerą."))
    .catch(() => prompt("Skopiuj ten prywatny link właściciela (po otwarciu wymaga PIN-u):", url.href));
}

// Krótki komunikat na dole ekranu (ten sam element co powiadomienia o ruchu).
function toastMsg(text) {
  const t = $("toast");
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 6000);
}
let dvr = null;
document.addEventListener('click',event=>{
  if(event.target.closest?.('a[href="nagrania.html"]')&&dvr&&ACCESS_KEY){event.preventDefault();document.dispatchEvent(new Event('hs-open-recordings'));}
  if(event.target.closest?.('a.navLink[href="./"]')&&dvr&&ACCESS_KEY){event.preventDefault();dvr.closeArchive();dvr.goLive();document.dispatchEvent(new Event('hs-recordings-closed'));}
});
// Link odbiorcy pozostaje zawsze wyłącznie do oglądania. Panel właściciela
// otrzymuje sterowanie dopiero po lokalnym wpisaniu PIN-u, z którego powstaje
// ACCESS_KEY używany do podpisania każdego polecenia dla komputera-kamery.
function canControlCamera() {
  if(RECEIVER_ONLY)return false;
  return CAN_MANAGE_CAMERA || (OWNER_PANEL && !RECEIVER_ONLY && !!ACCESS_KEY);
}
function applyControlVisibility() {
  const controls = canControlCamera();
  const receiverOnly = RECEIVER_ONLY;
  ["modeCard", "setCard", "ctrlBar"].forEach(id => { $(id).hidden = !controls; });
  ["ownerQuality", "ownerMedia", "ownerOnce", "ownerLight", "reloadPcBtn"].forEach(id => { $(id).hidden = !controls; });
  $("viewEventsCard").hidden = receiverOnly;
  document.querySelector("#ctrlBar .ctrlBtns").hidden = !controls;
  $("roleBtn").hidden = !CAN_MANAGE_CAMERA;
  document.querySelectorAll('a[href="nagrania.html"]').forEach(a => { a.hidden = receiverOnly; });
}
let desktopRewind=null;
function silenceRewindPreview(){
  listeningWanted=false;muteListeningPlayers();paintListeningControls();
}
document.addEventListener("hs-live-rewind-read",event=>{
  if(!MOBILE_OWNER_APP||document.body.dataset.mobileView!=="home"||$("app").hidden)return;
  event.detail.reply(viewer.readRewind(event.detail.at));
});
document.addEventListener("hs-live-rewind-review",silenceRewindPreview);
function showViewer() {
  $("sendPanel").hidden = true; $("watchPanel").hidden = false; $("viewEventsCard").hidden = false; $("layout").classList.remove("sender");
  // Oś czasu i biblioteka pokazują nagrania zapisane na stronie (nie z Google Drive).
  dvr ??= mountDvr({ client: recClient, drive: null, allowUpload: false, removeRecording:name=>executeControl('recording-delete',{recordingName:name}), canRemove:()=>canControlCamera(), root: $("dvrCard"), listRoot: $("dvrListCard"), stage: $("stage"), liveVideo: video, toast: toastMsg, onState: playback => { viewingArchive = playback; paintSystemPanel(); } });
  recClient.onopen = () => dvr.refresh();
  $("dvrCard").hidden = false;
  dvr.start();
  // Telefon, przeglądarka i drugi komputer nie uruchamiają własnej kamery.
  // Tylko prywatny panel właściciela po PIN-ie może przesłać podpisane
  // polecenie do komputera-kamery; link odbiorcy nie ma takiej możliwości.
  $("roleBtn").textContent = "To jest komputer z kamerą — nadawaj z niego";
  $("roleBtn").hidden = !IS_DESKTOP;
  applyControlVisibility();
  if(!MOBILE_OWNER_APP && !RECEIVER_ONLY && !desktopRewind){
    desktopRewind=mountLiveRewind({target:$("stage"),read:at=>viewer.readRewind(at),onReview:on=>{if(on)silenceRewindPreview();}});
    const sync=()=>desktopRewind.setAvailable($("topStatus").classList.contains("live")&&!$("app").hidden);
    const observer=new MutationObserver(sync);
    observer.observe($("topStatus"),{attributes:true,attributeFilter:["class"]});
    observer.observe($("app"),{attributes:true,attributeFilter:["hidden"]});
    sync();
  }
  if (MOBILE_OWNER_APP) {
    const syncMobileViewer = view => {
      dvr.setEmbedded(view === "recordings");
      if (view === "camera") viewer.start();
      else if (view === "recordings") viewer.start(true);
      else viewer.stop();
    };
    document.addEventListener("hs-mobile-view-change", event => syncMobileViewer(event.detail?.view));
    // Niektóre instalacje przywracają zakładkę przed ukończeniem logowania.
    if (document.body.dataset.mobileView === "recordings") syncMobileViewer("recordings");
    document.addEventListener("hs-mobile-home-preview", event => {
      if (document.body.dataset.mobileView!=="home" || $("app").hidden) return;
      if (event.detail?.active === true) viewer.start();
      else viewer.stop();
    });
  } else {
    viewer.start();
  }
}

// ---------- Przyciski ----------
function setRole(toSend) {
  sender.stop(); viewer.stop();
  prefs.role = toSend ? "send" : "watch"; savePrefs();
  location.reload(); // czysty start w nowej roli (oś czasu czyta nagrania z innego źródła)
}
$("roleBtn").addEventListener("click", () => {
  const toSend = prefs.role !== "send";
  if (!confirm(toSend
    ? "Ustawić to urządzenie jako kamerę? Będzie nadawać obraz i dźwięk (widzą je osoby z PIN-em) i nagrywać 24/7."
    : "Wyłączyć nadawanie? To urządzenie będzie tylko oglądać.")) return;
  setRole(toSend);
});
$("takeoverBtn").addEventListener("click", () => sender.takeover(true));
$("startHere").addEventListener("click", () => {
  if (!confirm("Włączyć kamerę i mikrofon tego komputera? Obraz zobaczą osoby z PIN-em.")) return;
  setRole(true);
});
$("pcLibRefresh").addEventListener("click", () => showPcLibrary());
$("copyViewerLink").addEventListener("click", copyReceiverLink);
$("copyOwnerLink").addEventListener("click", copyOwnerLink);
function applyPictureLayout() {
  const style = prefs.pictureStyle || "color";
  $("pictureStyle").value = style;
  $("stage").classList.toggle("visual-mono", style === "mono");
  $("stage").classList.toggle("visual-contrast", style === "contrast");
  // Nazwy wartości w panelu to "bright" i "brightsharp". Wcześniej kod
  // oczekiwał "night", przez co opcja rozjaśnienia nie robiła nic.
  $("stage").classList.toggle("visual-night", style === "night");
  $("stage").classList.toggle("visual-bright", style === "bright");
  $("stage").classList.toggle("visual-brightsharp", style === "brightsharp");
  $("stage").classList.toggle("visual-cool", style === "cool");
  $("stage").classList.toggle("visual-warm", style === "warm");
  $("stage").classList.toggle("visual-negative", style === "negative");
  $("stage").classList.toggle("frame-grid", !!prefs.pictureGrid);
  $("gridToggle").checked = !!prefs.pictureGrid;
}
$("pictureStyle").addEventListener("change", e => { prefs.pictureStyle = e.target.value; savePrefs(); applyPictureLayout(); toastMsg("Zmieniono efekt podglądu."); });
$("gridToggle").addEventListener("change", e => { prefs.pictureGrid = e.target.checked; savePrefs(); applyPictureLayout(); });
applyPictureLayout();

// Szybkie menu nie zmienia strony ani trybu kamery: przełącza tylko układ roboczy.
const quickMenu = $("quickMenu"), quickMenuBtn = $("quickMenuBtn"), quickMenuShade = $("quickMenuShade");
function setQuickMenu(open) {
  quickMenu.classList.toggle("open", open); quickMenuShade.hidden = !open;
  quickMenuBtn.setAttribute("aria-expanded", String(open)); quickMenu.setAttribute("aria-hidden", String(!open));
}
function updateMenuGrid() { $("menuGridState").textContent = prefs.pictureGrid ? "siatka jest widoczna na obrazie" : "pokaż na obrazie"; }
quickMenuBtn.addEventListener("click", () => setQuickMenu(!quickMenu.classList.contains("open")));
$("quickMenuClose").addEventListener("click", () => setQuickMenu(false)); quickMenuShade.addEventListener("click", () => setQuickMenu(false));
function setWorkspace(view) {
  const main = document.querySelector(".mainCol");
  ["live", "controls", "settings", "archive"].forEach(name => main.classList.toggle(`focus-${name}`, name === view));
  document.querySelectorAll("[data-menu-view]").forEach(btn => btn.classList.toggle("selected", btn.dataset.menuView === view));
  if (view === "archive") dvr?.refresh();
}
document.querySelectorAll("[data-menu-view]").forEach(btn => btn.addEventListener("click", () => {
  const view = btn.dataset.menuView; setWorkspace(view); setQuickMenu(false);
  toastMsg(`${btn.querySelector("b")?.textContent || "Panel"} — transmisja działa dalej.`);
}));
// Na telefonie i w wąskim oknie wejściem jest zawsze pulpit kamery, a nie
// długa strona ze wszystkimi kartami. Każdy pozostały moduł otwiera się
// wyłącznie z menu. Desktop ma własny układ w desktop.js.
if (!document.documentElement.classList.contains("desktopMode") && !MOBILE_OWNER_APP) setWorkspace("live");
$("menuGrid").addEventListener("click", () => { prefs.pictureGrid = !prefs.pictureGrid; savePrefs(); applyPictureLayout(); updateMenuGrid(); setQuickMenu(false); toastMsg(prefs.pictureGrid ? "Siatka kadru jest widoczna na obrazie." : "Siatka kadru została ukryta."); });
$("menuFullscreen").addEventListener("click", () => { setQuickMenu(false); toggleFullscreen(); });
$("menuPip").addEventListener("click", () => { setQuickMenu(false); togglePictureInPicture(); });
updateMenuGrid();

// Android: Chrome instaluje tę stronę jako osobną aplikację PWA. Manifest otwiera
// panel właściciela (PIN + sterowanie), nigdy tryb nadajnika komputera.
let deferredInstall = null;
const installAppBtn = $("installAppBtn"), installAppHint = $("installAppHint");
const standaloneApp = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
if (standaloneApp) {
  document.documentElement.classList.add("standaloneApp");
  installAppBtn.hidden = false;
  installAppBtn.disabled = true;
  installAppBtn.querySelector("b").textContent = "Aplikacja jest zainstalowana";
  installAppHint.textContent = "działa w osobnym oknie na tym telefonie";
}
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstall = event;
  installAppBtn.hidden = false;
});
window.addEventListener("appinstalled", () => {
  deferredInstall = null;
  installAppBtn.hidden = false;
  installAppBtn.disabled = true;
  installAppBtn.querySelector("b").textContent = "Aplikacja zainstalowana";
  installAppHint.textContent = "uruchom ją z ekranu telefonu";
  toastMsg("Aplikacja Kamera domowa została dodana do telefonu.");
});
installAppBtn.addEventListener("click", async () => {
  if (!deferredInstall) {
    toastMsg("W Chrome wybierz ⋮ → „Zainstaluj aplikację”.");
    return;
  }
  deferredInstall.prompt();
  const choice = await deferredInstall.userChoice.catch(() => null);
  if (choice?.outcome === "accepted") installAppHint.textContent = "instalowanie aplikacji…";
  else installAppHint.textContent = "instalację można wykonać później z menu Chrome";
  deferredInstall = null;
});
if (!window.__HOME_SECURITY_BUNDLED_PANEL__) {
  // Osobny numer przy zmianie powłoki PWA wymusza pobranie nowego workera,
  // zamiast ponownego otwierania starego panelu z pamięci Chrome lub WebView2.
  const SERVICE_WORKER_BUILD = "306";
  let webUpdateState={status:'checking',message:'Sprawdzam aktualizacje…'};
  const paintWebUpdate=()=>{
    document.querySelectorAll('[data-web-update]').forEach(button=>{
      button.textContent=webUpdates.available?'Zaktualizuj':'Sprawdź aktualizacje';
      button.disabled=['checking','applying','downloading','unsupported','waiting'].includes(webUpdateState.status);
    });
    const output=$('mobileUpdateStatus');if(output)output.textContent=webUpdateState.message;
  };
  const webUpdates=createWebUpdates({serviceWorker:navigator.serviceWorker,build:SERVICE_WORKER_BUILD,
    // Aktualizacja tylko na żądanie: automatyczny restart przerywał logowanie i PIN.
    autoApply:false,
    // Web pages update without a click, but never while the camera is live,
    // during recording, or while a user is editing a form.
    canAutoApply:()=>!sender.live&&!archive.status().recording&&!viewingArchive&&!dvr?.busy&&document.body.dataset.mobileView!=="recordings"&&!(video.srcObject?.getVideoTracks?.()||[]).some(track=>track.readyState==='live')&&!document.querySelector('input:focus,textarea:focus,select:focus,[contenteditable="true"]:focus,dialog[open]'),
    onState:state=>{webUpdateState=state;paintWebUpdate();},
    prepareReload:()=>archive.prepareUpdate(),abortReload:()=>archive.abortUpdate(),
    reload:()=>location.replace(freshUpdateURL(location.href,VERSION,Date.now()))});
  document.addEventListener('hs-web-update-ui-ready',paintWebUpdate);
  document.addEventListener('hs-check-web-update',()=>{void(webUpdates.available?webUpdates.apply():webUpdates.check());});
  const checkWebUpdate=()=>{void webUpdates.check({background:true});};
  if(document.readyState==='complete')checkWebUpdate();
  else window.addEventListener('load',checkWebUpdate,{once:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible'){checkWebUpdate();webUpdates.tryAutoApply();}
  });
  // Keep already-open web/PWA tabs current. Windows EXE is deliberately excluded.
  const webUpdateInterval=setInterval(()=>{
    if(document.visibilityState==='visible'){
      checkWebUpdate();
      webUpdates.tryAutoApply();
    }
  }, 3*60000);
  document.addEventListener('focusout',()=>{setTimeout(()=>webUpdates.tryAutoApply(),0);});
  window.addEventListener('pagehide',event=>{if(!event.persisted){clearInterval(webUpdateInterval);webUpdates.dispose();}});
}
$("startBtn").addEventListener("click", () => sender.start());
function setControlAction(text, kind = "", showRecordingSettings = false) {
  const status = $("ctrlActionStatus");
  status.textContent = text;
  status.dataset.kind = kind;
  let action = $("ctrlRecordingScheduleSettings");
  if (showRecordingSettings && !action) {
    action = document.createElement("button");
    action.id = "ctrlRecordingScheduleSettings";
    action.type = "button";
    action.className = "btn ghost";
    action.textContent = "Otwórz ustawienia nagrywania";
    action.addEventListener("click", () => {
      if (!canControlCamera() || $("app")?.hidden !== false) return;
      document.dispatchEvent(new CustomEvent("hs-open-program-settings", {
        cancelable: true, detail: { group: "recording" }
      }));
    });
    status.after(action);
  }
  if (action) action.hidden = !showRecordingSettings;
}
async function runControl(button, pendingText, doneText, task) {
  if (button.disabled) return;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  setControlAction(pendingText, "pending");
  try {
    const result = await task();
    const noRecording = result?.mode === "record" && result.recording !== true;
    const scheduleBlocked = result?.recording === false && noRecording && result.recordingBlock === "outside-schedule";
    const confirmed = scheduleBlocked
      ? "Nagrywanie nie rozpoczęło się: teraz jest poza godzinami harmonogramu. Podgląd na żywo pozostaje włączony."
      : noRecording ? "Nie potwierdzono rozpoczęcia nagrywania. Sprawdź stan w Monitoringu." : doneText;
    const windowsPanel = document.documentElement.dataset.clientRuntime === "windows"
      && (window.__HOME_SECURITY_DESKTOP__ === true || Boolean(window.chrome?.webview));
    setControlAction(confirmed, noRecording ? "error" : "ok", scheduleBlocked && windowsPanel);
    toastMsg(confirmed);
  } catch (error) {
    const message = error?.uncertain ? error.message : `Nie wykonano polecenia: ${error?.message || "błąd kamery"}`;
    setControlAction(message, "error");
    toastMsg(message);
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
}
$("ctrlStart").addEventListener("click", async () => {
  if (!canControlCamera()) return;
  const folderPermission = CAN_MANAGE_CAMERA && archive.diskNeedsGrant ? archive.regrantDisk() : Promise.resolve(true);
  await runControl($("ctrlStart"), "Uruchamiam obraz i automatyczny zapis…", "Start potwierdzony — kamera nadaje i zapisuje.", async () => {
    if(!(await folderPermission))throw new Error("Zatwierdź dostęp do folderu nagrań na tym komputerze.");
    return executeControl("mode-set", { mode: "record" });
  });
});
$("ctrlStop").addEventListener("click", async () => {
  if (!canControlCamera()) return;
  await runControl($("ctrlStop"), "Kończę nagrywanie — podgląd pozostaje aktywny…", "Nagrywanie zatrzymane — kamera nadal nadaje na żywo.", async () => {
    return executeControl("mode-set", { mode: "preview" });
  });
});
$("reloadPcBtn").addEventListener("click", () => {
  if (!canControlCamera() || !confirm("Odświeżyć stronę komputera-kamery? Nagrywanie przerwie się na kilkanaście sekund.")) return;
  if (prefs.role === "send") sender.forceReload(); else viewer.reloadPc();
});
$("ctrlRestart").addEventListener("click", async () => {
  if (!canControlCamera()) return;
  await runControl($("ctrlRestart"), "Restartuję kamerę — zapis jest bezpiecznie przełączany…", "Restart potwierdzony — kamera ponownie nadaje.", async () => {
    return executeControl("restart");
  });
});

// Komputer-kamera wykonuje zmianę lokalnie. Panel właściciela wysyła zaś
// podpisane PIN-em polecenie, którego nie można uzyskać z linku odbiorcy.
document.querySelectorAll("#modeCard [data-mode]").forEach(b => b.addEventListener("click", () => {
  if (!canControlCamera()) return;
  if (b.dataset.mode === "off" && !confirm("Wyłączyć kamerę? Nie będzie podglądu ani nagrywania, dopóki nie włączysz jej z powrotem.")) return;
  executeControl("mode-set", { mode: b.dataset.mode, minutes: Number($("onceMin").value) }).catch(error => toastMsg(error.message));
}));
$("stopBtn").addEventListener("click", () => sender.stop());
$("retryCameraBtn").addEventListener("click", () => sender.retryCamera());
$("chooseArchiveDir").addEventListener("click", async () => {
  if (!CAN_MANAGE_CAMERA) {
    if (!canControlCamera()) return toastMsg("Odblokuj panel właściciela PIN-em.");
    return remoteFolderPicker.open();
  }
  const button = $("chooseArchiveDir"), old = button.textContent;
  const output = $("archiveFolderSelectionStatus");
  button.disabled = true;
  button.textContent = "Otwieram wybór folderu…";
  output.textContent = "W oknie systemowym wybierz folder na tym komputerze i zatwierdź dostęp do zapisu. Dla Pulpitu wybierz folder nagrania.";
  // No asynchronous permission checks before the picker: keep this click's activation.
  try {
    const name = await archive.chooseDisk();
    output.textContent = `Wybrany folder: „${name}”. Sprawdzono możliwość zapisu. Kolejne fragmenty będą zapisywane automatycznie w tym folderze. Dotychczasowe nagrania nie zostały przeniesione.`;
    toastMsg(`Folder nagrań ustawiony: ${name}`);
  }
  catch (e) { output.textContent = e.name === "AbortError" ? "Anulowano wybór. Poprzednia lokalizacja pozostaje bez zmian." : `Nie ustawiono folderu: ${errText(e)}. Kliknij ponownie „Wybierz folder na komputerze”.`; }
  finally { button.disabled = false; button.textContent = old; }
});
$("restoreArchiveDir").addEventListener("click", async e => {
  if (!CAN_MANAGE_CAMERA) return;
  const button = e.currentTarget, output = $("archiveFolderSelectionStatus");
  button.disabled = true;
  try {
    const ok = await archive.regrantDisk();
    output.textContent = ok ? "Dostęp do poprzedniego folderu przywrócony. Automatyczny zapis jest dostępny." : "Nie przywrócono dostępu. Kliknij „Wybierz folder na komputerze” i wskaż lokalizację ponownie.";
  } catch (e) { output.textContent = `Nie przywrócono dostępu: ${errText(e)}. Wybierz folder ponownie.`; }
  finally { button.disabled = false; }
});
$("createArchiveDir").disabled = !CAN_MANAGE_CAMERA;
const deleteOldLocal = $("deleteOldLocalRecordings");
if (deleteOldLocal) {
  deleteOldLocal.disabled = !CAN_MANAGE_CAMERA;
  deleteOldLocal.addEventListener("click", async () => {
    if (!CAN_MANAGE_CAMERA || !canControlCamera()) return;
    const output = $("oldLocalCleanupStatus");
    deleteOldLocal.disabled = true;
    let removed = 0;
    try {
      const plan = oldRecordingPlan(await recstore.list());
      if (!plan.files.length) { output.textContent = "Brak lokalnych nagrań sprzed dzisiejszej północy w pamięci aplikacji."; return; }
      if (!confirm(`Bezpowrotnie usunąć ${plan.files.length} nagrań sprzed dzisiejszej północy z pamięci aplikacji (${(plan.bytes / 1073741824).toFixed(2)} GB)? Dzisiejsze nagrania, folder archiwum i Google Drive pozostaną bez zmian.`)) return;
      for (const file of plan.files) {
        await recstore.remove(file.name);
        removed++;
        await idb.qDel(file.name);
        output.textContent = `Usunięto ${removed} z ${plan.files.length} starych nagrań z pamięci aplikacji.`;
      }
      const remaining = new Set((await recstore.list()).map(file => file.name));
      if (plan.files.some(file => remaining.has(file.name))) throw new Error("Nie potwierdzono usunięcia wszystkich wskazanych nagrań.");
      output.textContent += " Sprawdzono, że nie ma ich już na liście lokalnej. Kamera nie została zatrzymana. System może zwolnić miejsce na dysku z opóźnieniem.";
    } catch (error) { output.textContent = `Usunięto ${removed} plików. Operacja przerwana: ${errText(error)}`; }
    finally { deleteOldLocal.disabled = false; }
  });
}
for (const [id, removeEmpty] of [["disconnectArchiveDir", false], ["deleteEmptyArchiveDir", true]]) {
  $(id).disabled = !CAN_MANAGE_CAMERA;
  $(id).addEventListener("click", async e => {
    if (!CAN_MANAGE_CAMERA) return;
    if (!confirm(removeEmpty ? "Usunąć z dysku pusty folder utworzony przez program? Folder z plikami nie zostanie usunięty. Dalszy zapis będzie tymczasowo w pamięci programu." : "Odłączyć folder bez usuwania plików? Dalszy zapis będzie tymczasowo w pamięci programu, dopóki nie wybierzesz folderu.")) return;
    const button = e.currentTarget; button.disabled = true;
    try { await archive.disconnectDisk(removeEmpty); toastMsg(removeEmpty ? "Pusty folder usunięty." : "Folder odłączony. Pliki zachowano."); }
    catch (error) { toastMsg(errText(error)); }
    finally { button.disabled = false; }
  });
}
$("createArchiveDir").addEventListener("click", async e => {
  if (!CAN_MANAGE_CAMERA) return;
  const name = $("newArchiveFolderName").value.trim();
  if (!diskstore.validFolderName(name)) return toastMsg("Podaj poprawną nazwę nowego folderu, np. nagrania.");
  const button = e.currentTarget; button.disabled = true;
  const output = $("archiveFolderSelectionStatus");
  output.textContent = `Wybierz folder nadrzędny, np. Pulpit. W nim zostanie utworzony lub wybrany folder „${name}”.`;
  try { const selected = await archive.chooseDisk({ newFolder: name }); output.textContent = `Folder zapisu „${selected}” ustawiony. Sprawdzono możliwość zapisu. Kolejne fragmenty trafią tam automatycznie.`; toastMsg(`Folder archiwum: ${selected}`); }
  catch (error) { output.textContent = error.name === "AbortError" ? "Anulowano tworzenie folderu. Poprzednia lokalizacja pozostaje bez zmian." : `Nie zmieniono archiwum: ${errText(error)}`; }
  finally { button.disabled = false; }
});
// Jakość nagrań: wybór na komputerze albo z telefonu (polecenie „quality-set”). Stare nagrania kasuje pętla zapisu.
for (const id of ["quality", "viewQuality"]) {
  $(id).replaceChildren(...Object.entries(REC_QUALITY).map(([k, q]) => new Option(q.label, k)));
  $(id).value = REC_QUALITY[prefs.recQuality] ? prefs.recQuality : "high";
}
$("quality").addEventListener("change", e => executeControl("quality-set", { q: e.target.value }).catch(error => toastMsg(error.message)));
$("mediaPick").value = MEDIA_LABEL[prefs.media] ? prefs.media : "av";
$("lightPick").value = clampLight(prefs.light); $("lightVal").textContent = LIGHT_LABEL[clampLight(prefs.light)];
$("lightPick").addEventListener("input", e => { $("lightVal").textContent = LIGHT_LABEL[clampLight(e.target.value)]; });
$("lightPick").addEventListener("change", e => executeControl("light-set", { light: clampLight(e.target.value) }).catch(error => toastMsg(error.message)));
for (const [id, d] of [["lightDown", -1], ["lightUp", 1]]) $(id).addEventListener("click", () => { $("lightPick").value = clampLight(Number($("lightPick").value) + d); $("lightPick").dispatchEvent(new Event("input")); $("lightPick").dispatchEvent(new Event("change")); });
$("mediaPick").addEventListener("change", e => executeControl("media-set", { media: e.target.value }).catch(error => toastMsg(error.message)));
$('audioProfilePick').addEventListener('change',async event=>{
  const picker=event.target;picker.disabled=true;$('audioProfileStatus').textContent='Sprawdzam ustawienia mikrofonu na komputerze…';
  try{const result=await executeControl('audio-profile-set',{audioProfile:picker.value});$('audioProfileStatus').textContent=audioStatus(result);}
  catch(error){$('audioProfileStatus').textContent=error.message;}
  finally{picker.disabled=false;}
});
$("viewQuality").addEventListener("change", e => executeControl("quality-set", { q: e.target.value }).catch(error => toastMsg(error.message)));
$("retentionDays").closest("label").hidden = false;
$("driveAuto").checked = !!prefs.driveAuto;
$("driveAuto").disabled = !CAN_MANAGE_CAMERA || !cloud.enabled;
$("saveCurrentFragment").disabled = !CAN_MANAGE_CAMERA;
$("saveCurrentFragment").addEventListener("click", async event => {
  if(!CAN_MANAGE_CAMERA)return;
  const button=event.currentTarget,output=$("archiveFolderSelectionStatus");button.disabled=true;
  output.textContent="Domykam plik w wybranym miejscu zapisu. Podgląd kamery pozostaje aktywny.";
  try { const receipt=await archive.saveCurrentFragment();output.textContent=`Potwierdzono plik „${receipt.name}” w folderze „${receipt.folder}”: ${receipt.bytes.toLocaleString('pl-PL')} bajtów. Kolejny fragment nagrywa się dalej.`; }
  catch(error){output.textContent=`Zapis do folderu niepotwierdzony: ${errText(error)}`;}
  finally{button.disabled=false;}
});
$("sendCurrentFragment").disabled = !CAN_MANAGE_CAMERA || !cloud.enabled;
$("driveAuto").addEventListener("change", e => {
  if (!CAN_MANAGE_CAMERA || !cloud.enabled) return;
  prefs.driveAuto = e.target.checked; savePrefs();
  $("driveBackupStatus").textContent = prefs.driveAuto
    ? "Kopia Drive włączona dla kolejnych fragmentów. Zapis potwierdza dopiero weryfikacja pliku na Drive."
    : "Automatyczna kopia Drive wyłączona. Nagrania lokalne pozostają bez zmian.";
});
$("sendCurrentFragment").addEventListener("click", async e => {
  if (!CAN_MANAGE_CAMERA || !cloud.enabled) return;
  if (!prefs.driveAuto) return toastMsg("Najpierw włącz automatyczną kopię Google Drive.");
  const button = e.currentTarget; button.disabled = true;
  try {
    $("driveBackupStatus").textContent = "Domykam fragment i sprawdzam wysyłanie. Kamera pozostaje aktywna.";
    const result = await archive.sendCurrentFragment();
    $("driveBackupStatus").textContent = result.reason;
  } catch (error) { $("driveBackupStatus").textContent = `Wysyłka niepotwierdzona: ${errText(error)}`; }
  finally { button.disabled = false; }
});
for (const id of ["segmentMin", "retentionDays"]) {
  $(id).value = String(prefs[id]);
  $(id).addEventListener("change", e => { prefs[id] = Number(e.target.value); savePrefs(); });
}
$("recordPlan").value = prefs.recordPlan || "always";
$("recordPlan").addEventListener("change", e => {
  prefs.recordPlan = e.target.value; savePrefs();
  void sender.applyRecordingPlan().catch(error=>toastMsg(error.message));
  toastMsg(`Harmonogram: ${e.target.options[e.target.selectedIndex].text}.`);
});
$("cameraSelect").addEventListener("change", async e => {
  if (!CAN_MANAGE_CAMERA) return;
  prefs.cameraId = e.target.value; savePrefs();
  if (!sender.live) await sender.start();
  else await sender.switchCamera();
});
document.addEventListener("click", async event => {
  if (!event.target.closest("#refreshCameraDevices")) return;
  if (!CAN_MANAGE_CAMERA) return toastMsg("Urządzenia dodajesz w programie Windows na komputerze z kamerą.");
  try { await sender.listCameras(); if (!sender.live) await sender.start(); await sender.setMode("record"); await sender.retryCamera(); }
  catch (error) { showPlaceholder(`Nie można odczytać urządzeń: ${errText(error)}`); }
});
document.addEventListener("click", async event => {
  if (!event.target.closest("#removeCameraDevice")) return;
  if (!CAN_MANAGE_CAMERA || !confirm("Odłączyć kamerę od transmisji i zatrzymać zapis? Możesz podłączyć ją ponownie przyciskiem Dodaj / wykryj.")) return;
  await sender.setMode("off"); sender.stop(); prefs.cameraId = ""; savePrefs();
  $("cameraSelect").value = ""; showPlaceholder("Kamera odłączona od transmisji. Kliknij Dodaj / wykryj albo Start.");
});
$("detectToggle").checked = prefs.detect;
$("detectToggle").addEventListener("change", e => { prefs.detect = e.target.checked; savePrefs(); sender.switchCamera(); });
$("detectSound").checked = !!prefs.detectSound;
$("detectSound").addEventListener("change", e => { prefs.detectSound = e.target.checked; savePrefs(); sender.switchCamera(); });
$("sensitivity").value = prefs.sensitivity;
$("sensitivity").addEventListener("change", e => { prefs.sensitivity = e.target.value; savePrefs(); });
renderEvents("pcEvents", recentEvents); renderEvents("viewEvents", viewEvents);
$("withAudio").checked = prefs.audio;
$("withAudio").addEventListener("change", e => {
  prefs.audio = e.target.checked; savePrefs();
  // Zmiana ścieżki audio wymaga nowego MediaStreamu; bez tego checkbox wyglądał jak działający, ale nic nie zmieniał.
  if (prefs.role === "send") sender.switchCamera();
});
$("reconnectBtn").addEventListener("click", () => {
  const b = $("reconnectBtn");
  if (b.disabled) return;
  b.disabled = true; b.textContent = "Łączę…";
  viewer.rejoin();
  setTimeout(() => { b.disabled = false; b.textContent = "↻ Połącz ponownie"; }, 2000);
});
// Pełny ekran: cały kadr (obraz na żywo albo odtwarzane nagranie, z zegarem i przyciskami).
// iPhone nie pozwala stronie na pełny ekran elementu — tam kadr rozciąga się na cały ekran (z przyciskiem ✕).
let panelOrientationLocked=false;
function toggleFullscreen() {
  const stage = $("stage");
  if (document.fullscreenElement || document.webkitFullscreenElement) return (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  if (stage.classList.contains("fakeFull")) return setFakeFull(false);
  const req = stage.requestFullscreen || stage.webkitRequestFullscreen;
  if (req) {
    Promise.resolve(req.call(stage)).then(async()=>{try{if(screen.orientation?.lock){await screen.orientation.lock('landscape');if(document.fullscreenElement||document.webkitFullscreenElement)panelOrientationLocked=true;else screen.orientation.unlock?.();}}catch{}}).catch(() => setFakeFull(true));
  } else setFakeFull(true);
}
function setFakeFull(on) {
  $("stage").classList.toggle("fakeFull", on);
  document.body.classList.toggle("noScroll", on);
  $("exitFull").hidden = !on;
  $("fitFull").hidden = !on && !(document.fullscreenElement || document.webkitFullscreenElement);
}
// Przycisk dopasowania widoczny także w prawdziwym pełnym ekranie.
["fullscreenchange", "webkitfullscreenchange"].forEach(ev => document.addEventListener(ev, () => {
  const on=!!(document.fullscreenElement || document.webkitFullscreenElement || $("stage").classList.contains("fakeFull"));
  $("fitFull").hidden = !on;$("exitFull").hidden=!on;
  if(!on&&panelOrientationLocked){screen.orientation?.unlock?.();panelOrientationLocked=false;}
}));
$("fullBtn").addEventListener("click", toggleFullscreen);
// Mini-okno (Picture-in-Picture): użytkownik uruchamia je dotknięciem, więc
// przeglądarka może bezpiecznie pokazać obraz nad innymi aplikacjami. To nie
// zatrzymuje transmisji ani nagrywania na komputerze-kamerze.
const pipPreferences=document.createElement('section');pipPreferences.className='pipPreferences';pipPreferences.setAttribute('aria-label','Ustawienia mini-okna');
pipPreferences.innerHTML='<h3>Mini-okno kamery</h3><label><input type="checkbox" id="autoPip"> Automatyczne mini-okno</label><p id="pipPreferenceStatus" role="status" aria-live="polite"></p><p>Okno nad innymi aplikacjami otwiera system telefonu. Aby mieć pewność, naciśnij „Mini-okno” przy działającym obrazie, zanim schowasz przeglądarkę. Zamykanie karty kończy podgląd na tym urządzeniu.</p>';
(document.querySelector('.mobileOptionsBody')||$('setCard')).append(pipPreferences);
const pipCheckbox=pipPreferences.querySelector('input'),pipMessage=pipPreferences.querySelector('[role=status]');
let automaticPip=true;try{automaticPip=localStorage.getItem('hs-auto-pip-v1')!=='off';}catch{}
pipCheckbox.checked=automaticPip;
const pipController=createPictureInPicture(video,{onError:message=>{pipMessage.textContent=message;toastMsg(message);},onState:state=>{
  for(const button of [$('pipBtn'),$('menuPip')]){button.disabled=state.busy||(!state.active&&(!state.ready||!state.supported));button.textContent=state.active?'▣ Zamknij mini-okno':'▣ Mini-okno';button.setAttribute('aria-pressed',String(state.active));button.title=!state.ready?'Poczekaj na obraz z kamery':!state.supported?'System nie udostępnia mini-okna dla tego źródła':'Otwórz podgląd nad innymi aplikacjami';}
  pipMessage.textContent=!state.ready?'Poczekaj na obraz z kamery.':!state.supported?'Mini-okno jest niedostępne dla tego źródła w tej przeglądarce.':state.active?'Podgląd działa w systemowym mini-oknie.':state.automatic&&state.autoHandler?'Automatyczne mini-okno zgłoszone przeglądarce. System może poprosić o zgodę i decyduje, kiedy je otworzyć.':state.automatic?'Automatyczne przejście nie jest potwierdzone w tej przeglądarce. Włącz Mini-okno przyciskiem przed schowaniem strony.':'Automatyczne przejście wyłączone. Mini-okno możesz otworzyć przyciskiem.';
}});
pipController.setAutomatic(automaticPip);
pipCheckbox.addEventListener('change',()=>{try{localStorage.setItem('hs-auto-pip-v1',pipCheckbox.checked?'on':'off');}catch{}pipController.setAutomatic(pipCheckbox.checked);});
function togglePictureInPicture(){return pipController.toggle();}
$("pipBtn").addEventListener("click", togglePictureInPicture);
window.addEventListener('pagehide',event=>{if(!event.persisted)pipController.dispose();});
// Dopasowanie obrazu do ekranu (np. telefon obrócony w lewo/prawo): cały kadr / wypełnij / rozciągnij.
const FIT_MODES = MOBILE_OWNER_APP
  ? [["contain", "▣ Cały kadr"], ["cover", "⛶ Wypełnij"]]
  : [["contain", "▣ Cały kadr"], ["cover", "⛶ Wypełnij"], ["fill", "↔ Rozciągnij"]];
if(MOBILE_OWNER_APP)prefs.fit='contain';
function applyFit() {
  applyCameraFit({stage:$("stage"),button:$("fitBtn"),fullscreenButton:$("fitFull"),mode:prefs.fit,mobile:MOBILE_OWNER_APP});
}
function nextFit() {
  prefs.fit = fitAction(prefs.fit,MOBILE_OWNER_APP).next;
  if(prefs.fit==='contain')zoomUi.reset();
  savePrefs(); applyFit();
  toastMsg(`Obraz: ${FIT_MODES.find(([k]) => k === prefs.fit)[1].slice(2)}`);
}
$("fitBtn").addEventListener("click", nextFit);
$("fitFull").addEventListener("click", e => { e.stopPropagation(); nextFit(); });
applyFit();
$("exitFull").addEventListener("click", e => { e.stopPropagation();if(document.fullscreenElement||document.webkitFullscreenElement)toggleFullscreen();else setFakeFull(false); });
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&$('stage').classList.contains('fakeFull'))setFakeFull(false);});
// Dwukrotne stuknięcie w obraz = pełny ekran / powrót.
let lastTap = 0;
$("stage").addEventListener("pointerup", e => {
  if (e.target.closest("button, a, input, select, .zoomBar") || e.pointerType === "mouse" && e.button !== 0) return;
  const now = Date.now();
  if (now - lastTap < 350) { lastTap = 0; toggleFullscreen(); } else lastTap = now;
});
$("stage").addEventListener("dblclick", e => { if (!e.target.closest("button, a, input, select")) toggleFullscreen(); });
let listeningAvailable = false;
// Czy właściciel chce słuchać. Ponowne połączenie (chwilowy brak ścieżki audio)
// nie może wyłączać odsłuchu, który sam włączył.
let listeningWanted = false;
function listeningPlayer() {
  const home = MOBILE_OWNER_APP && document.body.dataset.mobileView === "home" ? $("hsHomeLiveVideo") : null;
  return home || video;
}
function muteListeningPlayers() {
  video.muted = true;
  if ($("hsHomeLiveVideo")) $("hsHomeLiveVideo").muted = true;
}
function setListeningAvailable(available) {
  listeningAvailable = Boolean(available);
  const button = $("soundBtn");
  const slider = $("listenVolume");
  $("audioHud").hidden = false;
  button.disabled = !listeningAvailable;
  slider.disabled = !listeningAvailable;
  if (!listeningAvailable) {
    muteListeningPlayers();
    button.textContent = "🎙 Brak dźwięku z kamery";
    button.setAttribute("aria-pressed", "false");
    button.title = "Kamera nie przekazuje obecnie ścieżki audio";
    $("listenState").textContent = "Brak dźwięku z kamery";
    $("audioHud").dataset.state = "unavailable";
    return;
  }
  const player = listeningPlayer();
  if (listeningWanted && !sender.live && player.muted) {
    if (player !== video && player.srcObject !== video.srcObject) player.srcObject = video.srcObject;
    player.muted = false;
    if (!player.volume) player.volume = 1;
    player.play().catch(() => { player.muted = true; paintListeningControls(); toastMsg("Stuknij 🔊, aby wznowić odsłuch po ponownym połączeniu."); });
  }
  paintListeningControls();
}
function paintListeningControls() {
  if (!listeningAvailable) return;
  // Playing the captured microphone on its own computer feeds the speakers
  // back into capture. Remote listeners and recordings retain the audio track.
  if (sender.live) {
    muteListeningPlayers();
    $("soundBtn").disabled = true;
    $("listenVolume").disabled = true;
    $("soundBtn").textContent = "Mikrofon nadawany bez lokalnego odsłuchu";
    $("soundBtn").setAttribute("aria-pressed", "false");
    $("soundBtn").title = "Odsłuch na komputerze z mikrofonem jest wyłączony, aby zapobiec echu. Użyj telefonu.";
    $("listenState").textContent = "Ochrona przed echem aktywna";
    $("audioHud").dataset.state = "muted";
    return;
  }
  $("soundBtn").disabled = false;
  $("listenVolume").disabled = false;
  const player = listeningPlayer();
  const muted = player.muted;
  const volume = Math.round((Number(player.volume) || 0) * 100);
  const button = $("soundBtn");
  button.textContent = muted ? "🔊 Włącz odsłuch" : "🔇 Wycisz odsłuch";
  button.setAttribute("aria-pressed", String(!muted));
  button.title = muted ? "Włącz odsłuch z mikrofonu kamery" : "Wycisz odsłuch z mikrofonu kamery";
  $("listenVolume").value = String(volume);
  $("listenVolumeLabel").textContent = `${volume}%`;
  $("listenState").textContent = muted ? "Odsłuch wyłączony" : `Odsłuch włączony · ${volume}%`;
  $("audioHud").dataset.state = muted ? "muted" : "listening";
}
$("soundBtn").addEventListener("click", async () => {
  {
    const expanded = $("audioHud").classList.toggle("audioExpanded");
    $("soundBtn").setAttribute("aria-expanded", String(expanded));
    $("soundBtn").setAttribute("aria-controls", "listenVolume");
  }
  if (!listeningAvailable || sender.live) return;
  const player = listeningPlayer();
  if (player !== video) {
    video.muted = true;
    if (!video.srcObject) return;
    if (player.srcObject !== video.srcObject) player.srcObject = video.srcObject;
  }
  player.muted = !player.muted;
  listeningWanted = !player.muted;
  if (!player.muted && !player.volume) player.volume = 1;
  // Call play directly in the click, not after an asynchronous UI update.
  if (!player.muted) {
    try { await player.play(); }
    catch {
      player.muted = true;
      listeningWanted = false;
      paintListeningControls();
      toastMsg("Nie udało się włączyć dźwięku. Stuknij głośnik ponownie.");
      return;
    }
  }
  paintListeningControls();
  toastMsg(player.muted ? "Odsłuch wyłączony." : `Odsłuch włączony — głośność ${Math.round(player.volume * 100)}%.`);
});
$("listenVolume").addEventListener("input", event => {
  if (sender.live) { muteListeningPlayers(); paintListeningControls(); return; }
  const volume = Math.max(0, Math.min(100, Number(event.target.value) || 0)) / 100;
  const player = listeningPlayer();
  player.volume = volume;
  if (volume > 0 && player.muted) player.muted = false;
  listeningWanted = !player.muted;
  paintListeningControls();
});
paintListeningControls();
document.addEventListener("pointerdown", event => {
  if (event.target.closest("#audioHud")) return;
  $("audioHud").classList.remove("audioExpanded");
  $("soundBtn").setAttribute("aria-expanded", "false");
});

// Źródło jest stałe: nadaje wyłącznie zainstalowany HOME SECURITY Desktop.
// Przeglądarka nie zawiera ani wyboru źródła, ani ścieżki do getUserMedia().
const sourceDialog = $("sourceDialog");
$("sourceBtn")?.addEventListener("click", () => sourceDialog?.showModal());
$("sourceCancel")?.addEventListener("click", () => sourceDialog?.close());
$("sourceDesktop")?.addEventListener("click", () => {
  sourceDialog?.close();
  toastMsg("Nadajnik działa wyłącznie w HOME SECURITY Desktop na komputerze z kamerą. Ten ekran pozostaje bezpiecznym podglądem.");
});

// ---------- Start: komputer-host nadaje i zapisuje; wszystkie inne ekrany oglądają ----------
if (CAN_MANAGE_CAMERA) {
  if (prefs.role !== "send") { prefs.role = "send"; savePrefs(); }
} else if (!RECEIVER_ONLY) {
  if (prefs.role !== "watch") { prefs.role = "watch"; savePrefs(); }
  if (location.hash === "#nadaj") history.replaceState(null, "", `${location.pathname}${location.search}`);
}
window.__kameraReady = true;
$("bootError").hidden = true;
// Dla zwykłego wejścia na stronę najpierw pokazujemy stronę główną. Nadajnik
// Windows i link odbiorcy rozwiązują tę bramę automatycznie w index.html.
await window.__waitForPanel;
const panelAccount = !RECEIVER_ONLY ? await window.__ensureAccountReady?.() : null;
await window.__finishSecureBoot?.();
if (RECEIVER_ONLY) {
  CHANNEL = receiverChannel;
  document.body.classList.remove("accessPending");
  $("app").hidden = false;
  showViewer();
} else {
  // A Windows host listens while its PIN screen is locked. Local PIN never waits on network.
  const remoteHost= NATIVE_HOST&&panelAccount?.id
    ? createRemoteUnlockHost({client:accountClient,ownerId:panelAccount.id})
    : null;
  if(remoteHost)void remoteHost.start();
  ACCESS_KEY = await requireAccess({bindRemote:callback=>remoteHost?.bindUnlock(callback)});
  const drivePanel=$('nativeDrivePanel');drivePanel.hidden=false;
  let refreshDrive=null;
  if (window.__HOME_SECURITY_AGENT_BRIDGE__ && window.chrome?.webview) {
    const agentTelemetry = createAgentTelemetry({client:new NativeAgentClient(),store:systemStore});
    refreshDrive=()=>agentTelemetry.poll();
    window.addEventListener('pagehide', () => agentTelemetry.dispose(), {once:true});
  }
  if(MOBILE_OWNER_APP&&$('mobileRecordingStorage'))$('mobileRecordingStorage').prepend(drivePanel);
  const disposeDrive=mountNativeDriveUI({root:drivePanel,store:systemStore,refresh:refreshDrive});
  const storagePanel=$('recordingStorageChoice');
  if(recordingStorage.webview)document.querySelector('.archiveLegacy')?.setAttribute('hidden','');
  drivePanel.before(storagePanel);drivePanel.hidden=true;storagePanel.hidden=false;
  const disposeStorage=mountRecordingStorage({root:storagePanel,execute:executeControl,canManage:canControlCamera,
    authorize:recordingStorage.webview?folderId=>recordingStorage.request('authorize',{folderId}):null});
  let retryingNative=false;
  const nativeRetryTimer=recordingStorage.webview?setInterval(async()=>{
    if(retryingNative)return;retryingNative=true;
    try {
      const state=await recordingStorage.refresh();if(!state.connected||state.mode==='local')return;
      for(const item of (await recstore.list()).filter(item=>item.pendingNative)) {
        const data=await recstore.blob(item.name);if(!data)continue;
        await spoolRecording(data,item.name,state);
        // Native spool acknowledged the complete bytes. Its uploader retains them until Google confirms checksum and size.
        if(item.cloudOnly)await recstore.remove(item.name);else await recstore.update(item.name,{pendingNative:false});
      }
    }catch{/* Preserve every pending recording and retry later. */}finally{retryingNative=false;}
  },60000):null;
  window.addEventListener('pagehide',()=>{disposeStorage();clearInterval(nativeRetryTimer);recordingStorage.dispose();},{once:true});
  window.addEventListener('pagehide',disposeDrive,{once:true});
  // Pulpit ma pojawić się natychmiast po poprawnym PIN-ie. Obliczenie kanału
  // lub późniejsze łączenie sieciowe nie może zostawić użytkownika z pustym
  // ekranem; obraz pokaże wtedy czytelny stan oczekiwania.
  document.body.classList.remove("accessPending");
  $("app").hidden = false; $("lockBtn").hidden = false;
  // Pairing is available only AFTER local Windows PIN unlock, not on the login screen.
  if(remoteHost){try{remoteHost.mountUI();}catch{/* Keep local camera operational. */}}
  if(MOBILE_OWNER_APP&&panelAccount?.id&&!NATIVE_HOST){
    try{mountRemoteUnlockPhone({client:accountClient,ownerId:panelAccount.id});}
    catch{/* Phone viewing and recordings must not depend on pairing UI. */}
    try{setLocationStore(createLocationStore({client:accountClient,ownerId:panelAccount.id}));}
    catch{/* Mapa działa bez historii tras. */}
  }
  // Zdjęcie profilu: prywatny schowek „avatars” (<id konta>/avatar), adres podpisany na godzinę.
  // Historia logowań: tabela hs_sign_in_events zapisywana przez bazę (migracja 20261112090000).
  const AVATAR_BUCKET = "avatars";
  const missingSetup = error => /bucket not found|does not exist|PGRST205|42P01|42703|schema cache/i.test(`${error?.code || ""} ${error?.message || ""}`);
  const sameAccount = async expectedUserId => {
    const user = await currentAccountUser();
    if (!user || user.id !== expectedUserId) throw new Error("Sesja konta zmieniła się. Otwórz profil ponownie.");
    return user;
  };
  const loadAvatarUrl = async userId => {
    const { data, error } = await accountClient.from("user_profiles").select("avatar_path").eq("user_id", userId).maybeSingle();
    if (error || !data?.avatar_path) return null;
    const signed = await accountClient.storage.from(AVATAR_BUCKET).createSignedUrl(data.avatar_path, 3600);
    return signed.error ? null : signed.data?.signedUrl || null;
  };
  // Zdjęcie w nagłówku (awatar obok dzwonka): wczytywane raz po zalogowaniu.
  currentAccountUser().then(user => user ? loadAvatarUrl(user.id) : null).then(url => {
    if (url) document.dispatchEvent(new CustomEvent("hs-profile-avatar", { detail: { url } }));
  }).catch(() => {});
  mountAccountUI({
    faceSettings: CAN_MANAGE_CAMERA,
    openSettings: () => {
      const route = new CustomEvent("hs-open-program-settings", { cancelable: true });
      if (document.dispatchEvent(route)) setWorkspace("settings");
    },
    avatar: usesNeonAccounts ? null : {
      load: async userId => { await sameAccount(userId); return loadAvatarUrl(userId); },
      save: async (blob, userId) => {
        await sameAccount(userId);
        const path = `${userId}/avatar`;
        const upload = await accountClient.storage.from(AVATAR_BUCKET).upload(path, blob, { upsert: true, contentType: blob.type, cacheControl: "60" });
        if (upload.error) throw new Error(missingSetup(upload.error) ? "Zapis zdjęć pojawi się po aktualizacji bazy danych konta." : "Nie udało się wysłać zdjęcia. Sprawdź połączenie i spróbuj ponownie.");
        const { error } = await accountClient.from("user_profiles").update({ avatar_path: path, updated_at: new Date().toISOString() }).eq("user_id", userId);
        if (error) throw new Error(missingSetup(error) ? "Zapis zdjęć pojawi się po aktualizacji bazy danych konta." : "Zdjęcie wysłano, ale nie potwierdzono zapisu w profilu.");
        return loadAvatarUrl(userId);
      },
      remove: async userId => {
        await sameAccount(userId);
        const { error } = await accountClient.from("user_profiles").update({ avatar_path: null, updated_at: new Date().toISOString() }).eq("user_id", userId);
        if (error) throw new Error("Nie potwierdzono usunięcia zdjęcia.");
        await accountClient.storage.from(AVATAR_BUCKET).remove([`${userId}/avatar`]);
      }
    },
    loadActivity: usesNeonAccounts ? null : async userId => {
      await sameAccount(userId);
      const since = new Date(Date.now() - 30 * 864e5).toISOString();
      const [list, count, security] = await Promise.all([
        accountClient.from("hs_sign_in_events").select("created_at,user_agent").eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
        accountClient.from("hs_sign_in_events").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since),
        accountClient.from("user_security").select("failed_attempts").eq("user_id", userId).maybeSingle()
      ]);
      if (list.error || count.error) { const error = list.error || count.error; throw missingSetup(error) ? Object.assign(new Error("missing"), { code: "missing" }) : error; }
      return { events: list.data || [], count30: count.count || 0, failedPin: Number(security.data?.failed_attempts) || 0 };
    },
    requestReset: async expectedUserId => {
      const user = await currentAccountUser();
      if (!user || user.id !== expectedUserId) throw new Error("Sesja konta zmieniła się. Otwórz profil ponownie.");
      await requestPasswordReset(user.email);
    },
    changePin: changeCurrentPin,
    loadProfile: async () => {
      const user = await currentAccountUser();
      if (!user) throw new Error("Sesja wygasła");
      const { data, error } = await accountClient.from("user_profiles")
        .select("first_name,last_name,phone,address_line,postal_code").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      return { user, profile: data };
    },
    saveProfile: async (values, expectedUserId) => {
      const user = await currentAccountUser();
      if (!user || user.id !== expectedUserId) throw new Error("Sesja konta zmieniła się. Otwórz profil ponownie.");
      const { data, error } = await accountClient.from("user_profiles")
        .update({ ...values, display_name: `${values.first_name} ${values.last_name}`.slice(0,80), updated_at: new Date().toISOString() })
        .eq("user_id", user.id).select("first_name,last_name,phone,address_line,postal_code").single();
      if (error || !data) throw error || new Error("Nie potwierdzono zapisu.");
      return { user, profile: data };
    },
    logout: async () => {
      const wasLive = sender.live;
      try {
        if (wasLive) await archive.prepareUpdate();
        const { error } = await accountClient.auth.signOut({ scope: "local" });
        if (error) throw error;
      } catch (error) { if (wasLive) await archive.abortUpdate(); throw error; }
      sender.stop(); viewer.stop(); lock(); ACCESS_KEY = null;
      sessionStorage.removeItem("hs-device-entry-v1");
      rememberSignedOutAccount(panelAccount);
      location.replace(accountLoginUrl(location.href, usesNeonAccounts ? "neon" : "supabase"));
    },
    onError: toastMsg,
  });
  showPlaceholder("Przygotowuję podgląd kamery…");
  try {
    CHANNEL = await channelFor(ACCESS_KEY);
    if (prefs.role === "send") showSender();
    else {
      showViewer();
      if (OWNER_PANEL && !MOBILE_OWNER_APP) toastMsg("Panel właściciela: sterujesz komputerem-kamerą po wpisaniu PIN-u. Link odbiorcy nadal daje tylko podgląd.");
    }
    window.__HOME_SECURITY_CAMERA_OWNER__=panelAccount?.id||null;
    document.dispatchEvent(new CustomEvent('hs-panel-ready',{detail:{ownerId:panelAccount?.id}}));
    if(new URLSearchParams(location.search).get('section')==='recordings'||new URLSearchParams(location.search).get('wroc')==='nagrania')document.dispatchEvent(new Event('hs-open-recordings'));
  } catch (error) {
    const detail = errText(error);
    showPlaceholder("Panel jest otwarty, ale nie udało się przygotować połączenia z kamerą. Otwórz Diagnostykę albo uruchom ponownie aplikację.");
    setStatus(`Błąd przygotowania panelu: ${detail}`);
    renderDiag({ cam: "", camLive: false, w: 0, h: 0, fps: 0, mic: "", micOn: false, recording: false, lastFile: "", quality: "", mode: "", viewers: 0, version: VERSION, camError: detail, light: 0, webrtc: webRtcDiagnostics.snapshot() }, [diagRow(false, "Panel nie nawiązał jeszcze połączenia z usługą transmisji.")]);
  }
}


