// Public-only sample player. No camera, microphone, account, storage or telemetry.
const demo=document.querySelector('[data-hs-demo]');
if(demo){
 const screen=demo.querySelector('[data-demo-screen]');
 const video=demo.querySelector('video');
 const poster=demo.querySelector('[data-demo-poster]');
 const play=demo.querySelector('[data-demo-play]');
 const full=demo.querySelector('[data-demo-full]');
 const factor=demo.querySelector('[data-demo-factor]');
 const status=demo.querySelector('[data-demo-status]');
 const zoom=[...demo.querySelectorAll('[data-demo-zoom]')];
 let scale=1,ready=false,loading=false;
 const formatter=new Intl.NumberFormat('pl-PL',{maximumFractionDigits:1});
 const setZoom=(n)=>{
  scale=Math.max(1,Math.min(3,n));
  video.style.setProperty('--hs-demo-scale',scale);
  factor.textContent=formatter.format(scale)+'×';
  zoom.forEach(b=>b.disabled=!ready||(b.dataset.demoZoom==='-1'?scale<=1:scale>=3));
 };
 const sync=()=>{
  play.textContent=loading?'Ładowanie…':!ready?'Uruchom':video.paused?'Wznów':'Wstrzymaj';
  play.disabled=loading;
  poster.hidden=ready||loading;
  video.hidden=!(ready||loading);
  full.disabled=!ready;
  setZoom(scale);
 };
 const hasFull=()=>document.fullscreenElement===screen||video.webkitDisplayingFullscreen||screen.classList.contains('hsDemoFullFallback');
 const syncFull=()=>{
  const active=Boolean(hasFull());
  full.setAttribute('aria-pressed',String(active));
  full.textContent=active?'Zamknij pełny ekran':'Pełny ekran';
 };
 const leave=()=>{
  if(document.fullscreenElement===screen)document.exitFullscreen().catch(()=>{});
  else if(video.webkitDisplayingFullscreen&&typeof video.webkitExitFullscreen==='function')video.webkitExitFullscreen();
  else screen.classList.remove('hsDemoFullFallback');
  syncFull();
 };
 play.addEventListener('click',async()=>{
  if(loading)return;
  if(ready&&!video.paused){video.pause();return;}
  if(!video.hasAttribute('src')){
   const clip=new URL(video.dataset.hsClip,location.href);
   if(clip.origin!==location.origin){status.textContent='Materiał demo jest niedostępny.';return;}
   video.src=clip.href;
  }
  loading=true;sync();status.textContent='Ładowanie materiału demonstracyjnego…';
  try {
   await video.play();
   ready=true;status.textContent='Odtwarzanie demonstracji. Użyj + lub −, aby zmienić powiększenie.';
  } catch {
   ready=false;
   status.textContent='Nie udało się odtworzyć materiału. Spróbuj ponownie lub zobacz zrzuty na stronie prezentacji.';
  } finally {loading=false;sync();}
 });
 video.addEventListener('pause',()=>{
  if(ready){status.textContent='Podgląd demo wstrzymany.';sync();}
 });
 zoom.forEach(b=>b.addEventListener('click',()=>setZoom(scale+Number(b.dataset.demoZoom)*.5)));
 full.addEventListener('click',async()=>{
  if(!ready)return;
  if(hasFull()){leave();return;}
  if(document.fullscreenEnabled&&typeof screen.requestFullscreen==='function'){
   try{await screen.requestFullscreen();syncFull();return;}catch{/* use the app viewport */}
  }
  screen.classList.add('hsDemoFullFallback');syncFull();
 });
 document.addEventListener('fullscreenchange',syncFull);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&screen.classList.contains('hsDemoFullFallback')){leave();full.focus();}});
 window.addEventListener('pagehide',()=>{if(!video.paused)video.pause();});
 sync();
}
