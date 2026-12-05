const CAPABILITIES=Object.freeze({
  live:'Obraz na żywo',audio:'Dźwięk z kamery',
  'settings.preview_zoom':'Zmiana powiększenia podglądu',
  'settings.preview_quality':'Zmiana jakości podglądu',
});
const ID=/^[A-Za-z0-9._:@-]{1,200}$/;
const MAX_MINUTES=43200;
export function guestOwnerRequest({camera,recipient,start,minutes,capabilities},now=Date.now()){
  const recipientId=typeof recipient==='string'?recipient.trim():'';
  if(typeof camera!=='string'||!ID.test(camera)||!ID.test(recipientId)||
     !Number.isInteger(minutes)||minutes<15||minutes>MAX_MINUTES||
     !Array.isArray(capabilities)||!capabilities.length||new Set(capabilities).size!==capabilities.length||
     capabilities.some(x=>!Object.hasOwn(CAPABILITIES,x)))throw new Error('Sprawdź odbiorcę, kamerę, czas i uprawnienia.');
  let startInMinutes=0;
  if(start){
    const from=new Date(start).getTime();
    if(!Number.isFinite(from)||from<now)throw new Error('Ustaw godzinę rozpoczęcia w przyszłości albo wybierz „Od razu”.');
    startInMinutes=Math.ceil((from-now)/60000);
    if(startInMinutes>MAX_MINUTES)throw new Error('Zaplanuj rozpoczęcie w ciągu 30 dni.');
  }
  return {camera,recipient:recipientId,startInMinutes,minutes,capabilities:[...capabilities]};
}
// The host mounts this only in the authenticated, unlocked Windows owner view.
// The backend still authorizes each operation independently.
export function mountGuestOwner(root,{windowsOwner=false,cameras,request=fetch,now=Date.now}={}){
  if(windowsOwner!==true||!root?.ownerDocument||!Array.isArray(cameras)||!cameras.length)return null;
  const d=root.ownerDocument;
  const node=(tag,txt)=>{const e=d.createElement(tag);if(txt)e.textContent=txt;return e;};
  const form=node('form');
  form.append(node('h2','Zaproś gościa'));
  function field(text,el){const l=node('label',text+' ');l.append(el);form.append(l);return el;}
  const camera=field('Kamera',node('select'));
  for(const item of cameras.filter(x=>typeof x?.id==='string'&&ID.test(x.id))){
    const option=node('option',String(item.title??'Kamera'));option.value=item.id;camera.append(option);
  }
  const who=field('Identyfikator konta odbiorcy',node('input'));who.required=true;who.maxLength=200;who.autocomplete='off';
  const start=field('Rozpoczęcie (puste = od razu)',node('input'));start.type='datetime-local';
  const minutes=field('Czas dostępu w minutach',node('input'));minutes.type='number';minutes.min='15';minutes.max=String(MAX_MINUTES);minutes.value='60';
  const group=node('fieldset');group.append(node('legend','Na co pozwalasz?'));
  const switches=new Map();
  for(const [scope,name] of Object.entries(CAPABILITIES)){
    const label=node('label'), box=node('input');box.type='checkbox';
    switches.set(scope,box);label.append(box,d.createTextNode(' '+name));group.append(label);
  }
  form.append(group,node('p','Gość nie nadaje z telefonu i nie dostaje ustawień konta ani nagrywania.'));
  const create=node('button','Utwórz zaproszenie');create.type='submit';form.append(create);
  const state=node('p');state.setAttribute('role','status');
  const code=node('output');
  const revoke=node('button','Cofnij to zaproszenie');revoke.type='button';revoke.hidden=true;
  form.append(state,code,revoke);root.append(form);
  let outstanding=null, busy=false, removed=false;
  async function send(path,body){
    const response=await request(path,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    if(!response.ok)throw new Error('Operacja nie powiodła się.');
    return response.json();
  }
  async function issue(event){
    event.preventDefault();
    if(busy||outstanding||removed)return;
    let payload;
    try{payload=guestOwnerRequest({camera:camera.value,recipient:who.value,start:start.value,minutes:Number(minutes.value),
      capabilities:[...switches].filter(([,box])=>box.checked).map(([scope])=>scope)},now());}
    catch(e){state.textContent=e.message;return;}
    busy=true;create.disabled=true;state.textContent='Tworzę zaproszenie…';
    try{
      const data=await send('/guest/issue',payload);
      if(removed)return;
      const id=data?.invitationId;
      if(typeof id!=='string'||!/^[1-9][0-9]{0,18}$/.test(id))throw new Error('Invalid invitation');
      outstanding=id;
      revoke.hidden=false;
      if(typeof data.manualCode!=='string'||!new RegExp('^'+id+' [0-9]{8}$').test(data.manualCode)){
        state.textContent='Zaproszenie utworzono, ale kod nie jest dostępny. Cofnij je i spróbuj ponownie.';
        return;
      }
      code.textContent=data.manualCode;
      state.textContent='Przekaż kod wyłącznie wybranemu gościowi.';
    }catch{if(!removed)state.textContent='Nie potwierdzono utworzenia zaproszenia. Sprawdź listę zaproszeń przed ponowieniem.';}
    finally{busy=false;create.disabled=Boolean(outstanding);}
  }
  async function withdraw(){
    if(!outstanding||busy||removed)return;
    busy=true;revoke.disabled=true;
    try{
      if((await send('/guest/revoke',{serial:outstanding})).revoked!==true)throw new Error('Not revoked');
      outstanding=null;
      code.textContent='';revoke.hidden=true;
      state.textContent='Dostęp cofnięty.';
    }catch{if(!removed)state.textContent='Nie potwierdzono cofnięcia. Spróbuj ponownie.';}
    finally{busy=false;revoke.disabled=false;create.disabled=Boolean(outstanding);}
  }
  form.addEventListener('submit',issue);revoke.addEventListener('click',withdraw);
  return ()=>{removed=true;code.textContent='';form.remove();};
}
