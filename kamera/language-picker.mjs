const languages=[
 ['pl','pl','Polski'],['en','gb','English'],['bg','bg','Български'],['zh-CN','cn','简体中文'],
 ['hr','hr','Hrvatski'],['cs','cz','Čeština'],['da','dk','Dansk'],['et','ee','Eesti'],
 ['fi','fi','Suomi'],['fr','fr','Français'],['el','gr','Ελληνικά'],['es','es','Español'],
 ['is','is','Íslenska'],['ja','jp','日本語'],['ca','es-ct','Català'],['lt','lt','Lietuvių'],
 ['lv','lv','Latviešu'],['nl','nl','Nederlands'],['de','de','Deutsch'],['no','no','Norsk'],
 ['pt','pt','Português'],['ru','ru','Русский'],['ro','ro','Română'],['sr','rs','Srpski'],
 ['sk','sk','Slovenčina'],['sl','si','Slovenščina'],['sv','se','Svenska'],['tr','tr','Türkçe'],
 ['uk','ua','Українська'],['hu','hu','Magyar'],['it','it','Italiano'],['ar','sa','العربية'],
 ['he','il','עברית'],['hi','in','हिन्दी'],['ko','kr','한국어'],['vi','vn','Tiếng Việt'],
 ['id','id','Bahasa Indonesia'],['th','th','ไทย'],['fa','ir','فارسی']
];
const originals=new Set(['polityka-prywatnosci.html','o-systemie.html','rodo.html','regulamin.html','zasady-korzystania.html','instrukcja.html','dokumenty.html','jak-dziala.html']);
const labels={local:'Tłumaczenie automatyczne'};
const fold=s=>String(s??'').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ł/g,'l').replace(/æ/g,'ae').replace(/ß/g,'ss').trim();
const names=(locale,type)=>{try{return new Intl.DisplayNames(locale,{type,fallback:'none'});}catch{return null;}};
const polish=names('pl','language'),english=names('en','language'),countries=names('pl','region');
const countryName=c=>{try{return countries?.of(c.toUpperCase());}catch{return '';}};
const normalised=languages.map(([lang,flag,native])=>{const pl=polish?.of(lang)||native;return {lang,flag,native,pl,keys:fold([lang,flag,native,pl,english?.of(lang),countryName(flag)].join(' '))};});
const el=(tag,cls,content)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(content)n.textContent=content;return n;};
function symbol(code) {
 const flag=el('span','hsLangFlag');const n=languages.findIndex(o=>o[1]===code);
 flag.setAttribute('aria-hidden','true');
 if(n>=0)flag.style.backgroundPosition=`${-(n%7)*24}px ${-Math.floor(n/7)*18}px`;
 return flag;
}
const keep='[data-hs-language], [data-no-translate], input, textarea, select, script, style, svg, code, pre, time, [translate="no"],[contenteditable], [data-hs-version],[data-hs-load-time],[data-hs-online], a[href^="mailto:"], a[href^="tel:"]';
const rtl=new Set(['ar','he','fa']);
let current='pl',pending=null,legacyPack=null;
const bundled=new Set(['en','de','fr','es','uk']);
const packs=new Map();
const publicTitles={
 en:'Home monitoring on your computer and phone — HOME SECURITY',
 de:'Hausüberwachung am Computer und Smartphone — HOME SECURITY',
 fr:'Surveillance du domicile sur ordinateur et téléphone — HOME SECURITY',
 es:'Vigilancia del hogar desde el ordenador y el móvil — HOME SECURITY',
 uk:'Домашній відеонагляд на комп’ютері й телефоні — HOME SECURITY'
};
function stopAudio(){globalThis.speechSynthesis?.cancel();}
function getPack(path){
 return fetch(new URL(path,import.meta.url)).then(r=>{
  if(!r.ok)throw Error('Missing language pack');
  return r.json();
 });
}
function validatePack(lang,source,values){
 if(!Array.isArray(source)||!Array.isArray(values)||values.length!==source.length||!source.length)throw Error('Invalid language pack: '+lang);
 return {source,values};
}
function pack(lang){
 if(!bundled.has(lang))return Promise.reject(Error('Unsupported local language'));
 if(!packs.has(lang)){
  const request=getPack('language-packs/'+lang+'.json?v=1').then(data=>{
   if(data.lang!==lang)throw Error('Wrong language pack');
   if(!data.welcome||!data.guide)throw Error('Missing book translations');
   return {...validatePack(lang,data.source,data.values),welcome:data.welcome,guide:data.guide};
  }).catch(async()=>{
   // Still works during a mixed-version deployment or with an older offline cache.
   if(!legacyPack)legacyPack=getPack('language-pack.json?v=2').catch(err=>{legacyPack=null;throw err;});
   const data=await legacyPack;
   return {...validatePack(lang,data.source,data.languages?.[lang]),legacy:true};
  }).catch(err=>{packs.delete(lang);throw err;});
  packs.set(lang,request);
 }
 return packs.get(lang);
}
const saved=new Map();
const savedAttrs=new Map();
const title=document.title;
function textParts(s){const core=s.trim();return [s.slice(0,s.indexOf(core)),core,s.slice(s.indexOf(core)+core.length)];}
function snapshot(){
 for(const n of [...saved.keys()])if(!n.isConnected)saved.delete(n);
 for(const n of [...savedAttrs.keys()])if(!n.isConnected)savedAttrs.delete(n);
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{
  acceptNode(n){const p=n.parentElement;if(!p||p.closest(keep)||!n.data.trim()||!/[\p{L}]/u.test(n.data))return NodeFilter.FILTER_REJECT;return NodeFilter.FILTER_ACCEPT;}
 });
 for(let n=w.nextNode();n;n=w.nextNode())if(!saved.has(n))saved.set(n,n.data);
 for(const p of document.querySelectorAll('body [aria-label], body img[alt]')){
  if(p.closest(keep)||savedAttrs.has(p))continue;
  const attrs=['aria-label','alt'].filter(a=>p.getAttribute(a)?.trim()).map(a=>[a,p.getAttribute(a)]);
  if(attrs.length)savedAttrs.set(p,attrs);
 }
}
function restore(){
 for(const [n,t] of saved)if(n.isConnected)n.data=t;
 for(const [n,attrs] of savedAttrs)if(n.isConnected)for(const [a,t] of attrs)n.setAttribute(a,t);
 document.title=title;document.documentElement.lang='pl';delete document.documentElement.dataset.hsLanguageActive;
}
const updates=[];
function active(lang){
 stopAudio();current=lang;document.documentElement.lang=lang;delete document.documentElement.dataset.hsLanguageRequested;
 if(lang==='pl')delete document.documentElement.dataset.hsLanguageActive;
 else document.documentElement.dataset.hsLanguageActive=lang;
 try{
  if(lang==='pl'||bundled.has(lang))localStorage.setItem('hs-public-language',lang);
  else localStorage.removeItem('hs-public-language');
  sessionStorage.removeItem('hs-public-language');
 }catch{}
 for(const f of updates)f();
 document.dispatchEvent(new CustomEvent('hs-language-active',{detail:{lang}}));
}
function applyTranslations(converted,lang){
 for(const [n,t] of saved)if(n.isConnected){const [lead,core,tail]=textParts(t); n.data=lead+(converted.get(core)||core)+tail;}
 for(const [n,attrs] of savedAttrs)if(n.isConnected)for(const [a,t] of attrs)n.setAttribute(a,converted.get(t)||t);
 document.title=converted.get(title)||title;active(lang);
}
async function setLanguage(option,status,page){
 pending?.abort();
 document.documentElement.dataset.hsLanguageRequested=option.lang;
 if(option.lang==='pl'){restore();active('pl');status.replaceChildren();return;}
 const controller=new AbortController();pending=controller;
 const {signal}=controller;
 const unavailable=message=>{if(!signal.aborted){delete document.documentElement.dataset.hsLanguageRequested;status.replaceChildren(el('span',null,message));}};
 if(bundled.has(option.lang)){
  status.replaceChildren(el('span',null,'Wczytuję tłumaczenie strony…'));
  try{
   const data=await pack(option.lang);
   if(signal.aborted)return;
   const dict=new Map(data.source.map((key,i)=>[key,data.values[i]]));
   if(page==='jak-dziala.html')for(const [key,translated] of Object.entries(data?.guide||{}))dict.set(key,translated);
   if(page==='o-systemie.html'){
    for(const [key,translated] of Object.entries(data?.welcome||{}))dict.set(key,translated);
    if(title==='Monitoring domu na komputerze i telefonie — HOME SECURITY')dict.set(title,publicTitles[option.lang]);
   }
   snapshot();applyTranslations(dict,option.lang);
   status.replaceChildren(el('span',null,data.legacy?'Wczytano tłumaczenie podstawowe. Niektóre fragmenty pozostają w języku polskim.':'Język strony został zmieniony.'));
   return;
  }catch{if(signal.aborted)return;}
 }
 if(!globalThis.Translator?.availability){
  unavailable('Ten język nie jest dostępny w tej przeglądarce. Pozostawiono dotychczasowy język.');return;
 }
 status.replaceChildren(el('span',null,'Przygotowuję tłumaczenie w przeglądarce… '));
 try{
  const args={sourceLanguage:'pl',targetLanguage:option.lang==='no'?'nb':option.lang};
  if(await Translator.availability(args)==='unavailable'||signal.aborted)throw new Error('unavailable');
  const translator=await Translator.create({...args,signal}); 
  try{
   snapshot();
   const pieces=[...saved.values()].map(textParts).map(x=>x[1]).concat([...savedAttrs.values()].flatMap(xs=>xs.map(([,t])=>t)),title);
   const unique=[...new Set(pieces)],converted=new Map();
   for(let i=0;i<unique.length;i+=8){
    if(signal.aborted)return;
    const batch=unique.slice(i,i+8),values=await Promise.all(batch.map(t=>translator.translate(t,{signal})));
    for(let j=0;j<batch.length;j++)converted.set(batch[j],values[j]||batch[j]);
   }
   if(signal.aborted)return;
   applyTranslations(converted,option.lang);
   status.replaceChildren(el('span',null,labels.local+'.'));
  }finally{translator.destroy?.();}
 }catch{unavailable('Tłumaczenie niedostępne. Pozostawiono dotychczasowy język.');}
}
function mount(host,page,id){
 host.lang='pl';
 const details=el('details','hsLangDetails'), trigger=el('summary','hsLangTrigger'), abbreviation=el('span','hsLangCode','PL');
 trigger.setAttribute('aria-label','Wybierz język / Choose language');trigger.append(symbol('pl'),abbreviation);
 const dropdown=el('div','hsLangPanel'), titleEl=el('strong','hsLangTitle','Język strony / Page language');
 const label=el('label','hsLangLabel','Szukaj języka / Find a language');const input=el('input','hsLangSearch');
 input.type='search';input.id='hs-lang-search-'+id;input.placeholder='Np. English, Polski, DE…';input.autocomplete='off';input.spellcheck=false;label.htmlFor=input.id;
 const results=el('ul','hsLangResults'),empty=el('p','hsLangEmpty','Brak wyników / No languages found');
 const feedback=el('p','hsLangFeedback');feedback.setAttribute('role','status');
 const info=el('p','hsLangHelp',page!=='o-systemie.html'?'Przekład automatyczny i pomocniczy. Przy rozbieżności sprawdź polski oryginał. Do logowania wróć na oryginalną stronę.':'Wybierasz język bez opuszczania tej strony. Dostępność zależy od języka i przeglądarki.');
 dropdown.append(titleEl,label,input,results,empty,feedback,info);details.append(trigger,dropdown);host.append(details);
 let nodes=[];
 function paint(){
  const terms=fold(input.value).split(/\s+/).filter(Boolean);
  const hits=normalised.filter(o=>terms.every(t=>o.keys.includes(t)));
  if(terms.length===1)hits.sort((a,b)=>Number(b.lang===terms[0])-Number(a.lang===terms[0]));
  nodes=hits.map(o=>{
   const li=el('li','hsLangOption'),name=el('span','hsLangName',o.native),sub=el('small','hsLangSub',o.pl+' · '+o.lang.toUpperCase());
   name.lang=o.lang;name.dir=rtl.has(o.lang)?'rtl':'auto';
   const row=el('button','hsLangPick');row.type='button';
   if(o.lang===current)row.setAttribute('aria-current','true');
   row.append(symbol(o.flag),name,sub);li.append(row);
   row.addEventListener('click',()=>{void setLanguage(o,feedback,page).finally(()=>{if(current===o.lang)details.open=false;});});return {li,row};
  });
  results.replaceChildren(...nodes.map(n=>n.li));empty.hidden=hits.length!==0;
 }
 updates.push(()=>{
  const lang=normalised.find(n=>n.lang===current);
  trigger.replaceChildren(symbol(lang.flag),abbreviation);abbreviation.textContent=lang.lang.toUpperCase();paint();
 });
 paint(); input.addEventListener('input',paint);
 function fitPanel(){
  dropdown.style.removeProperty('--hsLangShift');
  if(!details.open)return;
  const r=dropdown.getBoundingClientRect(),width=document.documentElement.clientWidth;
  const delta=r.right>width-8?width-8-r.right:r.left<8?8-r.left:0;
  if(delta)dropdown.style.setProperty('--hsLangShift',delta+'px');
 }
 details.addEventListener('toggle',()=>{if(details.open){for(const other of document.querySelectorAll('.hsLangDetails[open]'))if(other!==details)other.open=false;fitPanel();input.focus({preventScroll:true});}});
 window.addEventListener('resize',fitPanel);
 document.addEventListener('pointerdown',e=>{if(details.open&&!details.contains(e.target))details.open=false;});
 details.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();details.open=false;trigger.focus();return;}
  if(!details.open)return;
  const index=nodes.findIndex(n=>n.row===document.activeElement);
  if(e.key==='ArrowDown'&&(e.target===input||index>=0)){e.preventDefault();nodes[Math.min(nodes.length-1,index+1)]?.row.focus();}
  if(e.key==='ArrowUp'&&index>=0){e.preventDefault();(nodes[index-1]?.row??input).focus();}
  if(e.key==='Enter'&&e.target===input&&nodes.length){e.preventDefault();nodes[0].row.click();}
 });
}
document.querySelectorAll('.hsLangReset').forEach(button=>button.addEventListener('click',()=>{
 pending?.abort();restore();active('pl');
 document.querySelector('.hsLangTrigger')?.focus();
}));
document.addEventListener('hs-book-page-change',stopAudio);
window.addEventListener('pagehide',stopAudio);
const path=location.pathname.split('/').pop();const page=!path||path==='index.html'?'o-systemie.html':path;
if(originals.has(page)){
 const publicHome=document.querySelector('body.marketingPage #publicHome');
 for(const [selector,extra] of [['.mktRegister',''],['.mktMobileMenu',' hsLangMobile']]){
  const anchor=publicHome?.querySelector(selector);
  if(!anchor)continue;
  const host=document.createElement('div');host.className='hsLangHost'+extra;host.setAttribute('data-hs-language','');
  anchor.before(host);
 }
 document.querySelectorAll('[data-hs-language]').forEach((host,id)=>mount(host,page,id));
 try{
  const query=new URLSearchParams(location.search).get('lang');
  const valid=lang=>lang==='pl'||bundled.has(lang);
  let savedLanguage;
  try{savedLanguage=localStorage.getItem('hs-public-language')||sessionStorage.getItem('hs-public-language');}catch{}
  const effective=valid(query)?query:valid(savedLanguage)?savedLanguage:page==='o-systemie.html'?'en':'pl';
  const chosen=normalised.find(item=>item.lang===effective);
  if(chosen){
   const feedback=document.querySelector('.hsLangFeedback');
   if(feedback)void setLanguage(chosen,feedback,page);
  }
 }catch{}
}
