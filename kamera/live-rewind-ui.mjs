import { validRewindFrame } from "./core/live-rewind.mjs?v=1";
const make=(tag,props={})=>Object.assign(document.createElement(tag),props);
const stamp=at=>new Date(at*1000).toLocaleTimeString("pl-PL",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
export function mountLiveRewind({ target, read, onReview = () => {} }) {
  const root=make("div",{className:"hsLiveRewind",hidden:true});
  const toggle=make("button",{type:"button",className:"hsLiveRewindToggle",textContent:"Cofnij"});
  const bar=make("div",{className:"hsLiveRewindBar",hidden:true});
  const goLive=make("button",{type:"button",textContent:"Na żywo"});
  const input=make("input",{type:"range",step:"1",disabled:true,ariaLabel:"Cofnij obraz z kamery"});
  const label=make("span",{className:"hsLiveRewindAt",textContent:"Cofanie obrazu"});
  const status=make("span",{className:"hsLiveRewindStatus",role:"status"});
  const picture=make("img",{className:"hsLiveRewindPicture",alt:"Klatka z wybranej sekundy",hidden:true});
  const cover=make("div",{className:"hsLiveRewindCover",hidden:true});
  root.append(toggle,bar);bar.append(input,goLive,label,status);target.append(cover,picture,root);
  let live=false,review=false,serial=0,pending=null,running=false,interval=0;
  function close(){
    if(!review)return;
    review=false;serial++;pending=null;clearInterval(interval);picture.hidden=true;picture.removeAttribute("src");
    target.classList.remove("hsReviewing");cover.hidden=true;
    bar.hidden=true;toggle.hidden=false;onReview(false);
  }
  async function flush(){
    if(running)return;
    running=true;
    try{
      while(pending && review){
        const {at,id}=pending;pending=null;
        try{
          const answer=await read(at);
          if(!review||id!==serial)continue;
          if(answer?.empty){input.disabled=true;status.textContent="Czekam na pierwsze sekundy aktywnego nagrania.";continue;}
          if(!Number.isSafeInteger(answer?.from)||!Number.isSafeInteger(answer?.to)||answer.from>answer.to)throw Error("Nie potwierdzono klatek.");
          input.min=String(answer.from);input.max=String(answer.to);input.disabled=answer.from===answer.to;
          if(at===null){input.value=String(answer.to);label.textContent="Wybierz sekundę";status.textContent="Klatki z ostatnich minut aktywnego nagrania";continue;}
          if(answer.at!==at||!validRewindFrame(answer.image)){
            picture.hidden=true;picture.removeAttribute("src");
            status.textContent="Nie ma klatki z tej sekundy.";continue;
          }
          picture.src=answer.image;picture.hidden=false;label.textContent=stamp(at);status.textContent="";
        }catch(error){
          if(!review||id!==serial)continue;
          if(at===null)input.disabled=true;
          status.textContent=error?.message||"Nie udało się połączyć z buforem kamery.";
        }
      }
    }finally{running=false;if(pending&&review)void flush();}
  }
  function request(at){
    pending={at,id:++serial};void flush();
  }
  toggle.addEventListener("click",()=>{
    if(!live||review)return;review=true;target.classList.add("hsReviewing");toggle.hidden=true;bar.hidden=false;cover.hidden=false;input.disabled=true;
    label.textContent="Cofanie obrazu";status.textContent="Sprawdzam dostępne sekundy…";onReview(true);
    request(null);
    interval=setInterval(()=>{if(input.disabled&&!running)request(null);},5000);
  });
  input.addEventListener("input",()=>{
    if(!review||input.disabled)return;
    const at=Number(input.value);
    label.textContent=stamp(at);
    input.setAttribute("aria-valuetext",stamp(at));
    input.style.setProperty("--hs-rewind-progress",`${100*(at-Number(input.min))/Math.max(1,Number(input.max)-Number(input.min))}%`);
    picture.hidden=true;picture.removeAttribute("src");
    status.textContent="Wczytuję klatkę…";
    request(at);
  });
  goLive.addEventListener("click",close);
  return {close,setAvailable(value){live=Boolean(value);root.hidden=!live;if(!live)close();},get reviewing(){return review;}};
}
