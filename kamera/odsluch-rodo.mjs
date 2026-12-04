// User-initiated reading; never select a remote voice or send document text yourself.
const panel=document.querySelector('[data-hs-read]');
const article=document.querySelector('[data-hs-readable]');
const api=window.speechSynthesis;
if(panel&&article&&api&&typeof SpeechSynthesisUtterance==='function'){
 const listen=panel.querySelector('[data-listen]');
 const pause=panel.querySelector('[data-pause]');
 const stop=panel.querySelector('[data-stop]');
 const status=panel.querySelector('[role=status]');
 let paused=false,active=null,id=0;
 const setIdle=(message)=>{
   active=null;paused=false;pause.disabled=true;stop.disabled=true;
   pause.textContent='Wstrzymaj';
   status.textContent=message;
 };
 const split=text=>text.match(/.{1,190}(?:[.!?](?=\s|$)|\s|$)|\S+/gu)||[];
 const content=[...article.querySelectorAll('h2,h3,p,li,dt,dd,caption,th,td')]
   .filter(el=>!el.parentElement.closest('li,p,td,th')&&!el.closest('[hidden]'))
   .flatMap(el=>split(el.textContent.replace(/\s+/gu,' ').trim()))
   .map(s=>s.trim()).filter(Boolean);
 listen.addEventListener('click',()=>{
   const voice=api.getVoices().find(v=>v.localService&&/^pl(?:[-_]|$)/i.test(v.lang));
   if(!voice||!content.length){
     setIdle('Brak lokalnego polskiego głosu. W ustawieniach urządzenia możesz dodać głos polski lub użyć systemowego czytnika.');
     return;
   }
   const turn=++id;
   api.cancel();paused=false;pause.textContent='Wstrzymaj';
   pause.disabled=false;stop.disabled=false;status.textContent='Odsłuch dokumentu…';
   const next=index=>{
     if(turn!==id)return;
     if(index===content.length){setIdle('Koniec odsłuchu.');return;}
     const part=new SpeechSynthesisUtterance(content[index]);
     part.lang='pl-PL';part.voice=voice;part.rate=.94;
     part.onend=()=>next(index+1);
     part.onerror=()=>{if(turn===id)setIdle('Nie udało się odczytać dokumentu. Tekst jest dostępny poniżej.');};
     active=part;api.speak(part);
   };
   next(0);
 });
 pause.addEventListener('click',()=>{
   if(!active)return;
   paused=!paused;
   if(paused)api.pause();else api.resume();
   pause.textContent=paused?'Wznów':'Wstrzymaj';
   status.textContent=paused?'Odsłuch wstrzymany.':'Odsłuch dokumentu…';
 });
 const end=()=>{if(active){++id;api.cancel();setIdle('Odsłuch zatrzymany.');}};
 stop.addEventListener('click',end);
 window.addEventListener('pagehide',end);
 panel.hidden=false;
}
