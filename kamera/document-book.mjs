const main=document.querySelector('body.legalPage main');
const article=main?.querySelector(':scope > .legalContent');
const hero=main?.querySelector(':scope > .legalHero');
if(main&&article&&hero){
 const make=(tag,cls,label)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(label)n.textContent=label;return n;};
 const button=(cls,label)=>{const b=make('button',cls,label);b.type='button';return b;};
 const pages=[];let page=null;
 const start=heading=>{
  const sec=make('section','hsBookPage');sec.dataset.hsBookPage='';sec.tabIndex=-1;
  if(heading){if(!heading.id)heading.id='hs-chapter-'+(pages.length+1);sec.setAttribute('aria-labelledby',heading.id);}
  else sec.setAttribute('aria-label','Informacje wstępne');
  pages.push({sec,heading});article.append(sec);return sec;
 };
 const content=[...article.childNodes];const identity=main.querySelector(':scope > .legalIdentity');
 const oldAudio=main.querySelector(':scope > [data-hs-read]');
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
 const coverAct=make('div','hsBookCoverActions');
 const open=button('hsBookOpen','Otwórz książkę');
 const plain=button('hsBookMode','Czytaj całość');
 const skip=button('hsBookMode hsBookSkip','Pomiń animację');skip.hidden=true;
 coverAct.append(open,plain,skip);
 const mark=make('div','hsBookEmblem');mark.setAttribute('aria-hidden','true');
 for(let i=0;i<12;i++){
  const star=make('span',null,'★');star.style.setProperty('--star-rotation',(i*30)+'deg');mark.append(star);
 }
 const notice=make('p','hsBookIndependent','Dokumentacja HOME SECURITY. Nie jest publikacją instytucji Unii Europejskiej.');
 hero.append(mark,coverAct,notice);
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
 strip.append(prev,indexLabel,next,skipTurn);
 const tools=make('div','hsBookTools');
 const cover=button('hsBookMode','Wróć do okładki');
 const all=button('hsBookMode','Czytaj całość');
 const motion=button('hsBookMode hsBookMotion','Animacja kartek');
 const tocToggle=button('hsBookMode hsBookTocToggle','Spis rozdziałów');
 tocToggle.setAttribute('aria-expanded','false');
 tocToggle.addEventListener('click',()=>{const show=spread.classList.toggle('hsBookShowIndex');tocToggle.setAttribute('aria-expanded',String(show));});
 let animated=!matchMedia('(prefers-reduced-motion: reduce)').matches;
 motion.setAttribute('aria-pressed',String(animated));
 motion.addEventListener('click',()=>{animated=!animated;motion.setAttribute('aria-pressed',String(animated));if(!animated){spread.querySelector('.hsPhysicalLeaf')?.remove();skipTurn.hidden=true;}});
 tools.append(cover,all,tocToggle,motion);
 const foot=make('div','hsBookBottom');
 const bottomPrev=button('hsBookArrow hsBookBottomArrow','← Poprzednia karta');
 const bottomNext=button('hsBookArrow hsBookBottomArrow','Następna karta →');
 foot.append(bottomPrev,bottomNext);
 main.append(shell);reading.append(strip,spread,foot,tools);shell.append(reading);
 let mode='cover',index=0,gest=null,lastWheel=0,introTimer=0;
 function stopIntro(){
  if(introTimer)window.clearTimeout(introTimer);
  introTimer=0;main.classList.remove('hsBookArrival');skip.hidden=true;
 }
 function startIntro(){
  if(!animated||mode!=='cover'||document.visibilityState!=='visible')return;
  main.classList.add('hsBookArrival');skip.hidden=false;
  introTimer=window.setTimeout(()=>{if(mode==='cover')turn(0,false,true);else stopIntro();},3900);
 }
 const label=()=>{const l=document.documentElement.lang?.split('-')[0];return l==='en'?'Page ':l==='pl'?'Karta ':'';};
 const setText=(n,t)=>{if(n.textContent!==t)n.textContent=t;};
 function render(){
  main.dataset.hsBookMode=mode;shell.hidden=mode==='cover';
  coverAct.hidden=mode!=='cover';foot.hidden=strip.hidden=mode!=='pages';
  reading.classList.toggle('hsBookFull',mode==='all');
  pages.forEach(({sec},i)=>{sec.hidden=mode==='pages'&&i!==index;});
  prev.disabled=bottomPrev.disabled=index===0;
  next.disabled=bottomNext.disabled=index===pages.length-1;
  setText(counter,label()+(index+1)+' / '+pages.length);
  setText(chapter,pages[index].heading?.textContent?.trim()||pages[index].sec.getAttribute('aria-label')||'');
  setText(leftSummary,chapter.textContent);
  setText(all,mode==='all'?'Wróć do kartek':'Czytaj całość');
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
   const stamp=make('div','hsPhysicalStars','✦ ✦ ✦');face.append(stamp,make('p',null,'Podręcznik i dokumenty'));
  }else{
   face.append(make('p','hsPhysicalKicker','HOME SECURITY / DOKUMENTACJA'));
   face.append(make('h2',null,info.heading||'Informacje wstępne'));
   for(const p of info.paras)face.append(make('p',null,p));
  }
 }
 function physicalContent(i) {
  return {heading:pages[i].heading?.textContent?.trim()||'',paras:[...pages[i].sec.querySelectorAll('p,li')].slice(0,4)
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
  window.setTimeout(()=>{if(!leaf.getAnimations().some(a=>a.playState==='paused'))remove();},9300);
 }
 function turn(i,moveFocus=true,showAnimation=moveFocus){
  if(i<0||i>=pages.length||mode==='pages'&&i===index)return;
  const direction=i>=index?'next':'prev',wasCover=mode==='cover',oldPage=physicalContent(index);
  stopIntro();index=i;mode='pages';render();
  if(showAnimation)flip(direction,wasCover,oldPage,physicalContent(i));
  const sec=pages[index].sec;
  if(moveFocus){sec.focus({preventScroll:true});strip.scrollIntoView({block:'start',behavior:'instant'});}
  onChange();
 }
 function showAll(){stopIntro();mode='all';spread.querySelector('.hsPhysicalLeaf')?.remove();skipTurn.hidden=true;render();article.scrollIntoView({block:'start',behavior:'instant'});onChange();}
 function showCover(){stopIntro();mode='cover';spread.querySelector('.hsPhysicalLeaf')?.remove();skipTurn.hidden=true;render();if(byHash(location.hash)>=0)history.replaceState(null,'',location.pathname+location.search);open.focus({preventScroll:true});hero.scrollIntoView({block:'start',behavior:'instant'});onChange();}
 open.addEventListener('click',()=>turn(0));
 skip.addEventListener('click',()=>{turn(0,true,false);});
 hero.addEventListener('click',e=>{if(mode==='cover'&&!e.target.closest('a,button,input,summary')&&!getSelection()?.toString())turn(0);});
 plain.addEventListener('click',showAll);
 cover.addEventListener('click',showCover);
 all.addEventListener('click',()=>mode==='all'?turn(index):showAll());
 for(const b of [prev,bottomPrev])b.addEventListener('click',()=>turn(index-1));
 for(const b of [next,bottomNext])b.addEventListener('click',()=>turn(index+1));
 document.addEventListener('keydown',e=>{
  if(mode!=='pages'||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.closest?.('input,textarea,select,summary,[contenteditable],[data-hs-language]'))return;
  if(getSelection()?.toString())return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();turn(index+(e.key==='ArrowRight'?1:-1));}
 });
 document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[href^="#"]');if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  const found=byHash(a.hash);if(found<0||mode==='all')return;
  e.preventDefault();if(location.hash!==a.hash)history.pushState(null,'',a.hash);
  turn(found,false);
  const target=document.getElementById(decodeURIComponent(a.hash.slice(1)));target?.scrollIntoView({block:'start',behavior:'instant'});
 });
 window.addEventListener('hashchange',()=>{const found=byHash(location.hash);if(found>=0&&mode!=='all'){turn(found,false);document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({block:'start',behavior:'instant'});}});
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
 const translated=new MutationObserver(render);
 translated.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 window.addEventListener('pagehide',()=>{stopIntro();translated.disconnect();},{once:true});
 const deep=byHash(location.hash);
 if(deep>=0){turn(deep,false);requestAnimationFrame(()=>document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({block:'start',behavior:'instant'}));}else {render();startIntro();}
}
