import {detailLabel,archiveListMessage} from "./mobile-detail-language.mjs?v=1";
import {toolLabel,archiveLabels} from "./mobile-tools-language.mjs?v=1";
// Podgląd jak w rejestratorze (DVR) na telefonie: pod obrazem na żywo pasek czasu dnia z nagraniami z Google Drive
// (plus pliki, które komputer-kamera jeszcze wysyła),
// znaczniki ruchu 🏃 i dźwięku 🔊, szare przerwy (kamera nie nagrywała), przewijanie, „● NA ŻYWO”
// i biblioteka z przyciskami Udostępnij / Pobierz / ☁️ Wyślij na Google Drive.
// Pliki pobierane są z komputera przez kanał danych WebRTC (recproto.js) — działa też na internecie komórkowym.
import { fixMp4Duration } from "./mp4fix.js?v=3";
import {validThumbnail,captureEventFrame} from "./workspace-panels.mjs?v=7";
import {localDayRange,previousLocalDay} from './recording-time.mjs?v=1';
import {confirmRecordingDeletion} from './recording-actions.mjs?v=2';
import {archiveEmptyText,archiveCalendarHint} from './recording-view-state.mjs?v=2';
import {localPlaybackTimestamp,completedRecordingAt,nextCompletedRecording,seekLocalPlayback} from './core/dvr-navigation.mjs?v=1';
const pad = n => String(n).padStart(2, "0");
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const hms = t => { const d = new Date(t); return `${hm(t)}:${pad(d.getSeconds())}`; };
const mb = n => n>=1073741824?`${(n/1073741824).toFixed(2)} GB`:`${(n / 1048576).toFixed(1)} MB`;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k !== null && k !== undefined && k !== "")); return e; };
const DAY_MS = 86400000;

const nameTime = n => { const m = /(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})/.exec(n || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : 0; };
const SEG_MS = 600000;

export function mountDvr({ client, drive, allowUpload = true, removeRecording=null, canRemove=()=>false, root, listRoot = null, stage: liveStage, toast, onState = () => {} }) {
  const isMobile=()=>document.documentElement?.classList?.contains('mobileOwnerMode');
  const mobileLocale=()=>isMobile()?document.documentElement.dataset.hsMobileLanguage||'pl':'pl';
  const label=key=>toolLabel(mobileLocale(),key);
  // Only bind authored text to existing nodes. Switching language must not
  // rebuild the list, move focus, read files, or change the current playback.
  const detailBindings=new WeakMap();
  function paintDetail(node){
    for(const [attribute,key,fallback,values] of detailBindings.get(node)||[]){
      const value=isMobile()?detailLabel(mobileLocale(),key,values):fallback;
      if(attribute)node.setAttribute(attribute,value);else node.textContent=value;
    }
    if(isMobile())node.lang=mobileLocale();
  }
  function bindDetail(node,...bindings){
    detailBindings.set(node,bindings);
    node.classList.add('dvrLocalized');
    paintDetail(node);
    return node;
  }
  const emptyList=()=>bindDetail(el("p",{className:"muted small"}),[null,archiveListMessage(archiveReadState),archiveEmptyText(archiveReadState)]);
  // Odtwarzacz ma własny kontener. Nigdy nie przenosi i nie modyfikuje liveVideo.
  const stage = el("div", { className: "stage archivePlaybackStage", hidden: true });
  root.before(stage);
  const playback = el("video", { className: "playback", playsInline: true, controls: true, hidden: true });
  playback.setAttribute("playsinline", "");
  // Nagrania z Google Drive odtwarza odtwarzacz Google (zalogowane konto właściciela).
  const frame = el("iframe", { className: "playback", hidden: true, allow: "autoplay; fullscreen", allowFullscreen: true });
  stage.append(playback, frame);
  const progressBadge = el("div", { className: "badge dvrBadge", hidden: true });
  stage.append(progressBadge);
  const setBadgeText=value=>{detailBindings.delete(progressBadge);progressBadge.classList.remove("dvrLocalized");progressBadge.removeAttribute("lang");progressBadge.textContent=value;};
  const latestButton=el('button',{className:'archivePlayLatest',type:'button',textContent:'Odtwórz ostatnie nagranie',hidden:true,onclick:()=>{const latest=files.filter(f=>!f.recording).at(-1);if(latest){latestButton.hidden=true;cursor=latest.start;play(latest,0,true);}}});
  stage.append(latestButton);

  let day = dayKey(new Date()), files = [], now = Date.now(), zoom = "day", cursor = null, playing = null, refreshTimer = null;
  const cache = new Map(); // nazwa → Blob (ostatnie 3 pliki)
  const downloads = new Map();
  let downloadQueue = Promise.resolve(), playRevision = 0, embedded = false, desktopArchive = false;
  const thumbnails = new Map(); // bounded decoded frames; no background video downloads
  let archiveReadState={connected:false};
  let archiveModal = null, returnFocus = null, restoreStage = null, restoreDvr = null, restoreList = null, restoreStorage = null;

  // Prawy klik na obrazie otwiera pełne archiwum. To te same działające elementy,
  // więc w oknie jest prawdziwy obraz kamery/odtwarzacz i prawdziwy pasek doby.
  function openArchive() {
    if (archiveModal) return Promise.resolve();
    returnFocus = document.activeElement;
    restoreStage = document.createComment("kamera-stage");
    restoreDvr = document.createComment("kamera-dvr");
    stage.before(restoreStage); root.before(restoreDvr);
    if (listRoot) { restoreList = document.createComment("kamera-dvr-list"); listRoot.before(restoreList); }
    desktopArchive = document.documentElement.classList.contains("desktopMode");
    const isWindows = document.documentElement.dataset.clientRuntime==="windows";
    const closeBtn = el("button", { className: "archiveClose", type: "button", textContent: isWindows ? "‹ Wróć" : "● Wróć na żywo", onclick: () => closeArchive() });
    const hint = el("p", { className: "archiveHint", textContent: desktopArchive
      ? "Wybierz dzień, a potem nagranie. Przeglądanie archiwum nie zmienia stanu zapisu."
      : "Wybierz dzień i nagranie. Kolorowe odcinki na osi czasu oznaczają dostępny zapis. Kamera i nagrywanie działają niezależnie od tego widoku." });
    const body = el("div", { className: "archiveModalBody" });
    body.append(stage, root);
    if (listRoot) body.append(listRoot);
    const workspace = el("div", { className: "archiveWorkspace" }, body);
    const storage = document.getElementById("archiveStoragePanel");
    if (desktopArchive && storage) {
      restoreStorage = document.createComment("archive-storage-home"); storage.before(restoreStorage);
      const tools = el("details", { className: "archiveStorageSidebar", ariaLabel: "Zarządzanie folderem nagrań" }, el("summary",{textContent:"Folder i miejsce zapisu"}),storage);
      workspace.append(tools);
    }
    archiveModal = el("section", { className: "archiveModal", role: "dialog", ariaModal: "true", ariaLabel: "Archiwum nagrań kamery" },
      el("header", { className: "archiveModalHead" }, el("div", {}, el("h2", { textContent: "Nagrania" }), hint), closeBtn), workspace);
    archiveModal.classList.toggle("archiveDesktopDvr",desktopArchive);
    document.body.append(archiveModal); document.body.classList.add("archiveOpen"); closeBtn.focus();
    if(desktopArchive){
      selectedArchiveDay = null;
      setEmbedded(true);
      latestButton.className="dvrBtn archiveLatestInFilter";
      latestButton.textContent="Ostatnie nagranie z tego dnia";
      compactFilter.append(latestButton,desktopArchiveRefresh);
      stage.hidden = !playing;
      return refresh();
    }
    stage.hidden = false;
    progressBadge.hidden = false; setBadgeText("Wybierz nagranie lub dzień. Otwarcie archiwum nie zmienia stanu kamery ani zapisu.");
    return refresh().then(() => {
      const latest = files.filter(f => !f.recording).at(-1);
      if (latest) {latestButton.hidden=false;progressBadge.hidden=false;setBadgeText('Archiwum gotowe. Wybierz nagranie — plik zostanie wczytany dopiero po naciśnięciu odtwarzania.');}
      else { progressBadge.hidden = false; setBadgeText("Brak zamkniętych nagrań z wybranego dnia. Wybierz inny dzień."); }
    });
  }
  function closeArchive() {
    if (!archiveModal) return;
    if(desktopArchive){
      setEmbedded(false);
      desktopArchive=false;
      latestButton.className="archivePlayLatest";
      latestButton.textContent="Odtwórz ostatnie nagranie";
      stage.append(latestButton);
      desktopArchiveRefresh.remove();
    }else goLive();
    progressBadge.hidden = true; latestButton.hidden=true;stage.hidden = true;
    restoreStage.replaceWith(stage); restoreDvr.replaceWith(root);
    if (listRoot && restoreList) restoreList.replaceWith(listRoot);
    if (restoreStorage) { restoreStorage.replaceWith(document.getElementById("archiveStoragePanel")); restoreStorage = null; }
    archiveModal.remove(); archiveModal = null; restoreStage = restoreDvr = restoreList = null;
    document.body.classList.remove("archiveOpen");
    document.dispatchEvent(new Event("hs-recordings-closed"));
    if(returnFocus?.isConnected && returnFocus.getClientRects().length)returnFocus.focus({preventScroll:true});
    returnFocus=null;
  }
  liveStage.addEventListener("contextmenu", e => {
    if (e.target.closest("#zoomBar, #startHere")) return;
    e.preventDefault(); openArchive();
  });
  document.addEventListener("keydown", e => {
    if(e.key==="Escape"){
      if(fullDialog.open){e.preventDefault();e.stopPropagation();closeClipFullscreen();}
      else if(archiveModal){e.preventDefault();e.stopPropagation();closeArchive();}
      return;
    }
    const modal=fullDialog.open?fullDialog:archiveModal;
    if(!desktopArchive || !modal || !modal.contains(document.activeElement))return;
    if(e.key==="Tab" && !fullDialog.open){
      const focusable=[...modal.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],summary')]
        .filter(el=>el.tabIndex>=0 && el.getClientRects().length);
      const target=e.shiftKey?focusable.at(-1):focusable[0];
      const edge=e.shiftKey?focusable[0]:focusable.at(-1);
      if(target && document.activeElement===edge){e.preventDefault();target.focus();}
      return;
    }
    if(clipControls.hidden || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
       e.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    if(e.key==="ArrowLeft")scrubTo(playback.currentTime-1);
    else if(e.key==="ArrowRight")scrubTo(playback.currentTime+1);
    else if(e.key.toLowerCase()==="k")clipToggle.click();
    else if(e.key.toLowerCase()==="f")fullDialog.open?closeClipFullscreen():openClipFullscreen();
    else return;
    e.preventDefault();e.stopPropagation();
  });
  document.addEventListener("hs-open-recordings", openArchive);
  document.addEventListener("hs-close-recordings",closeArchive);
  // „Co było przed chwilą”: otwiera archiwum od wskazanej chwili. Tylko zapisane,
  // zamknięte pliki — bieżący fragment jest dostępny dopiero po jego zamknięciu.
  async function openAt(at){
    if(!Number.isFinite(at))return;
    await openArchive();
    const targetDay=dayKey(new Date(at));
    if(targetDay!==day)await setDay(targetDay,true);
    if(!archiveModal)return;
    if(desktopArchive){
      selectedArchiveDay=targetDay;
      paintDayCards();drawLib();
    }
    cursor=at;draw();
    const f=fileAt(at);
    if(desktopArchive)stage.hidden=false;
    if(f&&!f.recording){latestButton.hidden=true;await play(f,at-f.start);return;}
    progressBadge.hidden=false;
    setBadgeText(f?.recording
      ?`Fragment z ${hms(at)} jest jeszcze zapisywany na komputerze. Będzie do obejrzenia po zamknięciu pliku. Możesz odtworzyć ostatnie gotowe nagranie.`
      :`Brak nagrania z ${hms(at)}. Wybierz inny zapis z listy albo inną datę.`);
    latestButton.hidden=!files.some(x=>!x.recording);
  }
  document.addEventListener("hs-open-recordings-at",e=>{void openAt(Number(e.detail?.at));});
  const rewindBar=document.getElementById("liveRewind");
  if(rewindBar){
    rewindBar.hidden=false;
    rewindBar.addEventListener("click",e=>{const b=e.target.closest("[data-rewind-minutes]");if(!b)return;e.stopPropagation();void openAt(Date.now()-Number(b.dataset.rewindMinutes)*60000);});
    rewindBar.addEventListener("dblclick",e=>e.stopPropagation());
  }

  // ----- układ -----
  const dateInput = el("input", { type: "date", className: "dvrDate", value: day, onchange: () => embedded?selectArchiveDay(dateInput.value):setDay(dateInput.value) });
  const savedDay = el("select",{className:"dvrSavedDays",ariaLabel:"Dni z zapisanymi nagraniami",
    onchange:()=>{if(savedDay.value) void selectArchiveDay(savedDay.value);}});
  const savedDayRow = el("label",{className:"dvrSavedDayRow",hidden:true},"Dni z nagraniami",savedDay);
  const dayCards=el("section",{className:"dvrDayCards","ariaLabel":"Archiwum według dat",hidden:true});
  const dayCardStatus=el("p",{className:"dvrDayCardStatus",role:"status"});
  const dayCardList=el("div",{className:"dvrDayCardList"});
  const dayCardNext=el("p",{className:"dvrDayNext",hidden:true});
  const dayCardNextCopy=el("span");
  const dayCardHelp=el("a",{textContent:"Instrukcja nagrań",href:"instrukcja.html#archiwum"});
  dayCardNext.append(dayCardNextCopy,dayCardHelp);
  const dayCardsTitle=el("h2",{textContent:label("archive")});
  dayCards.append(dayCardsTitle,dayCardStatus,dayCardNext,dayCardList);
  let selectedArchiveDay=null, availableArchiveDays=[];
  let lastDaysCheck = 0, daysPending = false, daysFailed = false;
  function paintCalendarLocale(){
    const hint=archiveLabels(mobileLocale(),archiveCalendarHint({connected:client.connected,loading:daysPending,readFailed:daysFailed,count:availableArchiveDays.length}));
    dayCards.lang=mobileLocale();
    dayCards.setAttribute("aria-label",label("byDate"));
    dayCardsTitle.textContent=label("archive");dayCardHelp.textContent=label("archiveHelp");
    dayCards.dataset.state=hint.kind;
    if(dayCardStatus.textContent!==hint.text)dayCardStatus.textContent=hint.text;
    dayCardNext.hidden=!hint.next;
    if(hint.next){
      dayCardNextCopy.textContent=hint.next;
      dayCardHelp.href=hint.href;
    }
  }
  function paintDayCards(){
    dayCards.hidden=!embedded;
    if(!embedded)return;
    const groups=new Map();
    for(const entry of availableArchiveDays){
      const month=entry.day.slice(0,7);
      if(!groups.has(month))groups.set(month,[]);
      groups.get(month).push(entry);
    }
    const monthLabel=new Intl.DateTimeFormat(mobileLocale(),{month:"long",year:"numeric",timeZone:"UTC"});
    paintCalendarLocale();
    dayCardList.replaceChildren(...Array.from(groups).map(([month,items])=>el("section",{className:"dvrDayMonth"},
      el("h3",{textContent:monthLabel.format(new Date(month+"-01T12:00:00Z"))}),
      el("div",{className:"dvrDayGrid"},...items.map(({day:d,count})=>{
        const date=d.split("-").reverse().join(".");
        return el("button",{type:"button",className:"dvrDayTile",ariaLabel:`Nagrania z ${date}`,ariaPressed:String(selectedArchiveDay===d),
          onclick:()=>void selectArchiveDay(d)},el("strong",{textContent:date}),el("small",{textContent:`${count} nagr.`}));
      })) )));
  }
  async function selectArchiveDay(d){
    selectedArchiveDay=d;
    if(desktopArchive && listRoot && d!==day)listRoot.hidden=true;
    paintDayCards();
    await setDay(d);
    if(embedded && selectedArchiveDay===d && listRoot && !listRoot.hidden)
      listRoot.scrollIntoView({block:"start",behavior:"smooth"});
  }
  function refreshSavedDays(){
    if(!embedded || !client.connected || typeof client.days!=="function" || daysPending || Date.now()-lastDaysCheck<5*60000)return;
    daysPending = true;daysFailed=false;paintDayCards();
    client.days().then(items=>{
      if(!embedded || !Array.isArray(items))return;
      const available=items.filter(x=>typeof x?.day==="string" && /^\d{4}-\d{2}-\d{2}$/.test(x.day) && x.count>0);
      availableArchiveDays=available
        .filter(x=>Number.isFinite(Date.parse(x.day+"T12:00:00Z"))&&Number.isFinite(x.count))
        .sort((a,b)=>b.day.localeCompare(a.day));
      if(available.length)lastDaysCheck=Date.now();
      savedDay.replaceChildren(el("option",{value:"",textContent:"Wybierz zapisany dzień"}),...available.map(x=>
        el("option",{value:x.day,textContent:`${x.day.split("-").reverse().join(".")} · ${x.count}`})
      ));
      savedDay.value=available.some(x=>x.day===day)?day:"";
      savedDayRow.hidden=!available.length;
    }).catch(()=>{daysFailed=true;}).finally(()=>{daysPending=false;paintDayCards();});
  }
  const liveBtn = el("button", { className: "dvrBtn dvrLive", textContent: "NA ŻYWO", onclick: () => goLive() });
  const zoomBtn = el("button", { className: "dvrBtn", textContent: "🔍 1 h", onclick: () => { zoom = zoom === "day" ? "hour" : "day"; zoomBtn.textContent = zoom === "day" ? "🔍 1 h" : "🔍 24 h"; draw(); } });
  const bar = el("div", { className: "dvrBar" });
  const segsLayer = el("div", { className: "dvrSegs" });
  const evLayer = el("div", { className: "dvrEvents" });
  const cursorEl = el("div", { className: "dvrCursor", hidden: true });
  const nowEl = el("div", { className: "dvrNow" });
  bar.append(segsLayer, evLayer, nowEl, cursorEl);
  const ticks = el("div", { className: "dvrTicks" });
  const posLabel = el("span", { className: "dvrPos" });
  const timeLabel = el("span", { className: "dvrTime muted small" });
  const info = el("p", { className: "muted small dvrInfo" });
  const lib = el("div", { className: "libList" });
  const clipSlider = el("input", { id:"dvrClipSlider", type:"range", min:"0", max:"0", step:"1", value:"0", disabled:true });
  const scrubTime = el("output", { className:"dvrScrubTime" });
  scrubTime.htmlFor = clipSlider.id;
  const scrubCanvas = el("canvas",{width:160,height:90});
  const scrubStamp = el("span",{className:"dvrScrubStamp"});
  const scrubPreview = el("div",{className:"dvrScrubPreview",hidden:true,ariaHidden:"true"},scrubCanvas,scrubStamp);
  const clipFull = el("button",{type:"button",className:"dvrBtn dvrClipFull",textContent:"Pełny ekran",onclick:openClipFullscreen});
  const clipToggle = el("button",{type:"button",className:"dvrBtn dvrClipToggle",ariaLabel:"Odtwórz",textContent:"▶",onclick:()=>{
    if(playback.paused)playback.play().catch(()=>toast("Nie udało się wznowić nagrania."));else playback.pause();
  }});
  const clipMute = el("button",{type:"button",className:"dvrBtn dvrClipMute",ariaLabel:"Wycisz nagranie",textContent:"🔊",onclick:()=>{playback.muted=!playback.muted;}});
  const clipGlyph={play:'<path d="M8 5v14l11-7z" fill="currentColor"/>',pause:'<path d="M9 5v14m6-14v14" stroke-width="2.6"/>',
    sound:'<path d="M9 9 13 5v14l-4-4H5V9zm7 0a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>',
    muted:'<path d="M9 9 13 5v14l-4-4H5V9zm7 1 4 4m0-4-4 4"/>'};
  function showClipGlyph(button,key){
    button.innerHTML=`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${clipGlyph[key]}</svg>`;
  }
  function paintClipButtons(){
    const paused=playback.paused, muted=playback.muted;
    showClipGlyph(clipToggle,paused?"play":"pause");
    clipToggle.setAttribute("aria-label",label(paused?"play":"pause"));
    showClipGlyph(clipMute,muted?"muted":"sound");
    clipMute.setAttribute("aria-label",label(muted?"clipUnmute":"clipMute"));
    clipMute.setAttribute("aria-pressed",String(muted));
  }
  for(const event of ["play","pause","ended","volumechange"])playback.addEventListener(event,paintClipButtons);
  const scrubBack = el("button",{type:"button",className:"dvrBtn dvrStepBack",textContent:"−1 s",ariaLabel:"Cofnij o sekundę",onclick:()=>scrubTo(playback.currentTime-1)});
  const scrubAhead = el("button",{type:"button",className:"dvrBtn dvrStepAhead",textContent:"+1 s",ariaLabel:"Przesuń o sekundę",onclick:()=>scrubTo(playback.currentTime+1)});
  const scrubTrack = el("div",{className:"dvrScrubTrack"},clipSlider,scrubPreview);
  const clipControls = el("div", { className:"dvrClipControls", hidden:true },
    el("div", { className:"dvrClipHeading" }, el("label", { htmlFor:clipSlider.id, className:"dvrSliderLabel", textContent:"Przewiń nagranie" }),clipToggle,clipMute,scrubTime,clipFull),
    el("div", { className:"dvrClipRow" }, scrubBack,scrubTrack,scrubAhead),
    el("small", { textContent:"Przesuń suwak, aby zobaczyć klatkę." }));
  const fullClose = el("button",{type:"button",className:"dvrBtn dvrCloseFull",textContent:"Zamknij pełny ekran",onclick:closeClipFullscreen});
  const fullDialog = el("dialog",{id:"dvrFullscreen",className:"dvrFullscreen",ariaLabel:"Nagranie na pełnym ekranie"},
    el("header",{className:"dvrFullscreenHeader"},el("strong",{textContent:"Nagranie z kamery"}),fullClose));
  let stageHome=null, clipHome=null;
  function openClipFullscreen(){
    if(clipControls.hidden || playback.hidden || fullDialog.open)return;
    const wasPlaying=!playback.paused;
    stageHome=document.createComment("dvr-stage-home");
    clipHome=document.createComment("dvr-scrubber-home");
    stage.before(stageHome); clipControls.before(clipHome);
    fullDialog.append(stage,clipControls);
    document.body.append(fullDialog);
    try { fullDialog.showModal(); }
    catch { closeClipFullscreen(false); return; }
    clipFull.hidden=true;
    fullClose.focus({preventScroll:true});
    if(wasPlaying && playback.paused)playback.play().catch(()=>{});
  }
  function closeClipFullscreen(restoreFocus=true){
    if(!stageHome)return;
    const wasPlaying=!playback.paused;
    if(fullDialog.open)fullDialog.close();
    stageHome.replaceWith(stage); clipHome.replaceWith(clipControls);
    stageHome=clipHome=null;
    fullDialog.remove(); clipFull.hidden=false;
    if(restoreFocus!==false) {
      clipFull.focus({preventScroll:true});
      if(wasPlaying && playback.paused)playback.play().catch(()=>{});
    }
  }
  fullDialog.addEventListener("cancel",event=>{event.preventDefault();closeClipFullscreen();});
  const thumbnailStrip=el("div",{className:"dvrThumbnailStrip",ariaLabel:"Klatki zapisanych nagrań"});
  const jump = sec => el("button", { className: "dvrBtn", textContent: sec < 0 ? `− ${-sec / 60} min` : `+ ${sec / 60} min`, onclick: () => seekTo((cursor ?? now) + sec * 1000) });
  const todayBtn = el("button", { className: "dvrBtn", textContent: "Dziś", onclick: () => setDay(dayKey(new Date())) });
  const yestBtn = el("button", { className: "dvrBtn", textContent: "Wczoraj", onclick: () => setDay(dayKey(previousLocalDay())) });
  const clockInput = el("input", {type:"time",step:1,value:hms(Date.now()),ariaLabel:"Godzina nagrania, z sekundami"});
  const jumpClock = () => {
    try { void seekTo(localPlaybackTimestamp(day,clockInput.value),{snapGaps:false}); }
    catch(error) { toast(error?.message || "Nieprawidłowa godzina nagrania."); }
  };
  const preciseControls=el("div",{className:"dvrGroup dvrPrecisionControls",role:"group",ariaLabel:"Dokładne przeglądanie istniejących nagrań"},
    el("button",{type:"button",className:"dvrBtn",textContent:"5 min temu",onclick:()=>seekTo(Date.now()-5*60000,{snapGaps:false})}),
    el("button",{type:"button",className:"dvrBtn",textContent:"10 min temu",onclick:()=>seekTo(Date.now()-10*60000,{snapGaps:false})}),
    el("button",{type:"button",className:"dvrBtn",textContent:"− 1 s",onclick:()=>seekTo((cursor??Date.now())-1000,{snapGaps:false})}),
    el("button",{type:"button",className:"dvrBtn",textContent:"+ 1 s",onclick:()=>seekTo((cursor??Date.now())+1000,{snapGaps:false})}),
    el("button",{type:"button",className:"dvrBtn",textContent:"− 1 h",onclick:()=>seekTo((cursor??Date.now())-3600000,{snapGaps:false})}),
    el("button",{type:"button",className:"dvrBtn",textContent:"+ 1 h",onclick:()=>seekTo((cursor??Date.now())+3600000,{snapGaps:false})}),
    el("label",{className:"dvrPrecisionClock"},"Godzina: ",clockInput),
    el("button",{type:"button",className:"dvrBtn",textContent:"Pokaż godzinę",onclick:jumpClock}),
    el("button",{type:"button",className:"dvrBtn",textContent:"◀ klatka ≈",onclick:()=>stepFrame(-1)}),
    el("button",{type:"button",className:"dvrBtn",textContent:"klatka ≈ ▶",onclick:()=>stepFrame(1)})
  );
  const precisionNote=el("p",{className:"muted small dvrPrecisionNote",textContent:"Dokładne przewijanie dotyczy zapisanych plików lokalnych. Krok klatki to orientacyjnie 1/25 s, zależnie od kodowania i odtwarzacza. Plik Google Drive może wymagać ręcznego użycia suwaka; bieżący fragment jest dostępny po zamknięciu."});

  root.replaceChildren(
    clipControls,savedDayRow,
    el("div", { className: "dvrTop" },
      el("div", { className: "panelHead" }, el("div", {}, el("h2", { textContent: "Odtwarzacz nagrań (DVR)" }), el("p", { textContent: "Przeglądaj zapisane nagrania z kamery" }))),
      el("div", { className: "dvrCtrls" },
        el("button", { className: "dvrBtn dvrOpenArchive", textContent: "Otwórz odtwarzanie nagrań ↗", onclick: openArchive }),
        el("div", { className: "dvrGroup" }, todayBtn, yestBtn, dateInput),
        el("div", { className: "dvrGroup" }, jump(-300), jump(-60), liveBtn, jump(60), jump(300)))),
    preciseControls, precisionNote,
    bar, el("div", { className: "dvrTickWrap" }, ticks, posLabel),
    el("div", { className: "dvrFoot" },
      el("span", { className: "dvrLegend", ariaLabel: "Legenda osi czasu" },
        el("i", { className: "lgRec" }), "Obraz nagrany",
        el("i", { className: "lgMotion" }), "Ruch w obrazie",
        el("i", { className: "lgSound" }), "Dźwięk",
        el("i", { className: "lgGap" }), "Brak nagrania"),
      timeLabel, zoomBtn),
    thumbnailStrip, info,
  );
  // The phone shows the recording first. Keep the existing day-wide tools
  // in one disclosure; the desktop layout and the actual player are unchanged.
  const dateHome=document.createComment("dvr-date-home");
  dateInput.before(dateHome);
  dateInput.setAttribute("aria-label","Data nagrania");
  const compactFilter=el("div",{className:"dvrCompactFilter",hidden:true});
  const desktopArchiveRefresh=el("button",{type:"button",className:"dvrBtn archiveLatestInFilter",textContent:"Odśwież listę",
    onclick:async()=>{
      if(desktopArchiveRefresh.disabled)return;
      desktopArchiveRefresh.disabled=true;
      try{lastDaysCheck=0;await refresh();}
      finally{desktopArchiveRefresh.disabled=false;}
    }});
  const compactDate=el("label",{className:"dvrCompactDate"},"Data",dateInput);
  dateHome.after(dateInput);
  const savedDayHome=document.createComment("dvr-saved-days-home");savedDayRow.before(savedDayHome);
  const compactAdvanced=el("details",{className:"dvrCompactAdvanced",hidden:true},
    el("summary",{textContent:"Oś dnia i dokładna godzina"}));
  const advancedNodes=[preciseControls, precisionNote, bar, root.querySelector(".dvrTickWrap"), root.querySelector(".dvrFoot"), thumbnailStrip, info]
    .map(node=>{const home=document.createComment("dvr-tool-home");node.before(home);return {node,home};});
  clipControls.after(dayCards,compactFilter,compactAdvanced);
  function paintCompactDvr(on){
    root.classList.toggle("dvrCompact",on);
    dayCards.hidden=!on;
    if(listRoot)listRoot.classList.toggle("dvrCompactList",on);
    compactFilter.hidden=compactAdvanced.hidden=!on;
    if(on){
      compactFilter.append(compactDate,savedDayRow);
      compactDate.append(dateInput);
      for(const {node} of advancedNodes)compactAdvanced.append(node);
    }else{
      compactAdvanced.open=false;
      dateHome.after(dateInput);
      savedDayHome.after(savedDayRow);
      for(const {node,home} of advancedNodes)home.after(node);
    }
  }
  // Lista nagrań: osobna karta obok osi czasu (albo zwijana pod nią, gdy brak miejsca na kartę).
  const listCount = el("span", { className: "muted small" });
  const listTitle = el("h2", { textContent: "Lista nagrań (archiwum)" });
  if (listRoot) {
    listRoot.hidden = false;
    listRoot.replaceChildren(el("div", { className: "panelHead" }, el("div", {}, listTitle, el("p", { textContent: "Kliknij, aby odtworzyć wybrany plik" })), listCount), lib);
  } else root.append(el("details", { className: "libDay dvrLibBox" }, el("summary", {}, el("b", { textContent: "📼 Lista nagrań dnia" })), lib));

  // ----- zakres paska -----
  const dayStart = () => localDayRange(day)[0];
  function range() {
    const s = dayStart();
    const end=localDayRange(day)[1];
    if (zoom === "day") return [s, end];
    const c = cursor ?? Math.min(now, end - 1);
    const from = Math.max(s, Math.min(c - 1800000, end - 3600000));
    return [from, from + 3600000];
  }
  const pct = (t, [a, b]) => `${Math.max(0, Math.min(100, (100 * (t - a)) / (b - a)))}%`;

  function draw() {
    const r = range();
    segsLayer.replaceChildren(...files.map(f => el("div", {
      className: `dvrSeg${f.recording ? " rec" : ""}`,
      title: `${hm(f.start)}–${hm(f.end)}`,
      style: `left:${pct(f.start, r)};width:calc(${pct(f.end, r)} - ${pct(f.start, r)})`,
    })));
    const evs = files.flatMap(f => (f.events || []).map(e => ({ ...e, file: f })));
    // Z Google Drive znamy tylko liczbę zdarzeń w pliku — znacznik stoi na początku pliku.
    evLayer.replaceChildren(...evs.filter(e => e.at >= r[0] && e.at <= r[1]).map(e => el("button", {
      className: `dvrEv ${e.kind === "ruch" ? "motion" : "sound"}`,
      textContent: e.kind === "ruch" ? "▰" : "🔊",
      ariaLabel: `${e.kind === "ruch" ? "Ruch w obrazie" : "Dźwięk"} ${hms(e.at)}`,
      title: `${e.kind === "ruch" ? "Ruch w obrazie" : "Dźwięk"} ${hms(e.at)}`,
      style: `left:${pct(e.at, r)}`, onclick: ev => { ev.stopPropagation(); seekTo(Math.max(e.file.start, e.at - 3000)); },
    })));
    nowEl.hidden = !(now >= r[0] && now <= r[1]); nowEl.style.left = pct(now, r);
    cursorEl.hidden = cursor === null; if (cursor !== null) cursorEl.style.left = pct(cursor, r);
    const compact = document.documentElement.classList.contains("mobileOwnerMode");
    const narrow=compact||(bar.clientWidth||600)<480;
    const n = narrow ? (zoom === "day" ? 4 : 3) : (zoom === "day" ? 6 : 6), step = (r[1] - r[0]) / n;
    ticks.replaceChildren(...Array.from({ length: n + 1 }, (_, i) => {
      const time=zoom==='day'?+new Date(new Date(r[0]).setHours(i*24/n,0,0,0)):r[0]+i*step;
      return el("span", { textContent:zoom==='day'&&i===n?'24:00':hm(time), style:`left:${100*(time-r[0])/(r[1]-r[0])}%` });
    }));
    timeLabel.textContent = cursor === null ? "● na żywo" : `▶ ${hms(cursor)}`;
    const at = cursor ?? now, show = at >= r[0] && at <= r[1];
    posLabel.hidden = !show; posLabel.style.left = pct(at, r); posLabel.textContent = cursor === null ? hm(now) : hms(cursor);
    posLabel.classList.toggle("play", cursor !== null);
    const today = dayKey(new Date());
    todayBtn.classList.toggle("on", day === today); yestBtn.classList.toggle("on", day === dayKey(previousLocalDay()));
    liveBtn.classList.toggle("on", cursor === null && day === today);
  }

  // ----- przeciąganie po pasku -----
  let dragging = false, scrubTimer = null;
  const timeAt = x => { const b = bar.getBoundingClientRect(), r = range(); return r[0] + Math.max(0, Math.min(1, (x - b.left) / Math.max(1,b.width))) * (r[1] - r[0]); };
  bar.addEventListener("pointerdown", e => { dragging = true; bar.setPointerCapture(e.pointerId); cursor = timeAt(e.clientX); draw(); });
  bar.addEventListener("pointermove", e => { if (!dragging) return; cursor = timeAt(e.clientX); draw(); clearTimeout(scrubTimer); scrubTimer = setTimeout(() => { const f = fileAt(cursor); if (f?.local && !f.recording && playing?.name === f.name && !playback.hidden) scrubTo((cursor - f.start)/1000,false); }, 220); });
  const release = () => { if (!dragging) return; clearTimeout(scrubTimer); dragging = false; seekTo(cursor); };
  bar.addEventListener("pointerup", release);
  bar.addEventListener("pointercancel", () => { clearTimeout(scrubTimer); dragging = false; });

  // ----- odtwarzanie -----
  function fetchFile(f) {
    if (cache.has(f.name)) return Promise.resolve(cache.get(f.name));
    if (downloads.has(f.name)) return downloads.get(f.name);
    // Kanał nagrań przenosi jeden plik naraz; szybkie gesty nie dublują pobierania.
    const queued = downloadQueue.then(() => downloadFile(f));
    downloadQueue = queued.catch(() => {});
    downloads.set(f.name, queued);
    queued.finally(() => downloads.delete(f.name)).catch(() => {});
    return queued;
  }
  async function downloadFile(f) {
    progressBadge.hidden = false;
    const downloadStatus=percent=>bindDetail(progressBadge,[null,"downloading",`Pobieram ${hm(f.start)}… ${percent}%`,{time:hm(f.start),percent}]);
    downloadStatus(0);
    try {
      let lastPercent=-1;
      const { blob: raw } = await client.get(f.name, (got, size) => {
        const percent=Math.max(0,Math.min(99,Math.floor(100*got/Math.max(1,size))));
        if(percent===lastPercent)return;
        lastPercent=percent;
        downloadStatus(percent);
      });
      bindDetail(progressBadge,[null,"preparing","Pobrano. Przygotowuję do odtworzenia…"]);
      // Naprawa metadanych czyta wyłącznie nagłówki, bez kopiowania całego filmu.
      const blob = await fixMp4Duration(raw).catch(() => raw);
      cache.clear();
      if(blob.size<=64*1024*1024)cache.set(f.name, blob);
      return blob;
    } finally { progressBadge.hidden = true; }
  }

  function showPlayback(on, viaFrame = false) {
    playback.hidden = !on || viaFrame; frame.hidden = !on || !viaFrame;
    stage.hidden = !on && (!archiveModal || desktopArchive);
    if (!on || viaFrame) clipControls.hidden = true;
    onState(on);
    if (!on || !viaFrame) frame.removeAttribute("src");
    liveBtn.classList.toggle("off", !on);
  }


  let pendingSeek = null, seekFrame = 0, previewTimer=0, scrubbing=false, previewWanted=false;
  function hideScrubPreview(){
    clearTimeout(previewTimer);
    previewWanted=false;
    scrubPreview.hidden=true;
  }
  function showScrubPreview(seconds, ready){
    if(!playing || playback.hidden)return;
    clearTimeout(previewTimer);
    previewWanted=true;
    const at=Math.max(0,Math.min(1,seconds/(Number(clipSlider.max)||1)));
    scrubPreview.style.setProperty("--dvr-thumb-x",`${at*100}%`);
    scrubStamp.textContent=hms(playing.start+seconds*1000);
    scrubPreview.hidden=false;
    scrubPreview.dataset.ready=String(Boolean(ready));
    if(ready && playback.videoWidth){
      const ctx=scrubCanvas.getContext("2d");
      const scale=Math.min(scrubCanvas.width/playback.videoWidth,scrubCanvas.height/playback.videoHeight);
      const w=playback.videoWidth*scale, h=playback.videoHeight*scale;
      ctx.fillStyle="#000";ctx.fillRect(0,0,scrubCanvas.width,scrubCanvas.height);
      ctx.drawImage(playback,(scrubCanvas.width-w)/2,(scrubCanvas.height-h)/2,w,h);
    }
    if(!scrubbing)previewTimer=setTimeout(hideScrubPreview,1250);
  }
  function showClipTime(seconds) {
    if (!playing) return;
    const time = hms(playing.start + seconds * 1000);
    scrubTime.textContent = time;
    const percent=Math.max(0,Math.min(100,seconds/(Number(clipSlider.max)||1)*100));
    clipSlider.style.setProperty("--dvr-played",`${percent}%`);
    clipSlider.setAttribute("aria-valuetext", time);
  }
  function updateClip() {
    const duration = playback.duration;
    const available = !!playing?.local && !playback.hidden && Number.isFinite(duration) && duration > 0;
    clipControls.hidden = !available;
    clipSlider.disabled = !available;
    scrubBack.disabled = scrubAhead.disabled = !available;
    if (!available) return;
    clipSlider.max = String(Math.ceil(duration));
    if (pendingSeek === null) {
      clipSlider.value = String(Math.min(Math.ceil(duration), Math.floor(playback.currentTime)));
      showClipTime(playback.currentTime);
    }
  }
  let decodingSeek = null;
  function queueScrubSeek() {
    if (seekFrame || playback.seeking || pendingSeek===null) return;
    seekFrame=requestAnimationFrame(()=>{
      seekFrame=0;
      if(pendingSeek===null || playback.hidden || playback.seeking)return;
      decodingSeek=pendingSeek;
      playback.currentTime=decodingSeek;
      if(!playback.seeking)finishDecodedSeek();
    });
  }
  function finishDecodedSeek() {
    const decoded=decodingSeek;
    decodingSeek=null;
    if(decoded!==null && previewWanted && pendingSeek===decoded)showScrubPreview(playback.currentTime,true);
    if(decoded!==null && pendingSeek===decoded)pendingSeek=null;
    updateClip();
    if(playing && !dragging){cursor=playing.start+playback.currentTime*1000;draw();}
    queueScrubSeek();
  }
  function scrubTo(seconds,preview=true) {
    if (!playing?.local || playback.hidden || !Number.isFinite(playback.duration)) return;
    playback.pause();
    pendingSeek = Math.max(0, Math.min(seconds, Math.max(0, playback.duration - .04)));
    clipSlider.value = String(Math.round(pendingSeek));
    showClipTime(pendingSeek);
    if(preview)showScrubPreview(pendingSeek,false);
    queueScrubSeek();
  }
  clipSlider.addEventListener("input", () => scrubTo(Number(clipSlider.value)));
  clipSlider.addEventListener("pointerdown",()=>{scrubbing=true;});
  const finishScrub=()=>{
    if(!scrubbing)return;
    scrubbing=false;
    if(previewWanted && !playback.seeking && !seekFrame)showScrubPreview(playback.currentTime,true);
  };
  window.addEventListener("pointerup",finishScrub);
  window.addEventListener("pointercancel",finishScrub);
  for (const event of ["loadedmetadata","durationchange"]) playback.addEventListener(event, updateClip);
  playback.addEventListener("seeked", finishDecodedSeek);

  async function play(f, offsetMs = 0, paused = false) {
    if (!f) return;
    const revision = ++playRevision;
    pendingSeek = decodingSeek = null;
    hideScrubPreview();
    if (seekFrame) { cancelAnimationFrame(seekFrame); seekFrame = 0; }
    latestButton.hidden=true;
    if (f.recording) { toast("Ten fragment jeszcze się nagrywa — będzie do obejrzenia po zamknięciu pliku (co 10 min). Pokazuję obraz na żywo."); return goLive(); }
    if (!f.local) {
      // Plik z Google Drive: odtwarzacz Google. Przewijanie w obrębie pliku — suwakiem odtwarzacza.
      playback.pause(); playing = f; cursor = f.start; draw();
      frame.src = `https://drive.google.com/file/d/${encodeURIComponent(f.id)}/preview`;
      showPlayback(true, true);
      if (offsetMs > 0) toast(`Nagranie z Google Drive: aby dotrzeć do ${hms(f.start + offsetMs)}, przesuń suwak w odtwarzaczu. Automatyczne przewinięcie tego źródła nie jest dostępne.`);
      return;
    }
    try {
      if (playing?.name === f.name && playback.getAttribute("src")) {
        showPlayback(true); playback.currentTime = Math.max(0, offsetMs / 1000);
        updateClip();
        if (paused) playback.pause(); else playback.play().catch(() => {});
        return;
      }
      stage.hidden = false;
      playback.pause();
      if(playback.hasAttribute("src")){
        URL.revokeObjectURL(playback.src);playback.removeAttribute("src");playback.load();
      }
      const blob = await fetchFile(f);
      if (revision !== playRevision) return;
      playing = f; drawLib();
      if (playback.src) URL.revokeObjectURL(playback.src);
      playback.src = URL.createObjectURL(blob);
      showPlayback(true);
      await new Promise((resolve,reject) => {
        if (playback.error) return reject(new Error("Przeglądarka nie może otworzyć tego pliku."));
        if (playback.readyState >= 1) return resolve();
        function clean() {
          clearTimeout(timer);
          playback.removeEventListener("loadedmetadata",ready);
          playback.removeEventListener("error",failed);
        }
        function ready() { clean(); resolve(); }
        function failed() { clean(); reject(new Error("Przeglądarka nie może otworzyć tego pliku.")); }
        const timer=setTimeout(()=>{clean();reject(new Error("Plik pobrano, ale nie można odczytać długości nagrania."));},12000);
        playback.addEventListener("loadedmetadata",ready,{once:true});
        playback.addEventListener("error",failed,{once:true});
      });
      if (revision !== playRevision) return;
      if(playback.error)throw Error("Przeglądarka nie może otworzyć tego pliku.");
      if (offsetMs > 0) {
        // Pliki z nagrywania bywają bez długości — „przewinięcie na koniec” każe przeglądarce ją ustalić.
        if (!Number.isFinite(playback.duration)) { playback.currentTime = 1e9; await new Promise(r => setTimeout(r, 300)); }
        if (revision !== playRevision) return;
        playback.currentTime = offsetMs / 1000;
      }
      updateClip();
      if (paused) playback.pause(); else playback.play().catch(() => {});
      if (embedded) stage.scrollIntoView({block:"start",behavior:"instant"});
    } catch (e) {
      if (revision === playRevision) {
        toast(`Nie udało się otworzyć nagrania: ${e.message || e}`);
        progressBadge.hidden=false;
        setBadgeText("Nie udało się odtworzyć. Możesz wybrać inne nagranie lub pobrać ten plik.");
      }
    }
  }

  function fileAt(t) { return completedRecordingAt(files,t) || files.find(f=>f.recording&&t>=f.start&&t<f.end) || null; }
  async function seekTo(t,{snapGaps=true}={}) {
    if(!Number.isFinite(t))return;
    const targetDay=dayKey(new Date(t));
    if(targetDay!==day)await setDay(targetDay,true);
    cursor=t;draw();
    const f=fileAt(t);
    if(!f){
      const next=snapGaps?nextCompletedRecording(files,t):null;
      if(next)return seekTo(next.start,{snapGaps:false});
      toast(`O ${hms(t)} nie znaleziono dostępnego nagrania z tej kamery. Sprawdź dzień, połączenie i miejsce zapisu.`);
      return;
    }
    if(f.recording){
      toast("Ten fragment jest jeszcze zapisywany. Będzie dostępny po zamknięciu pliku. Nie przełączam kamery i nie przerywam zapisu.");
      return;
    }
    await play(f,t-f.start);
  }
  function stepFrame(direction){
    if(!playing?.local||playback.hidden||!playback.src){
      toast("Przeglądanie klatek wymaga otwartego lokalnego nagrania. Google Drive nie obsługuje dokładnego kroku z tego panelu.");
      return;
    }
    const seconds=seekLocalPlayback(playback,direction/25);
    if(seconds===null){toast("Odtwarzacz nie potwierdził długości pliku. Nie można teraz przejść do następnej klatki.");return;}
    cursor=playing.start+seconds*1000;draw();
  }

  playback.addEventListener("timeupdate", () => { if (playing && !dragging && pendingSeek === null && !playback.seeking) { updateClip(); cursor = playing.start + playback.currentTime * 1000; draw(); } });
  playback.addEventListener("error",()=>{
    if(!playing || playback.hidden || !playback.getAttribute("src"))return;
    clipControls.hidden=true;
    progressBadge.hidden=false;
    setBadgeText("Nie udało się odtworzyć tego pliku. Spróbuj pobrać go lub wybierz inne nagranie.");
  });
  // Po końcu pliku od razu następny — ciągłe oglądanie.
  playback.addEventListener("ended", () => {
    // Lista odświeża się co minutę (nowe obiekty) — następny plik szukamy po czasie, nie po pozycji obiektu.
    if (!playing) return;
    const next = files.find(f => f.start > playing.start && f.name !== playing.name);
    if (next && !next.recording && next.start - playing.end < 60000) play(next); else if (!embedded) goLive();
  });

  function goLive({keepDay=false}={}) {
    playRevision++;
    closeClipFullscreen(false);
    scrubbing=false;
    hideScrubPreview();
    pendingSeek = decodingSeek = null;
    if (seekFrame) { cancelAnimationFrame(seekFrame); seekFrame = 0; }
    playback.pause();
    if (playback.hasAttribute("src")) {
      URL.revokeObjectURL(playback.src);
      playback.removeAttribute("src");
      playback.load();
    }
    showPlayback(false); playing = null; cursor = null; drawLib();
    if (!keepDay && day !== dayKey(new Date())) setDay(dayKey(new Date())); else draw();
  }

  // ----- biblioteka dnia -----
  const thumbnailFor=f=>thumbnails.get(f.name)||(validThumbnail(f.thumbnail)?f.thumbnail:(f.events||[]).map(e=>e.thumbnail).find(validThumbnail));
  function drawThumbnails(){thumbnailStrip.replaceChildren(...files.filter(f=>!f.recording&&thumbnailFor(f)).slice(-12).map(f=>el("button",{type:"button",className:"dvrThumbnail",onclick:()=>play(f),title:`Odtwórz nagranie ${hm(f.start)}`},el("img",{src:thumbnailFor(f),alt:`Klatka nagrania ${hm(f.start)}`}),el("span",{textContent:hm(f.start)}))));thumbnailStrip.hidden=!thumbnailStrip.childElementCount;}
  playback.addEventListener("loadeddata",()=>{if(!playing)return;const frame=captureEventFrame(playback);if(frame){thumbnails.set(playing.name,frame);while(thumbnails.size>64)thumbnails.delete(thumbnails.keys().next().value);drawLib();drawThumbnails();}});
  const driveView = f => `https://drive.google.com/file/d/${encodeURIComponent(f.id)}/view`;
  async function share(f) {
    if (!f.local) {
      try {
        if (navigator.share) await navigator.share({ title: `Kamera ${day} ${hm(f.start)}`, url: driveView(f) });
        else { await navigator.clipboard.writeText(driveView(f)); toast("Skopiowano link do nagrania na Google Drive."); }
      } catch (e) { if (e?.name !== "AbortError") toast(`Nie udało się udostępnić: ${e.message || e}`); }
      return;
    }
    try {
      const blob = await fetchFile(f);
      const file = new File([blob], f.name, { type: blob.type || "video/mp4" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: `Kamera ${day} ${hm(f.start)}` });
      else { download(blob, f.name); toast("Ten telefon nie udostępnia plików z przeglądarki — nagranie zostało pobrane."); }
    } catch (e) { if (e?.name !== "AbortError") toast(`Nie udało się udostępnić: ${e.message || e}`); }
  }
  function download(blob, name) {
    const a = el("a", { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  async function save(f) {
    if (!f.local) { window.open(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(f.id)}`, "_blank", "noopener"); return; }
    try { download(await fetchFile(f), f.name); } catch (e) { toast(`Nie udało się pobrać: ${e.message || e}`); }
  }
  async function toDrive(f) {
    try { const r = await client.upload(f.name); toast(r.uploaded ? "To nagranie już jest na Google Drive." : "Przesyłam na Google Drive — komputer wyśle je w tle, nagranie zostaje też na stronie."); refresh(); }
    catch (e) { toast(`Nie udało się zlecić wysłania: ${e.message || e}`); }
  }

  const removing=new Set();
  async function removeFile(f) {
    if(!f.local||!removeRecording||!canRemove()||removing.has(f.name))return;
    const warning=dayKey(new Date(f.start))===dayKey(new Date())?' To dzisiejszy materiał. Jeżeli nie ma jeszcze potwierdzonej kopii w Drive, możesz go utracić.':'';
    if(!await confirmRecordingDeletion(`Nagranie ${hms(f.start)}–${hms(f.end)} (${mb(f.size||0)}) zostanie usunięte z dostępnego archiwum tego komputera. Kopia na Google Drive pozostaje bez zmian.${warning}`))return;
    if(!canRemove())return toast('Panel został zablokowany. Otwórz go ponownie przed usuwaniem.');
    removing.add(f.name);drawLib();
    try {
      const receipt=await removeRecording(f.name);
      if(receipt?.deleted!==true)throw Error('Komputer nie potwierdził usunięcia.');
      cache.delete(f.name);thumbnails.delete(f.name);if(playing?.name===f.name)goLive();
      await refresh();toast('Usunięto nagranie z dostępnego archiwum komputera. Kopii Google Drive nie usunięto.');
    }catch(error){toast(`Nie udało się usunąć: ${error.message||error}`);}
    finally{removing.delete(f.name);drawLib();}
  }

  function drawLib() {
    const real = files.filter(f => !f.recording).slice().reverse();
    listCount.textContent = real.length ? String(real.length) : "";
    if(desktopArchive)latestButton.hidden=!real.length;
    if(listRoot)listRoot.hidden=embedded&&(selectedArchiveDay!==day||(!desktopArchive&&!real.length));
    if (!real.length) return lib.replaceChildren(emptyList());
    lib.replaceChildren(el("ul", { className: "recList" }, ...real.map(f => {
      const ruch = (f.events || []).filter(e => e.kind === "ruch").length, dzwiek = (f.events || []).filter(e => e.kind === "dzwiek").length;
      const min = Math.max(1, Math.round((f.end - f.start) / 60000));
      const playIt = () => { cursor = f.start; play(f); if (window.innerWidth < 1100) window.scrollTo({ top: 0, behavior: "smooth" }); };
      return el("li", { className: playing && playing.name === f.name ? "on" : "" },
        bindDetail(el('button',{className:'recPlay recPreview',type:'button',onclick:playIt},
          thumbnailFor(f)?bindDetail(el("img",{className:"recThumbnail",src:thumbnailFor(f)}),["alt","frameAt",`Klatka nagrania ${hm(f.start)}`,{time:hm(f.start)}]):
            bindDetail(el("span",{className:"recThumbnail recThumbnailEmpty",textContent:"▶"}),["title","frameMissing","Klatka pojawi się po otwarciu nagrania"])),
          ["aria-label","clipAt",`Odtwórz nagranie ${hms(f.start)}`,{time:hms(f.start)}]),
        el('div',{className:'recDetails'},
        el("button", { className: "recTimes", onclick: playIt },
          el("b", { textContent: `${hms(f.start)} – ${hms(f.end)}` }),
          el("small", { textContent: [`${min} min`, f.size ? mb(f.size) : "", ruch ? `🏃${ruch}` : "", dzwiek ? `🔊${dzwiek}` : "", f.uploaded || !f.local ? "☁️" : ""].filter(Boolean).join(" · ") })),
        el("span", { className: "recActs" },
          bindDetail(el("button", { className: "recIcon", onclick: () => save(f) }),[null,"download","Pobierz"],["title","downloadTitle","Pobierz plik nagrania"]),
          bindDetail(el("button", { className: "recIcon", onclick: () => share(f) }),[null,"share","Wyślij"],["title","shareTitle","Wyślij plik przez menu udostępniania urządzenia; gdy niedostępne, pobierz plik"]),
          allowUpload && f.local && !f.uploaded ? bindDetail(el("button", { className: "recIcon", textContent: "Google Drive", onclick: () => toDrive(f) }),["title","upload","Prześlij do Google Drive"]) : null,
          f.local&&removeRecording&&canRemove()?el('button',{className:'recIcon recDelete',type:'button',textContent:removing.has(f.name)?'Usuwanie…':'Usuń',disabled:removing.has(f.name),onclick:()=>removeFile(f)}):null)));
    })));
  }


  // Nagrania dnia: z Google Drive (przechowywanie) + jeszcze niewysłane z komputera-kamery.
  async function refresh() {
    const requestedDay=day;
    let driveErr = null, localFailed=false;
    const [dr, lr] = await Promise.all([
      drive ? drive.day(requestedDay).catch(e => { driveErr = e; return null; }) : null,
      client.connected ? client.list(requestedDay).catch(() => {localFailed=true;return null;}) : null,
    ]);
    if (day!==requestedDay) return;
    const map = new Map();
    for (const h of dr?.hours || dr || []) for (const f of h.files || []) {
      const start = nameTime(f.name);
      const events = [];
      if (f.ev?.ruch) events.push({ kind: "ruch", at: start + 2000, count: f.ev.ruch });
      if (f.ev?.dzwiek) events.push({ kind: "dzwiek", at: start + 4000, count: f.ev.dzwiek });
      map.set(f.name, { name: f.name, id: f.id, size: f.size, start, end: start + SEG_MS, events });
    }
    for (const f of lr?.files || []) {
      if (f.recording) map.set("__nagrywany", f);
      else map.set(f.name, { ...map.get(f.name), ...f, local: true });
    }
    files = [...map.values()].filter(f => f.start).sort((a, b) => a.start - b.start);
    // Koniec pliku z Drive = początek następnego (najwyżej 10 min).
    files.forEach((f, i) => { if (!f.local && !f.recording && files[i + 1]) f.end = Math.min(f.end, files[i + 1].start); });
    now = lr?.now || Date.now();
    const total = files.filter(f => !f.recording);
    archiveReadState={connected:client.connected,localFailed,driveFailed:!!driveErr,hasOpenSegment:files.some(f=>f.recording)};
    info.textContent = (total.length
      ? `${total.length} nagrań z tego dnia (od ${hm(total[0].start)}). Przeciągnij po pasku, aby przewinąć, albo dotknij 🏃/🔊.`
      : archiveEmptyText({connected:client.connected,localFailed,driveFailed:!!driveErr,hasOpenSegment:files.some(f=>f.recording)})) + (driveErr ? ` Błąd dostępu: ${driveErr.message || driveErr}. Sprawdź połączenie z archiwum w konfiguracji nadajnika.` : "");
    draw(); drawLib();drawThumbnails();
    paintDayCards();
    refreshSavedDays();
  }

  async function setDay(d,preserveCursor=false) {
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return;
    if(d!==day && !preserveCursor && playing)goLive({keepDay:true});
    day=d; dateInput.value=d; if(!preserveCursor)cursor=null;
    savedDay.value=Array.from(savedDay.options).some(option=>option.value===d)?d:"";
    await refresh();
  }

  // Odświeżanie listy co minutę (nowe pliki pojawiają się co 10 min).
  function start() { clearInterval(refreshTimer); refresh(); refreshTimer = setInterval(() => { now = Date.now(); refresh(); }, 60000); }
  function stop() { clearInterval(refreshTimer); goLive(); }
  draw();
  function setEmbedded(value) {
    const next = Boolean(value);
    if (next === embedded) return;
    embedded = next;
    paintCompactDvr(embedded);
    playback.controls=!embedded;
    paintClipButtons();
    if(desktopArchive && embedded){
      clipFull.title="Pełny ekran (F)";
      clipFull.setAttribute("aria-keyshortcuts","F");
      clipToggle.title="Odtwórz lub wstrzymaj (K)";
      clipToggle.setAttribute("aria-keyshortcuts","K");
      scrubBack.title="Cofnij o sekundę (strzałka w lewo)";
      scrubAhead.title="Przesuń o sekundę (strzałka w prawo)";
    }
    listTitle.textContent=embedded?label("archiveDay"):"Lista nagrań (archiwum)";
    if (embedded) { stage.hidden = !playing; drawLib(); paintDayCards(); refreshSavedDays(); }
    else { goLive(); cache.clear(); }
  }
  function paintToolsLocale(){
    if(!document.documentElement?.classList?.contains('mobileOwnerMode'))return;
    todayBtn.textContent=label("today");yestBtn.textContent=label("yesterday");
    dateInput.setAttribute("aria-label",label("date"));
    clipControls.querySelector(".dvrSliderLabel").textContent=label("playerSeek");
    fullClose.textContent=label("exitFull");
    clipFull.setAttribute("aria-label",label("full"));
    const dateCaption=[...compactDate.childNodes].find(n=>n.nodeType===3);
    if(dateCaption)dateCaption.data=label("date")+" ";
    if(embedded)listTitle.textContent=label("archiveDay");
    for(const host of [lib,stage])host.querySelectorAll(".dvrLocalized").forEach(paintDetail);
    paintCalendarLocale();paintClipButtons();
  }
  document.addEventListener("hs-mobile-language",paintToolsLocale);
  window.addEventListener("pagehide",e=>{if(!e.persisted)document.removeEventListener("hs-mobile-language",paintToolsLocale);});
  paintToolsLocale();
  return { start, stop, refresh, goLive, openArchive, closeArchive, setEmbedded, get busy(){return downloads.size>0||!!playing||!!archiveModal;} };
}
