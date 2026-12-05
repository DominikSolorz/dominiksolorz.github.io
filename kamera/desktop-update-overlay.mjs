// Display only. The Windows host owns confirmation, download, verification and restart.
const ACTIVE = new Set(["downloading","verifying","preparing","installing"]);
const PHASE = {
  checking:"Sprawdzam dostępność aktualizacji",
  downloading:"Pobieranie aktualizacji",
  verifying:"Sprawdzanie pakietu",
  preparing:"Zapisywanie bieżącego nagrania",
  installing:"Instalowanie i ponowne uruchamianie",
  staged:"Pakiet jest gotowy",
  error:"Aktualizacja nie została ukończona",
  current:"Masz aktualną wersję",
  available:"Dostępna aktualizacja",
};
export function updateTargetVersion(value) {
  return typeof value === "string" && /^\d{1,5}(\.\d{1,5}){2,3}$/.test(value) ? value : "";
}
export function updateClock(milliseconds) {
  const seconds=Math.max(0,Math.floor(milliseconds/1000));
  return `${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")}`;
}
const formatMB = new Intl.NumberFormat("pl-PL", {maximumFractionDigits:1});
function toMB(bytes){return formatMB.format(bytes/1_000_000);}
function validBytes(bytes){return Number.isSafeInteger(bytes)&&bytes>=0;}
const clockMarkup = () => `<div class="desktopUpdateSpinner" aria-hidden="true"><svg class="desktopUpdateClock" viewBox="0 0 128 128">
        <circle cx="64" cy="64" r="57" pathLength="60"/>
        <path d="M64 3v8 M125 64h-8 M64 125v-8 M3 64h8"/>
        <path class="desktopUpdateClockHand" d="M64 14V4"/>
      </svg><img src="assets/hs-logo.webp" width="72" height="72" alt=""></div>`;
const ACCESS_CLOCK_TEXT = {
  pin: ["Logowanie", "Sprawdzamy PIN…"],
  signup: ["Rejestracja", "Proszę czekać, tworzymy konto…"],
  confirm: ["Rejestracja", "Potwierdzamy rejestrację…"],
  profile: ["Dziękujemy za rejestrację", "Proszę czekać, aktualizujemy profil…"],
  profileUpdate: ["Aktualizujemy profil", "Proszę czekać, zapisujemy zmiany…"],
  confirmed: ["Dziękujemy za rejestrację", "Proszę czekać, przygotowujemy profil…"],
};

export function beginDesktopAccessClock(kind) {
  const copy = ACCESS_CLOCK_TEXT[kind];
  if (!copy || document.documentElement.dataset.clientRuntime !== "windows") {
    return {finish(){}, profile(){}, panel(){}};
  }
  const overlay = document.createElement("dialog");
  overlay.className = "desktopUpdateOverlay desktopAccessClock";
  overlay.setAttribute("aria-label", copy[0]);
  overlay.innerHTML = `
    <div class="desktopUpdateHero">
      ${clockMarkup()}
      <div role="status" aria-live="polite"><strong></strong><p></p></div>
    </div>
    <div class="desktopUpdateBottom"><progress aria-label="Trwa przetwarzanie"></progress></div>`;
  const title = overlay.querySelector("strong"), phase = overlay.querySelector("p");
  [title.textContent, phase.textContent] = copy;
  const hand = overlay.querySelector(".desktopUpdateClockHand");
  const started = performance.now();
  let deadline, ticker, watch;
  function finish() {
    clearTimeout(deadline);
    clearInterval(ticker);
    watch?.disconnect();
    window.removeEventListener("pagehide", finish);
    if (overlay.open) overlay.close();
    overlay.remove();
  }
  // An access animation cannot retain the modal indefinitely after a stalled request.
  deadline = setTimeout(finish, 30_000);
  window.addEventListener("pagehide", finish, {once:true});
  overlay.addEventListener("cancel", event => { event.preventDefault(); finish(); });
  document.body.append(overlay);
  try { overlay.showModal(); } catch { finish(); }
  if (overlay.open) {
    ticker = setInterval(() => hand.style.setProperty("--clock-angle",
      `${Math.floor((performance.now() - started)/1000)*6}deg`), 1000);
  }
  return {finish,
    profile() { [title.textContent, phase.textContent] = ACCESS_CLOCK_TEXT.confirmed; overlay.setAttribute("aria-label", title.textContent); },
    panel() {
      phase.textContent = "Otwieramy panel HOME SECURITY…";
      const app = document.getElementById("app");
      if (!overlay.open || !app?.hidden) return finish();
      watch = new MutationObserver(() => { if (!app.hidden) finish(); });
      watch.observe(app, {attributes:true, attributeFilter:["hidden"]});
    },
  };
}

export function mountDesktopUpdateOverlay({progress}) {
  const overlay=document.createElement("dialog");
  overlay.className="desktopUpdateOverlay";
  overlay.hidden=true;
  overlay.setAttribute("aria-label","Aktualizacja HOME SECURITY");
  overlay.innerHTML=`
    <div class="desktopUpdateHero">
      ${clockMarkup()}
      <div role="status" aria-live="polite"><strong></strong><p></p></div>
      <button type="button" class="desktopUpdateDismiss" hidden>Zamknij</button>
    </div>
    <div class="desktopUpdateBottom">
      <div class="desktopUpdateMetrics"><div class="desktopUpdateTime" aria-hidden="true"><small>Czas od rozpoczęcia</small><time></time></div>
        <div class="desktopUpdatePercent" aria-hidden="true"><small>Postęp pobierania</small><span></span></div>
        <div class="desktopUpdateSize"><small>Rozmiar pobierania</small><span></span></div>
        <div class="desktopUpdateEta"><small>Do końca pobierania</small><span></span></div>
      </div>
    </div>`;
  const title=overlay.querySelector("strong"), phase=overlay.querySelector("p");
  const elapsed=overlay.querySelector("time"), percentReadout=overlay.querySelector(".desktopUpdateMetrics span");
  const size=overlay.querySelector(".desktopUpdateSize span"), eta=overlay.querySelector(".desktopUpdateEta span");
  const hand=overlay.querySelector(".desktopUpdateClockHand");
  const dismiss=overlay.querySelector(".desktopUpdateDismiss");
  progress.setAttribute("aria-label","Postęp aktualizacji");
  overlay.querySelector(".desktopUpdateBottom").prepend(progress);
  document.body.append(overlay);
  let started=null, timer=0, version="", wasBusy=false;
  let transfer=null;
  function sampleTransfer(state,now){
    const {receivedBytes:bytes,totalBytes:total}=state;
    if(state.status!=="downloading"||!validBytes(bytes)){transfer=null;return;}
    const size=validBytes(total)&&total>0&&bytes<=total?total:null;
    if(!transfer||transfer.size!==size||bytes<transfer.bytes||now-transfer.last>=4000){
      transfer={bytes,size,startBytes:bytes,start:now,last:now};
    } else if(bytes>transfer.bytes){
      transfer.bytes=bytes;
      transfer.last=now;
    }
  }
  const showText=(node,text)=>{if(node.textContent!==text) node.textContent=text;};
  function tick() {
    const now=performance.now();
    const ms=started===null?0:now-started;
    const t=transfer;
    const label=t?(t.size===null?`${toMB(t.bytes)} MB pobrano`:`${toMB(t.bytes)} / ${toMB(t.size)} MB`):"";
    showText(size,label);
    size.parentElement.hidden=!label;
    const sampleMs=t?t.last-t.start:0;
    const sampleBytes=t?t.bytes-t.startBytes:0;
    let estimate="";
    if(t&&t.size!==null&&t.bytes<t.size&&now-t.last<4000&&sampleMs>=1500&&sampleBytes>0){
      const seconds=Math.max(1,Math.ceil((t.size-t.bytes)*sampleMs/sampleBytes/1000));
      estimate=seconds<60?`ok. ${seconds} s`:`ok. ${Math.ceil(seconds/60)} min`;
    }
    showText(eta,estimate);
    eta.parentElement.hidden=!estimate;
    showText(elapsed,started===null?"":updateClock(ms));
    hand.style.setProperty("--clock-angle",`${Math.floor(ms/1000)*6}deg`);
  }
  function clearTimer(){clearInterval(timer);timer=0;}
  function hide() {
    if(overlay.open)overlay.close();
    overlay.hidden=true;progress.hidden=true;clearTimer();started=null;
    wasBusy=false;version="";transfer=null;
  }
  dismiss.addEventListener("click",hide);
  overlay.addEventListener("cancel", event=>{
    event.preventDefault();
    if(overlay.dataset.busy!=="true")hide();
  });
  window.addEventListener("pagehide",hide,{once:true});
  return {hide, receive(state,{manual=false}={}) {
    const status=state.status;
    const inProgress=ACTIVE.has(status);
    if(!inProgress&&!manual&&!(wasBusy&&["error","staged"].includes(status))){
      if(["current","none","available"].includes(status))hide();
      return;
    }
    const announced=updateTargetVersion(state.version);
    if(announced) version=announced;
    if(inProgress) {
      wasBusy=true;
      started??=performance.now();
      if(!timer)timer=setInterval(tick,1000);
    } else clearTimer();
    overlay.hidden=false;
    if(!overlay.open)overlay.showModal();
    overlay.dataset.busy=String(inProgress||status==="checking");
    const showVersion=version&&(inProgress||["available","staged","error"].includes(status));
    showText(title,showVersion?(inProgress?`Aktualizujemy do wersji ${version}`:`Aktualizacja do wersji ${version}`):"Aktualizacja HOME SECURITY");
    sampleTransfer(state,performance.now());
    const detail=typeof state.message==="string"&&(status!=="downloading"||!validBytes(state.receivedBytes))?state.message:"";
    showText(phase,detail||PHASE[status]||"Sprawdzanie aktualizacji");
    const pct=status==="downloading"&&Number.isFinite(state.percent)?Math.round(Math.max(0,Math.min(100,state.percent))):null;
    progress.hidden=!inProgress; if(pct===null)progress.removeAttribute("value");else progress.value=pct;
    showText(percentReadout,pct===null?"":`${pct}%`);
    percentReadout.parentElement.hidden=pct===null;
    elapsed.parentElement.hidden=started===null;
    tick();
    dismiss.hidden=inProgress||status==="checking";
  }};
}
