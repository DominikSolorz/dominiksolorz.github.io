const main=document.querySelector('body.legalPage main[data-hs-legal-book]');
const article=main?.querySelector(':scope > .legalContent');
const imprint=main?.querySelector(':scope > [data-hs-book-imprint]');
const hero=main?.querySelector(':scope > .legalHero');
if(main&&article&&hero){
 const make=(tag,cls,label)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(label)n.textContent=label;return n;};
 const button=(cls,label)=>{const b=make('button',cls,label);b.type='button';return b;};
 const pages=[];let page=null;
 const how=main.dataset.hsLegalBook==='jak-dziala';
 const december=new Date().getMonth()===11;
 if(december)main.dataset.hsSeason='december';
 const winterURL=who=>new URL('assets/december-'+who+'.webp',import.meta.url).href;
 const winterPicture=(heading,i)=>{
  const id=heading?.id??'';
  if(/pomoc|reklamac|kontakt|skarg|zakonczen|wniosk/.test(id))return 'help';
  if(/nagra|zapis|archiw|kopi|retenc/.test(id))return 'archive';
  if(/rodo|prywat|praw|dostep|dany|konto|pin/.test(id))return 'key';
  return ['home','key','archive','help'][i%4];
 };
 const winterFigure=key=>{
  const figure=make('figure','hsLegalWinterArt');figure.setAttribute('aria-hidden','true');figure.dataset.hsWinterArt=key;
  const img=make('img',null);img.alt='';img.draggable=false;img.src=winterURL(key);img.width=360;img.height=360;img.loading='lazy';img.decoding='async';figure.append(img);
  return figure;
 };

 const start=heading=>{
  const sec=make('section','hsBookPage');sec.dataset.hsBookPage='';sec.tabIndex=-1;
  if(heading){if(!heading.id)heading.id='hs-chapter-'+(pages.length+1);sec.setAttribute('aria-labelledby',heading.id);}
  else sec.setAttribute('aria-label','Informacje wstępne');
  pages.push({sec,heading});article.append(sec);return sec;
 };
 const content=[...article.childNodes];const identity=main.querySelector(':scope > .legalIdentity');
 const oldAudio=main.querySelector(':scope > #odsluch, :scope > [data-hs-read]');
 if(identity||oldAudio){page=start();if(identity)page.append(identity);if(oldAudio)page.append(oldAudio);}
 const gap=[];
 for(const n of content){
  if(n.nodeType===1&&n.matches('h2')){
   page=start(n);if(gap.length)page.append(...gap.splice(0));
  }
  if(!page&&n.nodeType===3&&!n.textContent.trim()){gap.push(n);continue;}
  if(!page){page=start();page.append(...gap.splice(0));}
  page.append(n);
 }
 if(!pages.length)start().append(...gap);
 if(december&&!how){
  pages.forEach(({sec,heading},i)=>{
   const fig=winterFigure(winterPicture(heading,i));
   if(heading)heading.after(fig);else sec.prepend(fig);
  });
 }

 const coverAct=make('div','hsBookCoverActions');
 const open=button('hsBookOpen','Start');open.hidden=true;
 const skip=button('hsBookMode hsBookSkip','Pomiń animację');skip.hidden=true;
 const coverStatus=make('p','hsBookCoverStatus');coverStatus.setAttribute('role','status');
 const dustActions=make('div','hsBookDustActions');dustActions.setAttribute('translate','no');
 const dustButton=button('hsBookOpen hsBookDustButton','Zdmuchnij kurz');
 const micButton=button('hsBookMode hsBookDustMic','Użyj mikrofonu');
 const dustHint=make('p','hsBookDustHint','Przesuń palcem po okładce albo użyj przycisku.');
 dustHint.setAttribute('role','status');
 dustActions.append(dustButton,micButton,dustHint);
 coverAct.append(dustActions,open,skip,coverStatus);
 const coverLanguage=main.querySelector(':scope > .hsBookLanguage');
 const dust=make('div','hsBookDust');dust.setAttribute('aria-hidden','true');
 for(let i=0;i<32;i++){
  const speck=make('span','hsBookDustSpeck');
  speck.style.setProperty('--dust-x',String((i*37+9)%97)+'%');
  speck.style.setProperty('--dust-y',String((i*71+7)%96)+'%');
  speck.style.setProperty('--dust-step',String((i*11)%23));
  speck.style.setProperty('--dust-sway',String((i*15)%39-18)+'px');
  dust.append(speck);
 }
 hero.prepend(dust);
 const mark=make('div','hsBookEmblem');mark.setAttribute('aria-hidden','true');
 if(how){const logo=document.querySelector('.legalBrand img')?.cloneNode(false);if(logo){logo.className='hsHowSeal';logo.alt='';mark.append(logo);}}
 for(let i=0;!how&&i<12;i++){
  const star=make('span',null,'★');star.style.setProperty('--star-rotation',(i*30)+'deg');mark.append(star);
 }
 const notice=make('p','hsBookIndependent','Dokumentacja HOME SECURITY. Nie jest publikacją instytucji Unii Europejskiej.');
 hero.append(mark,coverAct);if(!how)hero.append(notice);
 if(december){
  const front=make('img','hsLegalWinterCoverArt');front.alt='';front.decoding='async';front.width=704;front.height=880;
  front.src=new URL('assets/december-book-cover.webp',import.meta.url).href;
  hero.insertBefore(front,coverAct);
 }

 const shell=make('div','hsBookShell');
 let toc=main.querySelector(':scope > .legalToc');
 if(!toc&&pages.some(x=>x.heading)){
  toc=make('nav','legalToc');toc.setAttribute('aria-label','Spis rozdziałów');
  for(const {heading} of pages){if(!heading)continue;const a=make('a',null,heading.textContent.trim());a.href='#'+heading.id;toc.append(a);}
 }
 const spread=make('div','hsBookSpread');
 const left=make('section','hsBookLeft');left.setAttribute('aria-label','Lewa strona książki');
 left.append(make('p','hsBookLeftKicker','HOME SECURITY / BIBLIOTEKA'),make('h2','hsBookLeftTitle','Rozdziały'));
 const leftSummary=make('p','hsBookLeftSummary');
 left.append(leftSummary);
 if(toc){const side=make('aside','hsBookSidebar');side.append(make('p','hsBookIndexTitle','Spis rozdziałów'),toc);left.append(side);}
 left.append(make('p','hsBookLeftHint','Kliknij strzałkę, użyj klawiszy ← → lub przeciągnij kartkę przy brzegu.'));
 const guidedSheet=make('div','hsBookGuidedSheet');guidedSheet.hidden=true;guidedSheet.setAttribute('translate','no');
 const guideStatus=make('p','hsBookGuideStatus');guideStatus.setAttribute('role','status');
 const guideHeading=make('h2','hsBookEditorialHeading');guideHeading.hidden=true;
 const guideText=make('div','hsBookGuideText');guideText.dir='auto';
 const enableSound=button('hsBookMode hsBookSoundUnlock','Włącz dźwięk');
 const skipSound=button('hsBookMode hsBookSoundUnlock','Pomiń dźwięk');
 enableSound.hidden=skipSound.hidden=true;
 const downloadSound=make('a','hsBookMode hsBookSoundUnlock','Pobierz nagranie w tym języku');
 downloadSound.hidden=true;downloadSound.download='';
 const guideArt=make('div','hsHowArtSlot');guideArt.hidden=true;
 guidedSheet.append(guideStatus,enableSound,skipSound,downloadSound,guideHeading,guideArt,guideText);article.append(guidedSheet);
 if(imprint)article.prepend(imprint);
 spread.append(left,article);
 const reading=make('div','hsBookReading');
 const strip=make('div','hsBookBar');strip.setAttribute('role','group');strip.setAttribute('aria-label','Przewracanie kartek');
 const prev=button('hsBookArrow','‹');prev.setAttribute('aria-label','Poprzednia karta');
 const next=button('hsBookArrow','›');next.setAttribute('aria-label','Następna karta');
 const indexLabel=make('div','hsBookProgress');indexLabel.setAttribute('role','status');
 const counter=make('span','hsBookCounter'), chapter=make('span','hsBookChapter');indexLabel.append(counter,chapter);
 const skipTurn=button('hsBookMode hsBookSkipTurn','Pomiń obrót');
 skipTurn.hidden=true;
 skipTurn.addEventListener('click',()=>{spread.querySelector('.hsPhysicalLeaf')?.remove();skipTurn.hidden=true;next.focus({preventScroll:true});});
 const guideHere=button('hsBookMode hsBookGuideStart','Uruchom lektora');
 const guideStop=button('hsBookMode hsBookGuideStop','Zatrzymaj');
 guideStop.hidden=true;strip.append(prev,indexLabel,next,skipTurn,guideHere,guideStop);
 const tools=make('div','hsBookTools');
 const cover=button('hsBookMode','Od początku');
 const coverWords={pl:'Od początku',en:'From the beginning',de:'Von vorne beginnen',fr:'Reprendre au début',es:'Desde el principio',uk:'З початку'};
 const motion=button('hsBookMode hsBookMotion','Animacja kartek');
 const tocToggle=button('hsBookMode hsBookTocToggle','Spis rozdziałów');
 tocToggle.setAttribute('aria-expanded','false');
 tocToggle.addEventListener('click',()=>{const show=spread.classList.toggle('hsBookShowIndex');tocToggle.setAttribute('aria-expanded',String(show));});
 let animated=!matchMedia('(prefers-reduced-motion: reduce)').matches;
 motion.setAttribute('aria-pressed',String(animated));
 motion.addEventListener('click',()=>{animated=!animated;motion.setAttribute('aria-pressed',String(animated));if(!animated){spread.querySelector('.hsPhysicalLeaf')?.remove();skipTurn.hidden=true;}});
 tools.append(cover,tocToggle,motion);
 const foot=make('div','hsBookBottom');
 const backToGuide=main.dataset.hsLegalBook==='instrukcja'?make('a','hsBookArrow hsBookBottomArrow','Wróć do przewodnika'):null;
 if(backToGuide){backToGuide.href='./#hs-prawo';backToGuide.hidden=true;}
 const guideLabels={pl:'Wróć do przewodnika',en:'Back to the guide',de:'Zurück zum Wegweiser',fr:'Revenir au guide',es:'Volver a la guía',uk:'Повернутися до посібника'};
 const bottomPrev=button('hsBookArrow hsBookBottomArrow','← Poprzednia karta');
 const bottomNext=button('hsBookArrow hsBookBottomArrow','Następna karta →');
 foot.append(bottomPrev,bottomNext);if(backToGuide)foot.append(backToGuide);
 main.append(shell);reading.append(strip,spread,foot,tools);shell.append(reading);
 let mode='cover',index=0,gest=null,lastWheel=0,introTimer=0,dustCleared=false,coverGesture=null,micSession=null;
 const dustCopy={
  pl:['Zdmuchnij kurz','Użyj mikrofonu','Przesuń palcem po okładce albo użyj przycisku.','Teraz wybierz język i naciśnij Start.','Zdmuchnij kurz w stronę mikrofonu. Dźwięk nie jest nagrywany ani wysyłany.','Możesz usunąć kurz gestem lub przyciskiem.'],
  en:['Blow away the dust','Use microphone','Swipe over the cover or use the button.','Choose a language, then press Start.','Blow gently toward the microphone. Audio is not recorded or sent.','You can remove the dust with a swipe or the button.'],
  de:['Staub wegpusten','Mikrofon verwenden','Wische über den Umschlag oder tippe auf die Taste.','Wähle die Sprache und drücke Start.','Puste sanft ins Mikrofon. Der Ton wird nicht aufgenommen oder gesendet.','Wische über den Umschlag oder tippe auf die Taste.'],
  fr:['Souffler la poussière','Utiliser le micro','Balayez la couverture ou utilisez le bouton.','Choisissez la langue, puis appuyez sur Démarrer.','Soufflez doucement vers le micro. Aucun son n’est enregistré ni envoyé.','Balayez la couverture ou utilisez le bouton.'],
  es:['Soplar el polvo','Usar el micrófono','Desliza el dedo sobre la portada o pulsa el botón.','Elige el idioma y pulsa Iniciar.','Sopla suavemente hacia el micrófono. No se graba ni envía audio.','Desliza el dedo o pulsa el botón para quitar el polvo.'],
  uk:['Здути пил','Увімкнути мікрофон','Проведіть пальцем по обкладинці або натисніть кнопку.','Оберіть мову та натисніть «Почати».','Легко подуйте в мікрофон. Звук не записується і не надсилається.','Змахніть пил пальцем або натисніть кнопку.']
 };
 const dustLabels=()=>dustCopy[(document.documentElement.lang||'pl').split('-')[0]]||dustCopy.pl;
 function paintDustControls(){
  const labels=dustLabels();dustButton.textContent=labels[0];micButton.textContent=labels[1];
  if(!micSession)dustHint.textContent=labels[2];
  open.hidden=!dustCleared;dustActions.hidden=dustCleared;
  if(coverLanguage)coverLanguage.hidden=!dustCleared||mode==='pages';
 }
 function stopMic(){
  if(!micSession)return;
  const session=micSession;micSession=null;clearTimeout(session.timeout);
  if(session.frame)cancelAnimationFrame(session.frame);
  session.stream?.getTracks().forEach(track=>track.stop());
  try{void session.context?.close().catch(()=>{});}catch{}
  micButton.disabled=false;
 }
 function clearDust(){
  if(dustCleared)return;
  stopMic();dustCleared=true;dust.dataset.cleared='true';
  paintDustControls();setText(coverStatus,dustLabels()[3]);
  if(coverLanguage)coverLanguage.querySelector('summary')?.focus({preventScroll:true});
 }
 function micFallback(){
  if(dustCleared)return;
  stopMic();dustHint.textContent=dustLabels()[5];
 }
 async function listenForPuff(){
  if(dustCleared||micSession)return;
  const AudioContext=window.AudioContext||window.webkitAudioContext;
  if(!navigator.mediaDevices?.getUserMedia||!AudioContext){micFallback();return;}
  const session={};micSession=session;micButton.disabled=true;
  try{
   session.context=new AudioContext();void session.context.resume().catch(()=>{});
   session.timeout=setTimeout(()=>{if(micSession===session)micFallback();},8000);
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,autoGainControl:false,noiseSuppression:false},video:false});
   if(micSession!==session){stream.getTracks().forEach(track=>track.stop());return;}
   session.stream=stream;dustHint.textContent=dustLabels()[4];
   const analyser=session.context.createAnalyser();analyser.fftSize=1024;
   session.context.createMediaStreamSource(stream).connect(analyser);
   const data=new Uint8Array(analyser.fftSize);
   let baseline=0,frames=0,hit=0;
   const listen=()=>{
    if(micSession!==session)return;
    analyser.getByteTimeDomainData(data);
    let sum=0;for(const value of data)sum+=((value-128)/128)**2;
    const level=Math.sqrt(sum/data.length);
    if(frames++<14){baseline=Math.max(baseline,level);}
    else if(level>Math.max(.038,baseline*2.15+.018))hit++;else hit=Math.max(0,hit-1);
    if(hit>=4){clearDust();return;}
    session.frame=requestAnimationFrame(listen);
   };listen();
  }catch{if(micSession===session)micFallback();}
 }
 dustButton.addEventListener('click',clearDust);
 micButton.addEventListener('click',()=>{void listenForPuff();});
 hero.addEventListener('pointerdown',e=>{if(!dustCleared&&e.isPrimary&&!e.target.closest?.('button,a,input,summary'))coverGesture=[e.pointerId,e.clientX,e.clientY];});
 hero.addEventListener('pointercancel',()=>coverGesture=null);
 hero.addEventListener('pointerup',e=>{const g=coverGesture;coverGesture=null;if(g?.[0]===e.pointerId&&Math.hypot(e.clientX-g[1],e.clientY-g[2])>40)clearDust();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&micSession)micFallback();});
 function stopIntro(){
  if(introTimer)window.clearTimeout(introTimer);
  introTimer=0;main.classList.remove('hsBookArrival');skip.hidden=true;
 }
 function startIntro(callback){
  if(!animated||document.visibilityState!=='visible'){callback();return;}
  main.classList.add('hsBookArrival');skip.hidden=false;
  introTimer=window.setTimeout(callback,3200);
 }
 const label=()=>{const l=document.documentElement.lang?.split('-')[0];return l==='en'?'Page ':l==='pl'?'Karta ':'';};
 const setText=(n,t)=>{if(n.textContent!==t)n.textContent=t;};
 function render(){
  main.dataset.hsBookMode=mode;shell.hidden=mode==='cover';
  setText(cover,coverWords[(document.documentElement.lang||'pl').split('-')[0]]||coverWords.pl);
  paintDustControls();
  coverAct.hidden=mode!=='cover';foot.hidden=strip.hidden=mode!=='pages';
  if(imprint)imprint.hidden=mode!=='pages'||index!==0;
  pages.forEach(({sec},i)=>{sec.hidden=mode==='pages'&&i!==index;});
  prev.disabled=bottomPrev.disabled=index===0;
  next.disabled=bottomNext.disabled=index===pages.length-1;
  if(backToGuide){
   const last=index===pages.length-1;
   bottomNext.hidden=last;backToGuide.hidden=!last;
   setText(backToGuide,guideLabels[(document.documentElement.lang||'pl').split('-')[0]]||guideLabels.pl);
  }
  setText(counter,label()+(index+1)+' / '+pages.length);
  setText(chapter,pages[index].heading?.textContent?.trim()||pages[index].sec.getAttribute('aria-label')||'');
  setText(leftSummary,chapter.textContent);
  toc?.querySelectorAll('a[href^="#"]').forEach(a=>{
   const target=byHash(a.hash);
   if(mode==='pages'&&target===index)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
  });
 }
 function byHash(hash){
  try{const id=decodeURIComponent(hash.slice(1));if(!id)return -1;
   const node=document.getElementById(id);
   return node?pages.findIndex(p=>p.sec.contains(node)):-1;
  }catch{return -1;}
 }
 function onChange(){document.dispatchEvent(new CustomEvent('hs-book-page-change'));}
 function paintFace(face,info,isCover=false) {
  if(isCover){
   face.classList.add('hsPhysicalCover');
   face.append(make('p','hsPhysicalKicker','HOME SECURITY'),make('h2',null,hero.querySelector('h1')?.textContent||'Dokumentacja'));
   if(december){
    const art=hero.querySelector('.hsLegalWinterCoverArt')?.cloneNode();
    if(art){art.className='hsLegalWinterLeafCover';face.prepend(art);}
   }
   const stamp=make('div','hsPhysicalStars','✦ ✦ ✦');face.append(stamp,make('p',null,'Podręcznik i dokumenty'));
  }else{
   face.append(make('p','hsPhysicalKicker','HOME SECURITY / DOKUMENTACJA'));
   face.append(make('h2',null,info.heading||'Informacje wstępne'));
   if(december&&info.winter)face.append(winterFigure(info.winter));
   for(const p of info.paras)face.append(make('p',null,p));
  }
 }
 function physicalContent(i) {
  return {heading:pages[i].heading?.textContent?.trim()||'',winter:pages[i].sec.querySelector('[data-hs-winter-art]')?.dataset.hsWinterArt,paras:[...pages[i].sec.querySelectorAll('p,li')].slice(0,4)
        .map(n=>n.textContent.trim()).filter(Boolean)};
 }
 function flip(direction,wasCover,oldPage,newPage){
  spread.querySelector('.hsPhysicalLeaf')?.remove();skipTurn.hidden=true;
  if(!animated)return;
  const leaf=make('div','hsPhysicalLeaf');leaf.dataset.hsFlip=direction;
  if(wasCover)leaf.dataset.hsCoverTurn='true';
  leaf.setAttribute('aria-hidden','true');leaf.inert=true;
  const front=make('div','hsPhysicalFront'),back=make('div','hsPhysicalBack');
  paintFace(front,oldPage,wasCover);paintFace(back,newPage);
  leaf.append(front,back);spread.append(leaf);skipTurn.hidden=false;
  const remove=()=>{leaf.remove();if(!spread.querySelector('.hsPhysicalLeaf'))skipTurn.hidden=true;};
  leaf.addEventListener('animationend',remove,{once:true});
  leaf.addEventListener('animationcancel',remove,{once:true});
  window.setTimeout(()=>{if(!leaf.getAnimations().some(a=>a.playState==='paused'))remove();},3300);
  return leaf;
 }
 function turn(i,moveFocus=true,showAnimation=moveFocus,fromGuide=false){
  if(!fromGuide)stopGuide();
  if(i<0||i>=pages.length||mode==='pages'&&i===index)return;
  const direction=i>=index?'next':'prev',wasCover=mode==='cover',oldPage=physicalContent(index);
  stopIntro();index=i;mode='pages';render();let returnAfter;
  if(showAnimation)returnAfter=flip(direction,wasCover,oldPage,fromGuide?{heading:'',paras:[]}:physicalContent(i));
  const sec=pages[index].sec;
  if(moveFocus){sec.focus({preventScroll:true});strip.scrollIntoView({block:'start',behavior:'instant'});}
  onChange();return returnAfter;
 }
 function showCover(){stopGuide();stopIntro();mode='cover';spread.querySelector('.hsPhysicalLeaf')?.remove();skipTurn.hidden=true;render();if(byHash(location.hash)>=0)history.replaceState(null,'',location.pathname+location.search);open.focus({preventScroll:true});hero.scrollIntoView({block:'start',behavior:'instant'});onChange();}
 let guide=null,recordings;
 const audio=globalThis.speechSynthesis;
 const recordedLocales=new Set(['pl','en','de','fr','es','uk']);
 const audioFolder=new URL('book-narration/',import.meta.url);
 function getRecording(track,folder){
  if(!recordings)recordings=new Map();
  const url=new URL(track+'.json?v=2',folder).href;
  if(!recordings.has(url)){
   recordings.set(url,fetch(url).then(response=>{
    if(!response.ok)throw Error('Missing narration timestamps');
    return response.json();
   }).catch(()=>{recordings.delete(url);return null;}));
  }
  return recordings.get(url);
 }
 function guidedLine(layout){
  guideText.querySelector('.hsBookQuill')?.remove();
  const group=String(layout.group);
  let block=guideText.lastElementChild;
  let line=block?.querySelector('.hsBookGuideLine');
  if(!line||block.dataset.inkGroup!==group){
   block=make('div',layout.heading?'hsBookInkRow hsBookInkHeading':'hsBookInkRow');
   block.dataset.inkGroup=group;line=make('div','hsBookGuideLine');block.append(line);guideText.append(block);
  }else if(line.textContent)line.append(document.createTextNode(' '));
  const written=make('span','hsBookInkText');
  const quill=make('i','hsBookQuill');quill.setAttribute('aria-hidden','true');
  line.append(written,quill);return {written,quill};
 }
 function presentationLayout(g,pageIndex,lines){
  if(g.editorial)return lines.map((_,i)=>({group:i,heading:false}));
  let offset=0,blockCursor=0;
  const blocks=narratableBlocks(pages[pageIndex].sec).map(b=>({heading:b.heading,end:offset+=b.text.normalize('NFC').replace(/\s+/gu,'').length}));
  offset=0;
  return lines.map(line=>{
   while(blockCursor+1<blocks.length&&offset>=blocks[blockCursor].end)blockCursor++;
   const layout={group:blockCursor,heading:blocks[blockCursor]?.heading||false};
   offset+=line.normalize('NFC').replace(/\s+/gu,'').length;
   return layout;
  });
 }
 function writeInk(surface,text,complete=false){
  setText(surface.written,text);
  if(complete)surface.quill.remove();
 }
 const phraseHash=s=>{
  let hash=2166136261;
  for(let i=0;i<s.length;i++)hash=Math.imul(hash^s.charCodeAt(i),16777619);
  return (hash>>>0).toString(16);
 };
 function prepareRecording(g){
  const book=main.dataset.hsLegalBook;
  if(!recordedLocales.has(g.lang)||!/^(polityka-prywatnosci|rodo|regulamin|zasady-korzystania|instrukcja|jak-dziala)$/.test(book))return;
  g.track=book+'-'+g.lang;
  g.editorial=book==='jak-dziala'||g.lang==='pl'||book==='rodo'&&g.lang==='es';
  const folder=g.editorial?new URL('editorial/',audioFolder):audioFolder;
  g.mediaURL=new URL(g.track+'.m4a',folder);
  const media=new Audio();
  g.media=media;media.preload='auto';media.setAttribute('aria-hidden','true');media.dataset.hsHenryAudio='';
  guidedSheet.append(media);media.src=g.mediaURL.href;media.load();
  downloadSound.href=g.mediaURL.href;downloadSound.hidden=true;g.manifest=getRecording(g.track,folder);
  // Open the audio channel on the Start click; keep its gain at zero while the cover opens.
  const AudioContext=window.AudioContext||window.webkitAudioContext;
  if(AudioContext){
   try{
    g.context=new AudioContext();g.gain=g.context.createGain();g.gain.gain.value=0;
    g.context.createMediaElementSource(media).connect(g.gain).connect(g.context.destination);
    void g.context.resume().catch(()=>{});
   }catch{g.gain=null;}
  }
  media.muted=!g.gain;
  try{void media.play().catch(()=>{});}catch{}
 }
 function detachRecording(g){
  const media=g.media;
  if(!media)return;
  media.pause();media.removeAttribute('src');media.load();media.remove();
  if(g.mediaBlob)URL.revokeObjectURL(g.mediaBlob);
  downloadSound.hidden=true;
  try{void g.context?.close().catch(()=>{});}catch{}
 }
 function seekable(media,signal,timeout=3800){
  if(media.readyState>=1&&Number.isFinite(media.duration))return Promise.resolve(true);
  return new Promise(resolve=>{
   let timer;
   const finish=ok=>{
    clearTimeout(timer);
    media.removeEventListener('loadedmetadata',loaded);media.removeEventListener('error',failed);
    signal.removeEventListener('abort',failed);resolve(ok);
   };
   const loaded=()=>finish(true),failed=()=>finish(false);
   media.addEventListener('loadedmetadata',loaded,{once:true});
   media.addEventListener('error',failed,{once:true});
   signal.addEventListener('abort',failed,{once:true});
   timer=setTimeout(failed,timeout);
   if(signal.aborted||media.error)failed();
  });
 }
 function unlockPlayback(g){
  return new Promise(resolve=>{
   const media=g.media,signal=g.controller.signal;
   enableSound.hidden=skipSound.hidden=false;
   const finish=ok=>{
    enableSound.hidden=skipSound.hidden=true;
    enableSound.removeEventListener('click',play);skipSound.removeEventListener('click',skip);
    signal.removeEventListener('abort',skip);resolve(ok);
   };
   const skip=()=>finish(false);
   const play=async()=>{
    try{void g.context?.resume().catch(()=>{});await media.play();finish(true);}
    catch{finish(false);}
   };
   enableSound.addEventListener('click',play,{once:true});
   skipSound.addEventListener('click',skip,{once:true});
   signal.addEventListener('abort',skip,{once:true});
  });
 }
 function audioSeek(media,t,signal){
  if(Math.abs(media.currentTime-t)<.04)return Promise.resolve();
  return new Promise(resolve=>{
   const finish=()=>{clearTimeout(timer);media.removeEventListener('seeked',finish);signal.removeEventListener('abort',finish);resolve();};
   const timer=setTimeout(finish,850);media.addEventListener('seeked',finish,{once:true});signal.addEventListener('abort',finish,{once:true});
   try{media.currentTime=t;}catch{finish();}
  });
 }
 async function loadRecording(g){
  const media=g.media,signal=g.controller.signal;
  if(await seekable(media,signal))return true;
  if(signal.aborted||g.mediaBlob)return false;
  try{
   const response=await fetch(g.mediaURL,{signal});
   if(!response.ok||Number(response.headers.get('content-length'))>10000000)return false;
   const file=await response.blob();
   if(signal.aborted||!file.size||file.size>10000000)return false;
   g.mediaBlob=URL.createObjectURL(file);
   media.src=g.mediaBlob;media.load();
   return seekable(media,signal,7500);
  }catch{return false;}
 }
 async function playRecording(g,i,lines){
  if(!g.media||!lines.length)return false;
  setText(guideStatus,({pl:'Ładuję nagranie…',en:'Loading audio…',de:'Audio wird geladen…',fr:'Chargement de l’audio…',es:'Cargando el audio…',uk:'Завантаження аудіо…'})[g.lang]||'Loading audio…');
  const manifest=await g.manifest;
  if(guide!==g)return false;
  const packet=manifest?.[i],cues=packet?.cues,spoken=packet?.lines,media=g.media,signal=g.controller.signal;
  const unavailable=reason=>{main.dataset.hsNarrationState=reason;g.recording=false;media.pause();if(guide===g&&reason!=='timestamps')downloadSound.hidden=false;return false;};
  const textFingerprint=parts=>parts.join('').normalize('NFC').replace(/\s+/gu,'');
  if(!Array.isArray(cues)||!Array.isArray(spoken)||cues.length!==spoken.length||!cues.every((c,j)=>c[0]===phraseHash(spoken[j]))||textFingerprint(lines)!==textFingerprint(spoken))return unavailable('timestamps');
  // Regional versions of Intl may split sentences differently. Present the exact recorded phrases.
  lines=spoken;const layout=presentationLayout(g,i,lines);
  if(!(await loadRecording(g))||guide!==g)return unavailable('media');
  const beginning=cues[0][1]/1000,end=cues.at(-1)[2]/1000;
  if(!(beginning<=end&&beginning>=0&&end<=media.duration+.5))return unavailable('range');
  g.recording=true;
  if(g.gain)g.gain.gain.value=0;
  await audioSeek(media,beginning,signal);
  if(guide!==g)return unavailable('stopped');
  media.muted=false;
  try{await media.play();}
  catch(error){
   if(error?.name!=='NotAllowedError'||!(await unlockPlayback(g)))return unavailable('playback');
  }
  if(guide!==g)return unavailable('stopped');
  if(g.gain)g.gain.gain.value=1;
  main.dataset.hsNarrationState='playing';downloadSound.hidden=true;
  setText(guideStatus,'');
  return new Promise(resolve=>{
   let idx=0,node=null,timer;
   const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
   const finish=ok=>{
    clearInterval(timer);media.removeEventListener('timeupdate',tick);media.removeEventListener('ended',finishOnEnd);
    media.removeEventListener('error',abort);signal.removeEventListener('abort',abort);
    g.recording=false;media.pause();resolve(ok);
   };
   const abort=()=>finish(false),finishOnEnd=()=>{tick(true);};
   function tick(force=false){
    if(guide!==g){finish(false);return;}
    const now=force===true?end*1000+10:media.currentTime*1000;
    while(idx<lines.length&&now+15>=cues[idx][1]){
     if(!node)node=guidedLine(layout[idx]);
     const [,,stop,words]=cues[idx];
     if(now+15>=stop){
      writeInk(node,lines[idx],true);idx++;node=null;continue;
     }
     let position=0;
     for(let j=0;j<words.length;j++){
      const [starts,last]=words[j];
      if(starts>now+15)break;
      const ends=words[j+1]?.[0]??stop;
      if(now+15>=ends){position=last;continue;}
      position+=Math.floor((last-position)*Math.min(1,Math.max(0,(now+15-starts)/Math.max(25,ends-starts))));
      break;
     }
     writeInk(node,reduce?lines[idx]:lines[idx].slice(0,Math.max(1,position)));
     break;
    }
    const last=guideText.lastElementChild;
    if(last&&last.getBoundingClientRect().bottom>innerHeight-115)last.scrollIntoView({block:'end',behavior:'instant'});
    if(now/1000+.005>=end||force===true)finish(true);
   }
   timer=setInterval(tick,42);
   media.addEventListener('timeupdate',tick);
   media.addEventListener('ended',finishOnEnd);
   media.addEventListener('error',abort);
   signal.addEventListener('abort',abort,{once:true});
   tick();
  });
 }
 const chooseVoice=lang=>{
  const locale=lang.toLowerCase().replace('_','-'),base=locale.split('-')[0];
  const options=audio?.getVoices().filter(v=>v.localService&&v.lang.toLowerCase().split(/[-_]/)[0]===(base==='no'?'nb':base))||[];
  const score=v=> (v.lang.toLowerCase().replace('_','-')===locale?6:0)+(/natural|enhanced|premium|neural/i.test(v.name)?4:0)+(v.default?2:0);
  return options.sort((a,b)=>score(b)-score(a))[0];
 };
 function stopGuide(){
  if(!guide)return;
  const old=guide;guide=null;old.controller.abort();detachRecording(old);audio?.cancel();
  guidedSheet.hidden=true;guideText.replaceChildren();guideStop.hidden=true;guideHere.hidden=false;open.disabled=false;
  delete main.dataset.hsGuideActive;delete main.dataset.hsNarrationState;stopIntro();
 }
 function startGuide(onCover){
  if(guide||onCover&&!dustCleared)return;
  const lang=document.documentElement.lang||'pl';
  if(document.documentElement.dataset.hsLanguageRequested&&document.documentElement.dataset.hsLanguageRequested!==lang){
   setText(mode==='cover'?coverStatus:chapter,'Najpierw wybierz dostępny język albo poczekaj na tłumaczenie.');
   return;
  }
  setText(coverStatus,'');
  const g={controller:new AbortController(),lang,voice:chooseVoice(lang),voiceFailed:false};guide=g;
  prepareRecording(g);
  guideText.replaceChildren();guidedSheet.lang=lang;
  // Queue a cover title in the user's click handler so devices with a gesture gate can start audio.
  if(onCover&&!g.media&&g.voice&&globalThis.SpeechSynthesisUtterance&&animated){
   const title=new SpeechSynthesisUtterance(hero.querySelector('h1')?.textContent?.trim()||'HOME SECURITY');
   title.voice=g.voice;title.lang=g.voice.lang;title.rate=.94;
   try{audio.speak(title);}catch{}
  }
  if(onCover){
   open.disabled=true;hero.scrollIntoView({block:'start',behavior:'instant'});
   startIntro(()=>enterGuide(g,true));
  }else{onChange();enterGuide(g,false);}
 }
 function enterGuide(g,animate){
  if(guide!==g)return;
  stopIntro();g.voice||=chooseVoice(g.lang);
  main.dataset.hsGuideActive='true';guidedSheet.hidden=false;guideHere.hidden=true;guideStop.hidden=false;
  if(mode==='cover')guidePage(g,0,animate);else guidePage(g,index,false);
 }
 function waitForLeaf(leaf,g){
  if(!leaf)return Promise.resolve();
  return new Promise(done=>{
   const signal=g.controller.signal;
   let observer;
   const finish=()=>{clearTimeout(timer);observer?.disconnect();signal.removeEventListener('abort',finish);done();};
   const timer=setTimeout(finish,2300);
   observer=new MutationObserver(()=>{if(!leaf.isConnected)finish();});
   observer.observe(spread,{childList:true});
   signal.addEventListener('abort',finish,{once:true});
  });
 }
 function narratableBlocks(sec){
  const blocks='h2,h3,h4,p,li,dt,dd,blockquote,figcaption,th,td';
  const parts=[...sec.querySelectorAll(blocks)].filter(n=>!n.closest('[data-hs-read]')&&!n.parentElement.closest(blocks))
    .map(n=>({text:n.textContent.replace(/\s+/g,' ').trim(),heading:n.matches('h2,h3,h4')})).filter(x=>x.text);
  if(!parts.length){
   const copy=sec.cloneNode(true);
   copy.querySelectorAll('[data-hs-read],button,svg,script,style').forEach(n=>n.remove());
   const text=copy.textContent.replace(/\s+/g,' ').trim();
   if(text)parts.push({text,heading:false});
  }
  return parts;
 }
 function chunksFor(sec,lang){
  return narratableBlocks(sec).flatMap(({text:part})=>{
   const sentences=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(lang,{granularity:'sentence'}).segment(part)].map(x=>x.segment.trim()):[part];
   return sentences.flatMap(line=>line.match(/.{1,190}(?:\s|$)|.{1,190}/gu)||[]).map(x=>x.trim()).filter(Boolean);
  });
 }
 function revealLine(line,g,layout){
  return new Promise(done=>{
   if(guide!==g){done();return;}
   const signal=g.controller.signal;
   const node=guidedLine(layout);
   const started=performance.now();
   const instant=matchMedia('(prefers-reduced-motion: reduce)').matches;
   const estimated=Math.max(2100,line.length*72);
   let pos=0,ended=false,utterance=null,usingVoice=false,heard=false;
   const show=n=>{pos=Math.max(pos,n);writeInk(node,line.slice(0,pos),pos>=line.length);};
   const finish=(complete)=>{
    if(ended)return;ended=true;clearInterval(timer);signal.removeEventListener('abort',abort);
    if(complete)show(line.length);
    done();
   };
   const abort=()=>finish(false);
   const timer=setInterval(()=>{
    if(guide!==g){finish(false);return;}
    const elapsed=performance.now()-started;
    show(instant?line.length:Math.floor(line.length*Math.min(1,elapsed/estimated)));
    if(!usingVoice&&elapsed>=estimated)finish(true);
    if(usingVoice&&((!heard&&elapsed>3200)||elapsed>Math.max(14500,estimated*2.7))){
     usingVoice=false;g.voiceFailed=true;audio?.cancel();setGuideStatus(g);
    }
   },55);
   if(instant)show(line.length);
   signal.addEventListener('abort',abort,{once:true});
   if(g.voice&&!g.voiceFailed&&globalThis.SpeechSynthesisUtterance){
    utterance=new SpeechSynthesisUtterance(line);utterance.voice=g.voice;utterance.lang=g.voice.lang;utterance.rate=.94;
    utterance.onstart=()=>{heard=true;};
    utterance.onboundary=e=>{heard=true;if(e.charIndex>=0)show(e.charIndex+(e.charLength||1));};
    utterance.onend=()=>{if(usingVoice&&guide===g)finish(true);};
    utterance.onerror=()=>{if(guide===g){usingVoice=false;g.voiceFailed=true;setGuideStatus(g);}};
    usingVoice=true;
    try{audio.speak(utterance);}catch{usingVoice=false;g.voiceFailed=true;setGuideStatus(g);}
   }
  });
 }
 function setGuideStatus(g){
  setText(guideStatus,g.voice&&!g.voiceFailed?'':'Tryb bez głosu: na urządzeniu nie ma dostępnego lektora w tym języku.');
 }
 async function guidePage(g,i,animate){
  if(guide!==g)return;
  guideText.replaceChildren();guideArt.replaceChildren();guideArt.hidden=true;
  const leaf=turn(i,false,animate,true);
  strip.scrollIntoView({block:'start',behavior:'instant'});
  await waitForLeaf(leaf,g);
  if(guide!==g)return;
  const formal=how?[pages[i].sec.querySelector('p')?.textContent?.trim()||''].filter(Boolean):chunksFor(pages[i].sec,g.lang);
  const editorial=g.editorial?(await g.manifest)?.[i]?.lines:null;
  const headingText=editorial||how?pages[i].heading?.textContent?.trim()||'':'';
  guideHeading.hidden=!headingText;setText(guideHeading,headingText);
  if(guide!==g)return;
  if(how||december){
   const image=pages[i].sec.querySelector(how?'[data-hs-book-art]':'[data-hs-winter-art]')?.cloneNode(true);
   if(image){image.removeAttribute('id');guideArt.append(image);guideArt.hidden=false;}
  }
  const lines=Array.isArray(editorial)&&editorial.length?editorial:formal;
  const recorded=await playRecording(g,i,lines);
  if(guide!==g)return;
  if(!recorded)setGuideStatus(g);
  const layout=presentationLayout(g,i,lines);
  if(!recorded)for(const [j,sentence] of lines.entries()){
   if(guide!==g)return;
   await revealLine(sentence,g,layout[j]);
   if(guide!==g)return;
   const line=guideText.lastElementChild;
   if(line&&line.getBoundingClientRect().bottom>innerHeight-115)line.scrollIntoView({block:'end',behavior:'instant'});
  }
  if(i+1<pages.length){void guidePage(g,i+1,true);return;}
  stopGuide();
 }
 open.addEventListener('click',()=>startGuide(true));
 skip.addEventListener('click',()=>{if(guide)enterGuide(guide,false);else turn(0,true,false);});
 guideHere.addEventListener('click',()=>startGuide(false));
 guideStop.addEventListener('click',()=>stopGuide());
 cover.addEventListener('click',showCover);
 for(const b of [prev,bottomPrev])b.addEventListener('click',()=>turn(index-1));
 for(const b of [next,bottomNext])b.addEventListener('click',()=>turn(index+1));
 document.addEventListener('keydown',e=>{
  if(mode!=='pages'||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.closest?.('input,textarea,select,summary,[contenteditable],[data-hs-language]'))return;
  if(getSelection()?.toString())return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();turn(index+(e.key==='ArrowRight'?1:-1));}
 });
 document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[href^="#"]');if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  const found=byHash(a.hash);if(found<0)return;
  e.preventDefault();if(location.hash!==a.hash)history.pushState(null,'',a.hash);
  turn(found,false);
  const target=document.getElementById(decodeURIComponent(a.hash.slice(1)));target?.scrollIntoView({block:'start',behavior:'instant'});
 });
 window.addEventListener('hashchange',()=>{const found=byHash(location.hash);if(found>=0){turn(found,false);document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({block:'start',behavior:'instant'});}});
 article.addEventListener('pointerdown',e=>{
  if(mode!=='pages'||!e.isPrimary||e.button!==0||e.target.closest?.('a,button,select,input,textarea'))return;
  gest={id:e.pointerId,x:e.clientX,y:e.clientY,type:e.pointerType};
 });
 article.addEventListener('pointercancel',()=>{gest=null;});
 article.addEventListener('pointerup',e=>{
  const g=gest;gest=null;
  if(g?.id!==e.pointerId||g.type==='mouse'&&getSelection()?.toString())return;
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  if(Math.abs(dx)>=65&&Math.abs(dx)>Math.abs(dy)*1.6)turn(index+(dx<0?1:-1));
 });
 article.addEventListener('wheel',e=>{
  if(mode!=='pages')return;
  const dx=e.shiftKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX;
  if(Math.abs(dx)<32||(!e.shiftKey&&Math.abs(dx)<Math.abs(e.deltaY)*1.5))return;
  const nextIndex=index+(dx>0?1:-1),now=performance.now();
  if(nextIndex<0||nextIndex>=pages.length)return;
  e.preventDefault();
  if(now-lastWheel<500)return;
  lastWheel=now;turn(nextIndex);
 },{passive:false});
 const translated=new MutationObserver(()=>{stopGuide();setText(coverStatus,'');render();});
 translated.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 window.addEventListener('pagehide',()=>{stopMic();stopGuide();stopIntro();translated.disconnect();},{once:true});
 const deep=byHash(location.hash);
 if(deep>=0){turn(deep,false);requestAnimationFrame(()=>document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({block:'start',behavior:'instant'}));}else render();
}
