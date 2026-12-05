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
export function mountDesktopUpdateOverlay({stage, progress}) {
  const overlay=document.createElement("aside");
  overlay.className="desktopUpdateOverlay";
  overlay.hidden=true;
  overlay.setAttribute("aria-label","Aktualizacja HOME SECURITY");
  overlay.innerHTML=`
    <div class="desktopUpdateSpinner" aria-hidden="true"><img src="assets/hs-logo.webp" width="46" height="46" alt=""></div>
    <div role="status" aria-live="polite"><strong></strong><p></p></div>
    <div class="desktopUpdateMetrics"><time aria-hidden="true"></time><span aria-hidden="true"></span></div>
    <button type="button" class="desktopUpdateDismiss" hidden>Zamknij</button>`;
  const title=overlay.querySelector("strong"), phase=overlay.querySelector("p");
  const elapsed=overlay.querySelector("time"), percentReadout=overlay.querySelector(".desktopUpdateMetrics span");
  const dismiss=overlay.querySelector(".desktopUpdateDismiss");
  progress.setAttribute("aria-label","Postęp pobierania aktualizacji");
  overlay.querySelector(".desktopUpdateMetrics").before(progress);
  document.body.append(overlay);
  let started=null, timer=0, version="", wasBusy=false;
  const showText=(node,text)=>{if(node.textContent!==text) node.textContent=text;};
  function position() {
    if(overlay.hidden)return;
    const rect=stage?.getBoundingClientRect();
    const left=Math.max(0,rect?.left??0), top=Math.max(0,rect?.top??0);
    const right=Math.min(innerWidth,rect?.right??innerWidth), bottom=Math.min(innerHeight,rect?.bottom??innerHeight);
    const visibleArea=right-left>=280&&bottom-top>=210;
    overlay.style.left=`${visibleArea?(left+right)/2:innerWidth/2}px`;
    overlay.style.top=`${visibleArea?(top+bottom)/2:innerHeight/2}px`;
  }
  function tick() {
    showText(elapsed,started===null?"":`Czas: ${updateClock(performance.now()-started)}`);
  }
  function clearTimer(){clearInterval(timer);timer=0;}
  function hide() {
    overlay.hidden=true;progress.hidden=true;clearTimer();started=null;
    wasBusy=false;version="";
  }
  const reparent=()=>{
    const parent=document.fullscreenElement??document.body; if(overlay.parentElement!==parent)parent.append(overlay);
    position();
  };
  dismiss.addEventListener("click",hide);
  window.addEventListener("resize",position);
  window.addEventListener("scroll",position,{capture:true,passive:true});
  document.addEventListener("fullscreenchange",reparent);
  window.addEventListener("pagehide",()=>{
    hide();
    window.removeEventListener("resize",position);
    window.removeEventListener("scroll",position,true);
    document.removeEventListener("fullscreenchange",reparent);
  },{once:true});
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
    overlay.dataset.busy=String(inProgress||status==="checking");
    const showVersion=version&&(inProgress||["available","staged","error"].includes(status));
    showText(title,showVersion?(inProgress?`Aktualizujemy do wersji ${version}`:`Aktualizacja do wersji ${version}`):"Aktualizacja HOME SECURITY");
    const detail=inProgress&&status==="downloading" ? "" : (typeof state.message==="string"?state.message:"");
    showText(phase,detail||PHASE[status]||"Sprawdzanie aktualizacji");
    const pct=status==="downloading"&&Number.isFinite(state.percent)?Math.round(Math.max(0,Math.min(100,state.percent))):null;
    progress.hidden=status!=="downloading"; if(pct===null)progress.removeAttribute("value");else progress.value=pct;
    showText(percentReadout,pct===null?"":`${pct}%`);
    tick();
    dismiss.hidden=inProgress||status==="checking";
    reparent();
  }};
}
