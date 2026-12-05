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
export function mountDesktopUpdateOverlay({progress}) {
  const overlay=document.createElement("dialog");
  overlay.className="desktopUpdateOverlay";
  overlay.hidden=true;
  overlay.setAttribute("aria-label","Aktualizacja HOME SECURITY");
  overlay.innerHTML=`
    <div class="desktopUpdateHero">
      <div class="desktopUpdateSpinner" aria-hidden="true"><img src="assets/hs-logo.webp" width="92" height="92" alt=""></div>
      <div role="status" aria-live="polite"><strong></strong><p></p></div>
      <button type="button" class="desktopUpdateDismiss" hidden>Zamknij</button>
    </div>
    <div class="desktopUpdateBottom">
      <div class="desktopUpdateMetrics"><time aria-hidden="true"></time><span aria-hidden="true"></span></div>
    </div>`;
  const title=overlay.querySelector("strong"), phase=overlay.querySelector("p");
  const elapsed=overlay.querySelector("time"), percentReadout=overlay.querySelector(".desktopUpdateMetrics span");
  const dismiss=overlay.querySelector(".desktopUpdateDismiss");
  progress.setAttribute("aria-label","Postęp aktualizacji");
  overlay.querySelector(".desktopUpdateBottom").prepend(progress);
  document.body.append(overlay);
  let started=null, timer=0, version="", wasBusy=false;
  const showText=(node,text)=>{if(node.textContent!==text) node.textContent=text;};
  function tick() {
    showText(elapsed,started===null?"":`Czas: ${updateClock(performance.now()-started)}`);
  }
  function clearTimer(){clearInterval(timer);timer=0;}
  function hide() {
    if(overlay.open)overlay.close();
    overlay.hidden=true;progress.hidden=true;clearTimer();started=null;
    wasBusy=false;version="";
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
    const detail=inProgress&&status==="downloading" ? "" : (typeof state.message==="string"?state.message:"");
    showText(phase,detail||PHASE[status]||"Sprawdzanie aktualizacji");
    const pct=status==="downloading"&&Number.isFinite(state.percent)?Math.round(Math.max(0,Math.min(100,state.percent))):null;
    progress.hidden=!inProgress; if(pct===null)progress.removeAttribute("value");else progress.value=pct;
    showText(percentReadout,pct===null?"":`${pct}%`);
    tick();
    dismiss.hidden=inProgress||status==="checking";
  }};
}
