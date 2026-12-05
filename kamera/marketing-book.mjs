const home=document.querySelector('body.marketingPage #publicHome');
const main=home?.querySelector('#mkt-content');
const staticBook=main?.querySelector(':scope > [data-hs-static-book]');
const coverSection=staticBook?.querySelector('.hsHero')||main?.querySelector(':scope > .hsHero');
const chapters=Array.from(main?.querySelectorAll(':scope > section:not(.hsHero)')||[]);
if(home&&main&&coverSection&&chapters.length){
 const make=(tag,cls,label)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(label)e.textContent=label;return e};
 const button=(cls,label)=>{const b=make('button',cls,label);b.type='button';return b};
 const ui={
  pl:['Otwórz książkę','Od początku','Spis rozdziałów','Poprzednia karta','Następna karta','Karta','Książka HOME SECURITY','Logowanie','Monitoring','Pobierz','Spis podstron','Prawo'],
  en:['Open the book','Back to cover','Contents','Previous page','Next page','Page','HOME SECURITY book','Sign in','Monitoring','Download','Site directory','Legal'],
  de:['Buch öffnen','Zurück zum Umschlag','Inhaltsverzeichnis','Vorherige Seite','Nächste Seite','Seite','HOME SECURITY Buch','Anmelden','Überwachung','Downloads','Seitenübersicht','Recht'],
  fr:['Ouvrir le livre','Retour à la couverture','Sommaire','Page précédente','Page suivante','Page','Livre HOME SECURITY','Connexion','Surveillance','Télécharger','Plan du site','Droit'],
  es:['Abrir el libro','Volver a la portada','Índice','Página anterior','Página siguiente','Página','Libro HOME SECURITY','Iniciar sesión','Monitorización','Descargar','Mapa del sitio','Información legal'],
  uk:['Відкрити книгу','До обкладинки','Зміст','Попередня сторінка','Наступна сторінка','Сторінка','Книга HOME SECURITY','Увійти','Моніторинг','Завантажити','Мапа сайту','Право']
 };
 const getUi=()=>ui[(document.documentElement.lang||'pl').split('-')[0]]||ui.pl;
 const headerLogo=home.querySelector('.mktHeader .mktBrand img');
 const emblem=(cls)=>{const img=headerLogo?.cloneNode(false);if(img){img.className=cls;img.removeAttribute('loading');img.alt='';return img;}return make('span',cls,'HS');};
 const root=staticBook||make('div','hsHomeBook');root.dataset.hsHomeBook='';root.setAttribute('role','region');
 const december=new Date().getMonth()===11;
 const visual=coverSection.querySelector('.hsHeroVisual');
 const preloadedCover=visual?.querySelector('#hsPublicHeroImage.hsDecemberHomeArt');
 const seasonImage=december?(preloadedCover||make('img','hsDecemberHomeArt')):null;
 if(seasonImage){
  root.dataset.hsSeason='december';
  const describeCover=()=>{const caption=visual?.querySelector('figcaption');if(caption&&document.documentElement.lang==='pl')caption.textContent='Ilustracja świąteczna';};
  if(preloadedCover){
   if(seasonImage.complete&&seasonImage.naturalWidth)describeCover();
   else seasonImage.addEventListener('load',()=>{if(seasonImage.classList.contains('hsDecemberHomeArt'))describeCover();},{once:true});
  }else{
  seasonImage.src=new URL('assets/december-book-cover.webp',import.meta.url).href;
  seasonImage.addEventListener('error',()=>{seasonImage.src=new URL('assets/december-book.svg',import.meta.url).href;},{once:true});
  seasonImage.width=704;seasonImage.height=880;seasonImage.alt='';seasonImage.decoding='async';
  visual?.prepend(seasonImage);
  seasonImage.addEventListener('load',()=>{
   visual?.classList.add('hsDecemberArtReady');
   visual?.querySelectorAll('img:not(.hsDecemberHomeArt)').forEach(img=>{img.hidden=true});
   describeCover();
  },{once:true});
  }
 }

 const cover=staticBook?.querySelector('.hsHomeBookCover')||make('div','hsHomeBookCover');
 const heroActions=coverSection.querySelector('.hsHeroActions');
 const startFallback=heroActions?.querySelector('a.hsStartBtn');
 const entry=staticBook?startFallback:button('hsHomeBookOpen','Otwórz książkę');
 const shortcuts=staticBook?.querySelector('.hsHomeBookQuick')||make('nav','hsHomeBookQuick');
 shortcuts.setAttribute('aria-label','Szybkie odnośniki');
 let links=[...shortcuts.querySelectorAll('.hsHomeBookQuickLink')];
 if(!staticBook){
  const ribbon=make('div','hsHomeBookCoverRibbon','HOME SECURITY · PRZEWODNIK');
  ribbon.setAttribute('aria-hidden','true');
  cover.append(emblem('hsHomeBookSeal'),ribbon,coverSection);
  heroActions?.prepend(entry);
  if(startFallback)startFallback.hidden=true;
  const account=home.querySelector('.mktHeader .mktLoginLink')?.href;
  const download=home.querySelector('.mktTopNav a[href*="pobierz"]')?.href;
  links=[make('a','hsHomeBookQuickLink'),make('a','hsHomeBookQuickLink'),make('a','hsHomeBookQuickLink')];
  links[0].href=account||'panel.html?auth=login';
  links[1].href=account||'panel.html?auth=login';
  links[2].href=document.getElementById('hs-pobierz')?'#hs-pobierz':download||'pobierz.html';
  shortcuts.append(...links);
 }
 const speech=globalThis.speechSynthesis;
 let narration=false,currentSpeech=null,voiceRetries=0;
 const voiceStatus=make('p','hsHomeVoiceStatus');voiceStatus.hidden=true;voiceStatus.setAttribute('role','status');voiceStatus.dataset.noTranslate='';
 const voiceMissing={pl:'Brak głosu systemowego dla tego języka.',en:'No system voice is available for this language.',de:'Für diese Sprache ist keine Systemstimme verfügbar.',fr:'Aucune voix système pour cette langue.',es:'No hay una voz del sistema para este idioma.',uk:'Для цієї мови немає системного голосу.'};
 const talkLang=()=>({'pl':'pl-PL','en':'en-GB','de':'de-DE','fr':'fr-FR','es':'es-ES','uk':'uk-UA','ca':'ca-ES'})[document.documentElement.lang]||document.documentElement.lang||'pl-PL';
 function stopVoice(){if(currentSpeech){currentSpeech=null;speech?.cancel();}}
 function speakPage(){
  stopVoice();
  if(!narration||index<0||index>=4||document.documentElement.dataset.hsLanguageRequested)return;
  const lang=talkLang(),language=lang.toLowerCase().split('-')[0];
  const showError=()=>{voiceStatus.textContent=voiceMissing[language]||voiceMissing.en;voiceStatus.hidden=false;};
  if(!speech||!globalThis.SpeechSynthesisUtterance){showError();return;}
  const voices=speech.getVoices().filter(v=>v.lang.toLowerCase().replace('_','-').split('-')[0]===language);
  const voice=voices.find(v=>v.localService&&v.lang.toLowerCase()===lang.toLowerCase())||voices.find(v=>v.localService)||voices.find(v=>v.lang.toLowerCase()===lang.toLowerCase())||voices[0];
  if(!voice){showError();return;}
  const section=chapters[index];
  const text=[...section.querySelectorAll('h2, p:not(.hsHomeEyebrow), li')].map(n=>n.textContent.trim()).join(' ');
  const utterance=new SpeechSynthesisUtterance(text);
  currentSpeech=utterance;utterance.lang=voice.lang;utterance.voice=voice;utterance.rate=.94;
  utterance.onstart=()=>{if(currentSpeech===utterance){voiceStatus.textContent='';voiceStatus.hidden=true;}};
  utterance.onerror=()=>{if(currentSpeech===utterance)showError();};
  try{speech.speak(utterance);}catch{showError();}
 }
 function writePage(section){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const blocks=section.querySelectorAll('h2, p:not(.hsHomeEyebrow), li');
  for(const [i,block] of [...blocks].entries()){
   block.getAnimations?.().filter(a=>a.id==='hs-home-writing').forEach(a=>a.cancel());
   const duration=Math.min(930,350+block.textContent.trim().length*4);
   const reveal=block.animate?.([{clipPath:'inset(0 100% 0 0)',opacity:.78},{clipPath:'inset(0 0% 0 0)',opacity:1}],{duration,delay:Math.min(700,i*130),easing:'steps(24, end)',fill:'backwards'});
   if(reveal)reveal.id='hs-home-writing';
  }
 }
 speech?.addEventListener?.('voiceschanged',()=>{if(narration&&!currentSpeech&&voiceRetries++<2)speakPage();});
 document.addEventListener('hs-language-active',()=>{voiceRetries=0;if(narration)speakPage();});
 const shell=make('div','hsHomeBookShell');shell.hidden=true;
 const bar=make('div','hsHomeBookBar');
 const back=button('hsHomeBookArrow','‹'),forward=button('hsHomeBookArrow','›'),closed=button('hsHomeBookClose','Od początku');
 const count=make('span','hsHomeBookCount');count.setAttribute('role','status');
 bar.append(back,count,forward,closed);
 const spread=make('div','hsHomeSpread');
 const left=make('aside','hsHomeBookLeft'),tocTitle=make('h2','hsHomeBookTocTitle','Spis rozdziałów');
 const toc=make('nav','hsHomeBookToc');
 const right=make('div','hsHomeBookRight'),tocButtons=[];
 let index=-1,lastLeaf=null,startX=null;
 chapters.forEach((section,i)=>{
  if(december){
   const image=make('img','hsHomeWinterChapterArt');image.alt='';image.draggable=false;image.loading='lazy';image.decoding='async';image.width=360;image.height=360;
   const picture=section.id==='hs-konto'||section.id==='hs-prawo'?'key':section.querySelector('.hsHomeFaq')||section.classList.contains('hsHomeFaq')?'help':section.id==='hs-wejscie'?'archive':'home';
   image.src=new URL('assets/december-'+picture+'.webp',import.meta.url).href;
   section.querySelector('h2')?.after(image);
  }

  if(!section.id)section.id='ksiazka-rozdzial-'+(i+1);
  section.hidden=true;right.append(section);
  const c=button('hsHomeBookChapter','');tocButtons.push(c);c.addEventListener('click',()=>show(i,true,true));toc.append(c);
 });
 left.append(emblem('hsHomeBookSmallSeal'),tocTitle,toc);
 spread.append(left,right);shell.append(bar,spread);
 bar.after(voiceStatus);
 if(staticBook)root.append(shell);
 else {root.append(shortcuts,cover,shell);main.insertBefore(root,main.querySelector(':scope > .hsHonest'));}
 const title=i=>chapters[i]?.querySelector('h2')?.textContent?.trim()||'';
 function label(){
  const l=getUi();
  root.setAttribute('aria-label',l[6]);entry.textContent=l[0];closed.textContent=l[1];tocTitle.textContent=l[2];toc.setAttribute('aria-label',l[2]);back.setAttribute('aria-label',l[3]);forward.setAttribute('aria-label',l[4]);
  links.forEach((link,i)=>link.textContent=l[7+i]);
  count.textContent=index<0?'':l[5]+' '+(index+1)+' / '+chapters.length;
  tocButtons.forEach((b,i)=>b.textContent=String(i+1).padStart(2,'0')+'. '+title(i));
 }
 function flip(previous,current){
  lastLeaf?.remove();if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const leaf=make('div','hsHomeTurnLeaf');leaf.dataset.direction=current>=previous?'next':'prev';leaf.setAttribute('aria-hidden','true');
  const front=make('div','hsHomeTurnFront'),rear=make('div','hsHomeTurnRear');
  const name=previous<0?'HOME SECURITY':title(previous);
  front.append(make('p',null,'HOME SECURITY'),make('h2',null,name));
  rear.append(make('p',null,'HOME SECURITY'),make('h2',null,title(current)));
  if(previous<0){
   front.dataset.cover='';
   if(seasonImage?.classList.contains('hsDecemberHomeArt')&&seasonImage.complete&&seasonImage.naturalWidth){
    const movingArt=seasonImage.cloneNode();movingArt.className='hsDecemberTurnArt';front.prepend(movingArt);
   }
  }
  leaf.append(front,rear);spread.append(leaf);lastLeaf=leaf;
  const finish=()=>{leaf.remove();if(lastLeaf===leaf)lastLeaf=null;};
  leaf.addEventListener('animationend',finish,{once:true});leaf.addEventListener('animationcancel',finish,{once:true});setTimeout(finish,2300);
 }
 function show(i,moving=true,scroll=false){
  if(i<-1||i>=chapters.length||i===index)return;
  const previous=index;index=i;
  if(previous>=0)chapters[previous].querySelectorAll('video,audio').forEach(m=>m.pause());
  cover.hidden=i>=0;shell.hidden=i<0;
  chapters.forEach((p,j)=>p.hidden=j!==i);
  tocButtons.forEach((b,j)=>{if(j===i)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  back.disabled=i<=0;forward.disabled=i===chapters.length-1;
  label();
  if(i>=0&&moving){flip(previous,i);if(narration)writePage(chapters[i]);}else{lastLeaf?.remove();lastLeaf=null;}
  if(i>=0&&narration)speakPage();else if(i<0){narration=false;stopVoice();}
  if(scroll){
   const target=i<0?entry:bar;
   target.scrollIntoView({block:'start',behavior:'instant'});
   if(i<0)entry.focus({preventScroll:true});else count.setAttribute('tabindex','-1'),count.focus({preventScroll:true});
  }
 }
 const byHash=hash=>{
  try{const id=decodeURIComponent(hash.slice(1));return id?chapters.findIndex(c=>c.id===id||c.contains(document.getElementById(id))):-1;}catch{return -1;}
 };
 entry.addEventListener('click',event=>{event.preventDefault();narration=true;voiceRetries=0;show(0,true,true);});
 if(startFallback!==entry)startFallback?.addEventListener('click',()=>{narration=true;voiceRetries=0;});
 back.addEventListener('click',()=>show(index-1,true,true));forward.addEventListener('click',()=>show(index+1,true,true));closed.addEventListener('click',()=>show(-1,false,true));
 root.addEventListener('keydown',e=>{
  if(index<0||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.closest?.('input,textarea,select,video,[contenteditable]'))return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const n=index+(e.key==='ArrowRight'?1:-1);if(n>=0)show(n,true,true);}
 });
 const goToHash=()=>{
  const i=byHash(location.hash);
  if(i<0)return;
  show(i,false);
  requestAnimationFrame(()=>document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({block:'start',behavior:'instant'}));
 };
 document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[href^="#"]');
  if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;
  const i=byHash(a.hash);if(i<0)return;
  e.preventDefault();history.pushState(null,'',a.hash);show(i,true,true);
 });
 window.addEventListener('hashchange',()=>{if(location.hash)goToHash();else show(-1,false);});
 right.addEventListener('pointerdown',e=>{if(e.isPrimary&&!e.target.closest?.('a,button,input,video,audio'))startX=[e.pointerId,e.clientX,e.clientY];});
 right.addEventListener('pointercancel',()=>startX=null);
 right.addEventListener('pointerup',e=>{
  const g=startX;startX=null;if(g?.[0]!==e.pointerId||globalThis.getSelection()?.toString())return;
  const x=e.clientX-g[1],y=e.clientY-g[2];
  if(Math.abs(x)>75&&Math.abs(x)>Math.abs(y)*1.5){const n=index+(x<0?1:-1);if(n>=0)show(n,true,true);}
 });
 const observer=new MutationObserver(label);observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 window.addEventListener('pagehide',e=>{narration=false;stopVoice();if(!e.persisted)observer.disconnect();});
 label();goToHash();
}
