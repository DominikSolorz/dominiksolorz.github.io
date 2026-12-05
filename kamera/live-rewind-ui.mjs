import { validRewindFrame } from "./core/live-rewind.mjs?v=3";
const make=(tag,props={})=>Object.assign(document.createElement(tag),props);
const stamp=at=>new Date(at*1000).toLocaleTimeString("pl-PL",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
export function mountLiveRewind({ target, read, onReview = () => {}, onArchive = null }) {
  const root=make("div",{className:"hsLiveRewind",hidden:true});
  const toggle=make("button",{type:"button",className:"hsLiveRewindToggle",textContent:"Cofnij"});
  const bar=make("div",{className:"hsLiveRewindBar",hidden:true});
  const goLive=make("button",{type:"button",textContent:"Na żywo"});
  const goArchive=make("button",{type:"button",className:"hsRewindArchive",textContent:"Starsze nagrania",hidden:true});
  const input=make("input",{type:"range",step:"1",disabled:true,ariaLabel:"Cofnij obraz z kamery"});
  const label=make("span",{className:"hsLiveRewindAt",textContent:"Cofanie obrazu"});
  const status=make("span",{className:"hsLiveRewindStatus",role:"status"});
  const picture=make("img",{className:"hsLiveRewindPicture",alt:"Klatka z wybranej sekundy",hidden:true});
  const cover=make("div",{className:"hsLiveRewindCover",hidden:true});
  root.append(toggle,bar);bar.append(input,goLive,label,goArchive,status);target.append(cover,picture,root);
  let live=false,review=false,serial=0,pending=null,running=false,interval=0,usable=false,lastRequest=0;
  function paint(){
    root.classList.toggle("hsReviewOpen",review);
    toggle.hidden=usable||review;
    bar.hidden=!usable&&!review;
    goLive.hidden=!review;
    goArchive.hidden=!review||!onArchive;
  }
  function reviewStart(){
    if(review)return;
    review=true;target.classList.add("hsReviewing");paint();onReview(true);
  }
  function close(){
    if(!review)return;
    review=false;serial++;pending=null;picture.hidden=true;picture.removeAttribute("src");
    target.classList.remove("hsReviewing");cover.hidden=true;onReview(false);
    if(usable){input.value=input.max;input.style.setProperty("--hs-rewind-progress","100%");}
    label.textContent="Na żywo";status.textContent="";paint();
  }
  async function flush(){
    if(running)return;
    running=true;
    try{
      while(pending && live){
        const {at,id}=pending;pending=null;
        try{
          const wait=145-(Date.now()-lastRequest);
          if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait));
          if(!live||id!==serial)continue;
          lastRequest=Date.now();
          const answer=await read(at);
          if(!live||id!==serial)continue;
          if(answer?.empty){usable=false;input.disabled=true;paint();picture.hidden=true;cover.hidden=true;status.textContent=answer.limited?"Nie można zapisać klatek podglądu na komputerze. Pokazuję obraz na żywo.":"Czekam na pierwsze sekundy aktywnego nagrania. Poniżej jest obraz na żywo.";continue;}
          if(!Number.isSafeInteger(answer?.from)||!Number.isSafeInteger(answer?.to)||answer.from>=answer.to){
            if(answer?.from===answer?.to&&Number.isSafeInteger(answer?.to)){usable=false;paint();continue;}
            throw Error("Nie potwierdzono klatek.");
          }
          const keepSelection=review&&usable&&at===null&&Number(input.value)>=answer.from;
          usable=true;input.min=String(answer.from);input.max=String(answer.to);input.disabled=false;paint();
          if(at===null){
            if(keepSelection){
              input.style.setProperty("--hs-rewind-progress",`${100*(Number(input.value)-answer.from)/Math.max(1,answer.to-answer.from)}%`);
              return;
            }
            if(review){picture.hidden=true;cover.hidden=true;picture.removeAttribute("src");}
            input.value=String(answer.to);input.style.setProperty("--hs-rewind-progress","100%");
            label.textContent=review?"Wybierz sekundę":"Na żywo";
            status.textContent=answer.limited?"Nie udało się dodać części klatek.":review?"Klatki bieżącego nagrania":"";
            continue;
          }
          if(answer.at!==at||!validRewindFrame(answer.image)){
            picture.hidden=true;cover.hidden=true;picture.removeAttribute("src");
            status.textContent="Brak klatki z tej sekundy. Pokazuję obraz na żywo.";continue;
          }
          picture.src=answer.image;picture.hidden=false;cover.hidden=false;label.textContent=stamp(at);status.textContent="";
        }catch(error){
          if(!live||id!==serial)continue;
          if(at===null){usable=false;input.disabled=true;paint();}
          if(review){picture.hidden=true;cover.hidden=true;status.textContent=(error?.message||"Nie udało się połączyć z buforem kamery.")+" Pokazuję obraz na żywo.";}
          else toggle.title=error?.message||"Bufor nie jest gotowy";
        }
      }
    }finally{running=false;if(pending&&live)void flush();}
  }
  function request(at){pending={at,id:++serial};void flush();}
  toggle.addEventListener("click",()=>{
    if(!live||review)return;reviewStart();input.disabled=true;
    label.textContent="Cofanie obrazu";status.textContent="Sprawdzam dostępne sekundy…";request(null);
  });
  input.addEventListener("input",()=>{
    if(!live||input.disabled)return;
    reviewStart();
    const at=Number(input.value);
    label.textContent=stamp(at);
    input.setAttribute("aria-valuetext",stamp(at));
    input.style.setProperty("--hs-rewind-progress",`${100*(at-Number(input.min))/Math.max(1,Number(input.max)-Number(input.min))}%`);
    status.textContent="Wczytuję klatkę…";request(at);
  });
  goLive.addEventListener("click",close);
  goArchive.addEventListener("click",()=>{close();onArchive?.();});
  return {close,setAvailable(value){
    const next=Boolean(value);if(live===next)return;
    live=next;root.hidden=!live;
    clearInterval(interval);
    if(live){
      request(null);interval=setInterval(()=>{if(!running&&!pending)request(null);},6500);
    }else{
      close();serial++;pending=null;usable=false;input.disabled=true;paint();
    }
  },get reviewing(){return review;}};
}
