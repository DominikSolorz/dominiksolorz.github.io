const QR=/^v1\.[1-9][0-9]{0,18}\.[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/;
const MANUAL=/^([1-9][0-9]{0,18})[ -]?([0-9]{8})$/;
// Call before analytics, routing or redirects and never persist the returned token.
export function consumeInviteFragment(win){
  const u=new URL(win.location.href);
  if(!u.hash.startsWith('#invite='))return null;
  const token=u.hash.slice(8);
  try{win.history.replaceState(win.history.state,'',u.pathname+u.search);}catch{return null;}
  return QR.test(token)?token:null;
}
export function normalizeGuestCode(input,qr){
  if(typeof input==='string'&&input.trim()){
    const m=MANUAL.exec(input.trim());
    return m?{method:'manual',code:m[1]+' '+m[2]}:null;
  }
  return typeof qr==='string'&&QR.test(qr)?{method:'qr',code:qr}:null;
}
const checks=[
 ['terms','Akceptuję regulamin','Regulamin'],
 ['privacy','Zapoznałem się z polityką prywatności','Polityka prywatności'],
 ['notice','Zapoznałem się z informacją RODO','Informacja RODO'],
];
export function mountGuestReceiver(root,{signedIn=false,documents,qr=null,request=fetch,onAccepted=()=>{},now=Date.now}={}){
  if(signedIn!==true||!root?.ownerDocument)return null;
  const d=root.ownerDocument;
  const node=(tag,text)=>{const a=d.createElement(tag);if(text)a.textContent=text;return a;};
  const form=node('form');form.append(node('h2','Przyjmij zaproszenie do kamery'));
  const options=[];
  for(const [kind,label,title] of checks){
    const doc=documents?.[kind];
    if(typeof doc?.url!=='string'||typeof doc?.version!=='string'||!doc.version.trim()||doc.version.length>80)return null;
    let url;
    try{url=new URL(doc.url,d.URL);}catch{return null;}
    if(url.origin!==new URL(d.URL).origin||!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash)return null;
    options.push({kind,label,title,url:url.href,version:doc.version});
  }
  const qrPending=normalizeGuestCode('',qr)!==null;
  if(qrPending)form.append(node('p','Wczytano zaproszenie z QR. Możesz też wpisać kod ręcznie.'));
  const label=node('label','Kod zaproszenia '),code=node('input');code.type='password';code.inputMode='numeric';
  code.autocomplete='off';code.maxLength=28;label.append(code);form.append(label);
  const boxes=[];
  for(const doc of options){
    const p=node('p'),a=node('a',doc.title);a.href=doc.url;a.target='_blank';a.rel='noopener noreferrer';
    const l=node('label'),input=node('input');input.type='checkbox';
    l.append(input,d.createTextNode(' '+doc.label));p.append(a,d.createTextNode(' '),l);form.append(p);boxes.push(input);
  }
  const btn=node('button','Przyjmij zaproszenie');btn.type='submit';btn.disabled=true;
  const status=node('p');status.setAttribute('role','status');
  form.append(btn,status);root.append(form);
  let busy=false,accepted=false,removed=false,token=qrPending?qr:null;
  function refresh(){btn.disabled=removed||busy||accepted||!boxes.every(b=>b.checked)||!normalizeGuestCode(code.value,token);}
  form.addEventListener('input',refresh);
  form.addEventListener('change',refresh);
  form.addEventListener('submit',async e=>{
    e.preventDefault();refresh();
    if(btn.disabled)return;
    const chosen=normalizeGuestCode(code.value,token);
    busy=true;refresh();status.textContent='Sprawdzam zaproszenie…';
    try{
      const data={...chosen,terms:options[0].version,privacy:options[1].version,notice:options[2].version,
        termsAccepted:true,privacyAcknowledged:true,noticeAcknowledged:true};
      const response=await request('/guest/accept',{method:'POST',credentials:'same-origin',cache:'no-store',
        redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
      if(!response.ok){
        status.textContent=response.status===429?'Za dużo prób. Spróbuj później.':'Nie można przyjąć zaproszenia na tym koncie. Sprawdź kod lub poproś właściciela o nowe.';
        return;
      }
      const result=await response.json();
      const start=Date.parse(result.access_from),end=Date.parse(result.access_until);
      if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||end<=now()||!Array.isArray(result.capabilities))throw new Error('Bad grant response');
      if(removed)return;
      accepted=true;token=null;code.value='';
      status.textContent=start>now()
        ?'Zaproszenie przyjęte. Dostęp od '+new Intl.DateTimeFormat('pl-PL',{dateStyle:'short',timeStyle:'short'}).format(start)+'.'
        :'Zaproszenie przyjęte. Dostęp do podglądu zależy od zgód właściciela.';
      onAccepted(result);
    }catch{if(!removed)status.textContent='Nie potwierdzono operacji. Sprawdź dostęp przed ponowieniem.';}
    finally{busy=false;refresh();}
  });
  return ()=>{removed=true;token=null;code.value='';form.remove();};
}
