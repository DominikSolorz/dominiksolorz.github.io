import {autoBookPage,connectBookPreference} from './panel-book-preferences.mjs?v=2';
// Display-only onboarding. Account/PIN gates and existing navigation own their actions.
export const phaseFor = ({app,auth,pin,accessPending,viewer,closed}) =>
 auth ? 'auth' : pin ? 'pin' : app && !accessPending ? (viewer ? 'viewer' : 'panel') : closed ? 'closed' : 'waiting';
export const journeyStoreKey='hs-onboarding-handoff-v1';
export const authSteps={
 accounts:['Wybierz konto','Wybierz konto, którego używasz w HOME SECURITY. Jeśli nie ma go na liście, wybierz „Użyj innego konta”.'],
 login:['Zaloguj się','Użyj swojej zwykłej metody logowania. Przy logowaniu hasłem pomoc znajdziesz pod „Nie pamiętasz hasła?”. Jeśli wracasz z Google, poczekaj na ten ekran.'],
 register:['Utwórz konto','Wypełnij formularz i przeczytaj dokumenty przed akceptacją. W następnym kroku sprawdź, czy potrzebne jest potwierdzenie adresu.'],
 confirm:['Sprawdź wiadomość e-mail','Otwórz wiadomość z potwierdzeniem. Jeśli jej nie widać, sprawdź Spam i czy adres został wpisany poprawnie.'],
 'forgot-password':['Odzyskaj hasło','Wpisz adres konta i otwórz otrzymany link. Zmiana hasła nie zmienia PIN-u.'],
 'reset-password':['Ustaw nowe hasło','Zapisz nowe hasło, a potem zaloguj się nim. Przy wejściu do panelu nadal użyjesz swojego PIN-u.'],
 profile:['Uzupełnij profil','Wypełnij tylko pola wymagane przez formularz. Po zapisaniu przejdziesz do wyboru urządzenia lub PIN-u.'],
 device:['Wybierz urządzenie','Wybierz komputer albo telefon, którego teraz używasz. To zmienia wygląd panelu, nie uprawnienia ani źródło obrazu.'],
 pin:['Ustaw PIN','Wybierz PIN, który zapamiętasz. Nie podawaj go w zgłoszeniach ani w wiadomościach.']
};
export const bookPages=[
 ['Witaj w panelu','To ostatnia księga. Zacznij od Monitoringu albo przejdź prosto do zakładki Nagrania. Jeśli czegoś brakuje, zaglądaj do pomocy z każdej karty.'],
 ['Monitoring','Tutaj sprawdzisz aktualny obraz. Nadaje komputer z Windows z uruchomionym HOME SECURITY. Telefon i przeglądarka tylko odbierają obraz.','live','Otwórz Monitoring'],
 ['Nagrania','Wybierz dzień lub godzinę i otwórz plik. Jeśli lista jest pusta, sprawdź na komputerze, czy nagrywanie zostało włączone i czy plik zapisał się w wybranym folderze.','archive','Otwórz Nagrania'],
 ['Zdarzenia','Jeśli opcja jest dostępna na tym urządzeniu, otwórz Zdarzenia, by sprawdzić wykrytą aktywność. Sama pozycja na liście nie potwierdza, że powstał plik.','events','Otwórz Zdarzenia'],
 ['Nie ma obrazu?','Sprawdź najpierw, czy komputer z kamerą jest włączony, ma internet i pokazuje obraz w programie. Potem wróć do Monitoringu. Jeśli to nie pomoże, w zgłoszeniu podaj godzinę i komunikat błędu, ale nigdy PIN ani hasło.','live','Wróć do Monitoringu']
];
const viewerPages=[
 ['Podgląd gościa','Oglądasz obraz udostępniony przez właściciela. Ten ekran nie daje dostępu do ustawień ani do prywatnego archiwum.','live','Wróć do podglądu'],
 ['Nie ma obrazu?','Sprawdź swoje połączenie. Jeśli podgląd dalej nie działa, poproś właściciela o sprawdzenie kamery, transmisji i tego, czy dostęp jest nadal ważny.','live','Wróć do podglądu']
];
if(typeof document!=='undefined'){
 const auth=document.getElementById('authDialog'), lock=document.getElementById('lock'), app=document.getElementById('app');
 if(auth&&lock&&app){
  const home=document.getElementById('publicHome'), origin=location.href;
  const params=new URL(origin).searchParams;
  const neonRegistration=params.get('auth')==='register'&&params.get('konto')==='neon';
  const viewer=/^cam-[a-f0-9]{32}$/i.test(params.get('odbiorca')||'');
  const pages=viewer?viewerPages:bookPages;
  const december=new Date().getMonth()===11;
  const make=(tag,cls,label)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(label)n.textContent=label;return n};
  const link=(text,url,newTab=false)=>{const a=make('a','hsJourneyLink',text);a.href=url;if(newTab){a.target='_blank';a.rel='noopener';}return a};
  const action=(text,fn)=>{const b=make('button','hsJourneyButton',text);b.type='button';b.addEventListener('click',fn);return b};
  const info=(title,text,help=true)=>{
   const region=make('aside','hsJourneyHint'), h=make('strong','',title),p=make('p','',text);
   if(december){
    const smallArt=make('img','hsJourneyHintArt');smallArt.alt='';smallArt.width=52;smallArt.height=52;smallArt.loading='lazy';
    smallArt.src=new URL('assets/december-key.webp',import.meta.url).href;region.append(smallArt);
   }
   region.append(h,p);if(help)region.append(link('Pomoc i instrukcja','pomoc.html',true));return {region,h,p};
  };
  const boot=document.getElementById('boot');
  const early=info('Księga II · Konto','Najpierw potwierdź dostęp do konta. Następnie odblokuj panel PIN-em.');
  early.region.id='hsJourneyAuth';auth.querySelector('.authBrand')?.after(early.region);
  const pin=info('Księga II · PIN','Wpisz swój PIN. Przy 4 cyfrach zatwierdź strzałką. Po pierwszym odblokowaniu przewodnik pokaże Ci panel.');
  pin.region.id='hsJourneyPin';lock.querySelector('.mobilePinHint')?.after(pin.region);
  const resume=info('Wróć do swojego konta','Logowanie zostało zamknięte. Możesz do niego wrócić albo zacząć od strony głównej.');
  resume.region.id='hsJourneyResume';resume.region.hidden=true;
  const reopen=new URL('panel.html',origin);reopen.search='?auth=login&prowadzenie=1';
  if(params.get('konto')==='neon')reopen.searchParams.set('konto','neon');
  resume.region.append(link('Wróć do logowania',reopen.href),link('Strona główna','./'));
  auth.after(resume.region);
  let requested=params.get('prowadzenie')==='1', prefs=null, enteredPanel=false, launched=false, bookQueue=0, panelGeneration=0;
  try{
   if(requested&&!viewer)sessionStorage.setItem(journeyStoreKey,'1');
   else requested=!viewer&&sessionStorage.getItem(journeyStoreKey)==='1';
  }catch{}
  const accountCard=auth.querySelector('.authCard');
  const loginURL=new URL('panel.html',origin);loginURL.search='?auth=login&konto=neon&prowadzenie=1';
  const register=make('section','hsAccountInvitation');register.hidden=true;register.setAttribute('aria-labelledby','hsAccountInviteTitle');
  const registerTitle=make('h2','', 'Załóż konto');registerTitle.id='hsAccountInviteTitle';
  register.append(registerTitle,make('p','','Nowe konta wymagają potwierdzenia dostępu. Skontaktuj się z administratorem. Nie podawaj hasła ani PIN-u. Gdy konto będzie gotowe, zaloguj się przez powiązane konto Google.'),link('Kontakt w sprawie dostępu','kontakt.html'),link('Mam już konto',loginURL.href));
  accountCard?.append(register);
  const backToChoice=link('Wróć do wyboru konta','./#hs-konto');backToChoice.hidden=true;accountCard?.append(backToChoice);
  const dialog=make('dialog','hsJourneyDialog');dialog.setAttribute('aria-labelledby','hsJourneyTitle');
  const book=make('div','hsJourneyBook'), header=make('div','hsJourneyHeader');
  if(december)dialog.dataset.hsSeason='december';
  const title=make('h2','');title.id='hsJourneyTitle';
  const chapterArt=make('figure','hsJourneyChapterArt');chapterArt.hidden=true;chapterArt.setAttribute('aria-hidden','true');
  const chapterImage=make('img','');chapterImage.alt='';chapterImage.draggable=false;chapterImage.width=360;chapterImage.height=360;chapterArt.append(chapterImage);
  const pictures=['home','home','archive','archive','help'];
  const para=make('p','hsJourneyProse'), page=make('p','hsJourneyCounter');page.setAttribute('aria-live','polite');
  const navMessage=make('p','hsJourneyProse','Ta zakładka nie jest dostępna na tym ekranie. Wybierz pomoc lub wróć do przewodnika.');navMessage.hidden=true;navMessage.setAttribute('role','status');
  const footer=make('div','hsJourneyActions');
  let index=0, focusReturn=null, seenAuth=false, lastPhase='waiting', lastAuthKey='', coverSeen=false, leaf=null;
  const unmark=()=>{
   requested=false;intro.hidden=true;
   try{sessionStorage.removeItem(journeyStoreKey)}catch{}
   const url=new URL(location.href);if(url.searchParams.get('prowadzenie')==='1'){
    url.searchParams.delete('prowadzenie');history.replaceState(history.state,'',url);
   }
  };
  const persist=(change)=>{
   if(!prefs)return;
   const source=prefs, next=++bookQueue;
   source.save(change).then(()=>{
    if(source!==prefs)return;
    Object.assign(source.preference,change);
    if(next===bookQueue)choiceStatus.textContent=Object.hasOwn(change,'show_mode')?'Zapisano wybór na Twoim koncie.':'';
   }).catch(()=>{if(source===prefs&&next===bookQueue)choiceStatus.textContent='Nie udało się zapisać ustawienia ani postępu. Spróbuj ponownie.';});
  };
  const close=(restore=true,finish=false)=>{
   if(!dialog.open)return;
   if(finish)persist({finished:true,last_page:0});
   leaf?.remove();leaf=null;
   if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');
   if(restore&&focusReturn?.isConnected&&!focusReturn.closest('[hidden]'))focusReturn.focus({preventScroll:true});
  };
  const phase=()=>phaseFor({app:!app.hidden,auth:!auth.hidden,pin:!lock.hidden,accessPending:document.body.classList.contains('accessPending'),viewer,closed:seenAuth&&home?.hidden===true&&!(boot&&!boot.hidden)});
  const route=to=>{
   if(!['panel','viewer'].includes(phase()))return;
   const mobile={live:'home',archive:'recordings',events:'alerts'}[to],desktop={live:'live',archive:'archive',events:'events'}[to];
   let control=null;
   const desktopControl=desktop&&document.querySelector(`button[data-desktop-view="${desktop}"]`);
   const mobileMode=document.body.classList.contains('mobileOwnerMode');
   const mobileControl=mobile&&document.querySelector(`[data-hs-tab="${mobile}"],[data-open-mobile-view="${mobile}"]`)|| (to==='events'?document.getElementById('hsPhoneBell'):null);
   if(mobileMode&&mobile){
    control=mobileControl;
    if(window.hsMobileNavigate?.(mobile)!==true){
     if(!control){navMessage.hidden=false;return;}
     close(false,true);control.click();
    }
   }else if(desktopControl){control=desktopControl;close(false,true);control.click();}
   else if(to==='archive'&&!viewer){close(false,true);document.dispatchEvent(new Event('hs-open-recordings'));}
   else if(to==='live'){close(false,true);if(!viewer)document.dispatchEvent(new Event('hs-close-recordings'));}
   else {navMessage.hidden=false;return;}
   close(false);
   const stage=document.getElementById(to==='live'?'stage':'dvrCard');
   if(control?.getClientRects().length)control.focus({preventScroll:true});
   else if(stage?.getClientRects().length){stage.setAttribute('tabindex','-1');stage.focus({preventScroll:true});stage.scrollIntoView({block:'nearest'});}
   else trigger.focus({preventScroll:true});
  };
  const move=(to,animate=true)=>{
   if(to<0||to>=pages.length)return;
   const back=to<index,old=index;
   leaf?.remove();leaf=null;
   let sheet=null;
   if(animate&&old!==to&&book.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    sheet=make('div','hsJourneyPaperLeaf');
    sheet.setAttribute('aria-hidden','true');sheet.inert=true;
    sheet.append(title.cloneNode(true));
    sheet.firstElementChild.removeAttribute('id');
    if(!chapterArt.hidden)sheet.append(chapterArt.cloneNode(true));
    sheet.append(para.cloneNode(true));
   }
   index=to;navMessage.hidden=true;
   if(dialog.open)persist({last_page:index,finished:false});
   chapterArt.hidden=!december;
   if(december){
    const picture=viewer?(to===0?'home':'help'):pictures[to];
    chapterImage.src=new URL('assets/december-'+picture+'.webp',import.meta.url).href;
   }
   const [label,body,target,cta]=pages[index];
   page.textContent=`Karta ${index+1} z ${pages.length}`;title.textContent=label;para.textContent=body;
   go.hidden=!target;go.dataset.to=target||'';go.textContent=cta||'';
   prev.disabled=index===0;next.disabled=index===pages.length-1;
   if(sheet){
    book.append(sheet);leaf=sheet;
    if(back)sheet.style.transformOrigin='100% 50%';
    sheet.animate([{transform:'rotateY(0)'},{transform:back?'rotateY(160deg)':'rotateY(-160deg)',opacity:.12}],{duration:1650,easing:'cubic-bezier(.36,.03,.24,1)'}).finished.catch(()=>{}).finally(()=>{sheet.remove();if(leaf===sheet)leaf=null;});
   }
  };
  const go=action('Otwórz',()=>route(go.dataset.to));
  const prev=action('← Poprzednia',()=>move(index-1)), next=action('Następna →',()=>move(index+1));
  const seasonalCover=make('section','hsJourneyWinterCover');seasonalCover.hidden=true;
  const coverTitle=make('h2','hsJourneyWinterTitle','Zimowa księga');coverTitle.id='hsJourneyWinterTitle';
  const coverKicker=make('p','hsJourneyWinterKicker','KSIĘGA III · PANEL HOME SECURITY');
  const coverArt=make('img','hsJourneyWinterArt');coverArt.alt='';coverArt.width=704;coverArt.height=880;
  const begin=action('Otwórz książkę',()=>{
   if(!dialog.open||seasonalCover.hidden)return;
   coverSeen=true;seasonalCover.hidden=true;book.hidden=false;delete dialog.dataset.hsCover;
   dialog.setAttribute('aria-labelledby','hsJourneyTitle');
   move(0,false);
   if(book.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const movingLeaf=make('div','hsJourneyWinterLeaf');movingLeaf.setAttribute('aria-hidden','true');
    movingLeaf.append(coverArt.cloneNode());book.append(movingLeaf);leaf=movingLeaf;
    const turn=movingLeaf.animate([{transform:'rotateY(0)'},{transform:'rotateY(-165deg)',opacity:.15}],{duration:1650,easing:'cubic-bezier(.36,.03,.24,1)'});
    turn.finished.catch(()=>{}).finally(()=>{movingLeaf.remove();if(leaf===movingLeaf)leaf=null;});
   }
   title.focus({preventScroll:true});
  });
  seasonalCover.append(coverKicker,coverTitle,coverArt,begin);
  const open=(at,from)=>{
   if(!['panel','viewer'].includes(phase())||dialog.open)return;
   focusReturn=from;unmark();move(at,false);
   const sealed=december&&!viewer&&!coverSeen&&at===0;
   seasonalCover.hidden=!sealed;book.hidden=sealed;
   if(sealed)dialog.dataset.hsCover='sealed';else delete dialog.dataset.hsCover;
   if(sealed&&!coverArt.hasAttribute('src')){
    coverArt.addEventListener('error',()=>{coverArt.src=new URL('assets/december-book.svg',import.meta.url).href;},{once:true});
    coverArt.src=new URL('assets/december-book-cover.webp',import.meta.url).href;
   }
   dialog.setAttribute('aria-labelledby',sealed?'hsJourneyWinterTitle':'hsJourneyTitle');
   if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
   title.setAttribute('tabindex','-1');if(sealed)begin.focus();else title.focus();

  };
  const exit=action('',()=>close(true,true));exit.classList.add('hsJourneyClose');exit.setAttribute('aria-label','Zamknij');
  const closeGlyph=make('span','hsJourneyCloseGlyph','×');closeGlyph.setAttribute('aria-hidden','true');
  exit.append(make('span','hsJourneyCloseText','Zamknij'),closeGlyph);
  header.append(page,exit);
  footer.append(prev,next,go,link('Pomoc i instrukcja','pomoc.html',true));
  book.append(title,chapterArt,para,navMessage,footer);dialog.append(header,seasonalCover,book);
  dialog.addEventListener('cancel',e=>{e.preventDefault();close(true,true);});
  let swipe=null;
  book.addEventListener('pointerdown',e=>{if(e.isPrimary&&!e.target.closest?.('button,a')&&!book.hidden)swipe=[e.pointerId,e.clientX,e.clientY];});
  book.addEventListener('pointercancel',()=>{swipe=null;});
  book.addEventListener('pointerup',e=>{
   const g=swipe;swipe=null;if(g?.[0]!==e.pointerId||e.pointerType==='mouse'&&getSelection()?.toString())return;
   const dx=e.clientX-g[1],dy=e.clientY-g[2];
   if(Math.abs(dx)>=58&&Math.abs(dx)>Math.abs(dy)*1.5)move(index+(dx<0?1:-1));
  });
  dialog.addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();if(!seasonalCover.hidden){if(e.key==='ArrowRight')begin.click();return;}move(index+(e.key==='ArrowRight'?1:-1));}
   if(e.key==='Escape'){e.preventDefault();close(true,true);}
  });
  const entry=make('aside','hsJourneyDock');
  const intro=make('p','hsJourneyIntro','Księga III. Pokażę Ci, od czego zacząć w panelu.');intro.hidden=true;
  const trigger=action('Otwórz przewodnik',e=>open(index,e.currentTarget));trigger.setAttribute('aria-haspopup','dialog');
  const helpButton=action('Nie ma obrazu?',e=>open(pages.length-1,e.currentTarget));helpButton.setAttribute('aria-haspopup','dialog');
  const preferenceEntry=make('details','hsJourneyPreference');preferenceEntry.hidden=true;
  const preferenceLabel=make('label','','Kiedy pokazywać przewodnik?');
  const select=make('select','');select.setAttribute('aria-label','Kiedy pokazywać przewodnik?');
  for(const [key,text] of [['once','Tylko za pierwszym razem'],['always','Po każdym odblokowaniu panelu'],['manual','Tylko gdy sam go otworzę']]){
   const option=make('option','',text);option.value=key;select.append(option);
  }
  select.addEventListener('change',()=>persist({show_mode:select.value}));
  const choiceStatus=make('small','hsJourneyPreferenceStatus');choiceStatus.setAttribute('role','status');
  preferenceLabel.append(select);preferenceEntry.append(make('summary','','Ustawienia przewodnika'),preferenceLabel,choiceStatus);
  entry.append(intro,trigger,helpButton,preferenceEntry);
  // A sibling of the camera area: never an overlay over video, REC or the PIN keypad.
  app.prepend(entry);document.body.append(dialog);
  const update=()=>{
   const state=phase();
   if(state==='auth'){
    seenAuth=true;
    const steps=[...auth.querySelectorAll('[data-auth-step]:not([hidden])')];
    const key=steps.find(n=>n.matches('form,section'))?.dataset.authStep||steps[0]?.dataset.authStep||'login';
    if(key!==lastAuthKey){
     lastAuthKey=key;const [label,text]=authSteps[key]||authSteps.login;
     const invite=neonRegistration&&['login','accounts'].includes(key);
     accountCard?.toggleAttribute('data-hs-invitation',invite);
     register.hidden=!invite;
     early.h.textContent='Księga II · '+(invite?'Rejestracja':label);
     early.p.textContent=invite?'Jak uzyskać dostęp do HOME SECURITY.':key==='login'&&!auth.querySelector('#loginForm:not([hidden])')?'Potwierdź powiązane konto w Google, a potem wpisz PIN.':text;
    }
    accountCard?.toggleAttribute('data-hs-account-book',requested&&!viewer);
    // Changing a reflected attribute to the same value still notifies the auth observer.
    const hideBackToChoice=!requested||viewer;
    if(backToChoice.hidden!==hideBackToChoice)backToChoice.hidden=hideBackToChoice;
   }
   entry.hidden=!(state==='panel'||state==='viewer');
   intro.hidden=true;
   if(state==='panel'&&!enteredPanel){
    enteredPanel=true;
    const generation=++panelGeneration;
    connectBookPreference().then(source=>{
     if(generation!==panelGeneration||!enteredPanel||phase()!=='panel'||!source)return;
     prefs=source;select.value=source.preference.show_mode;preferenceEntry.hidden=false;
     const at=autoBookPage({preference:source.preference,shown:launched,open:dialog.open});
     if(at!==null){
      launched=true;open(Math.min(at,pages.length-1),trigger);
     }
    }).catch(()=>{ /* The handbook is still available manually. */ });
   }else if(state!=='panel'&&enteredPanel){
    ++panelGeneration;enteredPanel=false;launched=false;prefs=null;preferenceEntry.hidden=true;
   }
   resume.region.hidden=state!=='closed';
   if(state!==lastPhase&&!['panel','viewer'].includes(state))close(false);
   lastPhase=state;
  };
  const observer=new MutationObserver(update);
  [app,lock,auth,document.body,home,boot].filter(Boolean).forEach(n=>observer.observe(n,{attributes:true,attributeFilter:['hidden','class'],subtree:n===auth}));
  window.addEventListener('pagehide',e=>{if(!e.persisted){observer.disconnect();close(false);}},{once:true});
  update();
 }
}
