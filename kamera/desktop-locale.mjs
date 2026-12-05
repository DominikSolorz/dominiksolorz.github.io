import {windowsEnglish} from './desktop-locale-en.mjs?v=1';

export const windowsLocaleKey = 'hs-windows-panel-language';
const bootRoots = '#publicHome,#hsJourneyResume,.hsJourneyDialog,#authDialog,#lock,#boot,.topbar,#quickMenu,#app,.desktopSidebar,#sourceDialog,.archiveModal,.dvrFullscreen,.desktopUpdateOverlay,#desktopQuickSearch,.cameraWorkspaceDialog';
const protectedUI = 'script,style,svg,code,pre,textarea,option:not([value]),[contenteditable],[translate="no"],[data-no-translate],[data-hs-language],#desktopLanguageBar,#desktopAuthLanguage,#desktopPinLanguage,#savedAccountList,#recentAccountList,[data-account-id],[data-camera-id] input,[data-device-id] input,#topStatus,#systemMode';
const attrs = ['title', 'aria-label', 'placeholder', 'alt'];
const supported = lang => lang === 'pl' || lang === 'en';
const choose = value => String(value || '').toLowerCase().split('-')[0];
let current = 'en';
export const windowsLanguage = () => current;

export function translateWindows(source, lang=current) {
  if (lang !== 'en' || !source) return source;
  const core = source.trim();
  if (!core) return source;
  const failure=/^Nie wykonano polecenia: (.+)$/.exec(core);
  const knownFailure=failure&&windowsEnglish.get(failure[1]);
  const result = (knownFailure&&'Command not completed: '+knownFailure)||windowsEnglish.get(core)
    || core.replace(/^(Kamery:|Wykryte źródła:) (\d+)$/, (_,kind,count)=>`${kind==='Kamery:'?'Cameras:':'Detected sources:'} ${count}`)
      .replace(/^Karta (\d+) z (\d+)$/, (_,page,total)=>`Page ${page} of ${total}`)
      .replace(/^Księga II · (.+)$/, (full,chapter)=>windowsEnglish.has(chapter)?`Book II · ${windowsEnglish.get(chapter)}`:full)
      .replace(/^(\d+) (?:zdarzenie|zdarzeń)$/, (_,n)=>`${n} ${n==='1'?'event':'events'}`);
  if (result === core) return source;
  const start = source.indexOf(core);
  return source.slice(0,start) + result + source.slice(start + core.length);
}

export function mountWindowsLocale({doc=document, win=window}={}) {
  const nativeHost = win.__HOME_SECURITY_DESKTOP__ === true || Boolean(win.chrome?.webview);
  if (!nativeHost || doc.documentElement.dataset.clientRuntime !== 'windows') return null;
  if (doc.documentElement.dataset.hsWindowsLanguage) return null;
  let stored = '';
  try { stored = win.localStorage.getItem(windowsLocaleKey); } catch {}
  current = supported(stored) ? stored : 'en';
  const textSource = new WeakMap(), attrSource = new WeakMap();
  const pickers = [];
  
  const blocked = el => !el || Boolean(el.closest(protectedUI));
  const inside = el => Boolean(el?.closest(bootRoots));
  const markedFields = '[title],[aria-label],[placeholder],[alt]';
  const sourceFor = (val, prior) => val === prior?.output ? prior.source : val;
  function paintText(node) {
    if (blocked(node.parentElement)) return;
    const source = sourceFor(node.data,textSource.get(node));
    const output = translateWindows(source);
    if (source !== output || textSource.has(node)) textSource.set(node,{source,output});
    if (node.data !== output) node.data=output;
  }
  function paintAttribute(node,name) {
    if (blocked(node) || !node.hasAttribute(name)) return;
    let states = attrSource.get(node);
    const val = node.getAttribute(name);
    const source = sourceFor(val,states?.get(name));
    const output = translateWindows(source);
    if (source !== output || states?.has(name)) {
      if (!states) attrSource.set(node,states=new Map());
      states.set(name,{source,output});
    }
    if (val !== output) node.setAttribute(name,output);
  }
  function paintBranch(node) {
    if (node.nodeType===3) { if (inside(node.parentElement)) paintText(node); return; }
    if (node.nodeType!==1 || blocked(node)) return;
    if (!inside(node)) {
      for (const root of node.querySelectorAll(bootRoots)) paintBranch(root);
      return;
    }
    const walker=doc.createTreeWalker(node,win.NodeFilter.SHOW_TEXT,{
      acceptNode: n => blocked(n.parentElement) ? win.NodeFilter.FILTER_REJECT : win.NodeFilter.FILTER_ACCEPT
    });
    for (let text; (text=walker.nextNode());) paintText(text);
    for (const item of [node,...node.querySelectorAll(markedFields)]) {
      for (const attr of attrs) paintAttribute(item,attr);
    }
  }
  function picker(target,id) {
    if (!target || doc.getElementById(id)) return;
    const label=doc.createElement('label');
    label.id=id;
    label.setAttribute('translate','no');
    label.style.cssText='display:inline-flex;align-items:center;gap:.45rem;max-width:100%;margin-inline:.35rem;font-size:.79rem;line-height:1.35;color:inherit';
    const name=doc.createElement('span');
    const select=doc.createElement('select');
    select.style.cssText='box-sizing:border-box;min-height:2rem;max-width:100%;color:inherit;background:var(--panel,#172432);padding:.22rem .45rem;border:1px solid currentColor;border-radius:.45rem;font:inherit;color-scheme:dark';
    for (const [value,title] of [['en','English'],['pl','Polski']]) {
      const option=doc.createElement('option');
      option.value=value; option.lang=value; option.textContent=title; select.append(option);
    }
    select.addEventListener('change',()=>setLanguage(select.value));
    label.append(name,select);
    target.append(label);
    pickers.push({name,select});
  }
  function apply() {
    doc.documentElement.lang=current;
    doc.documentElement.dataset.hsWindowsLanguage=current;
    for (const {name,select} of pickers) {
      name.textContent=translateWindows('Język aplikacji');
      select.value=current;
    }
    for (const root of doc.querySelectorAll(bootRoots)) paintBranch(root);
    doc.dispatchEvent(new win.CustomEvent('hs-windows-language-change',{detail:{lang:current}}));
  }
  function setLanguage(requested) {
    const next=choose(requested);
    if (!supported(next)) return false;
    current=next;
    try { win.localStorage.setItem(windowsLocaleKey,next); } catch {}
    apply();
    return true;
  }
  function process(records) {
    for (const record of records) {
      if (record.type==='characterData') {
        if (inside(record.target.parentElement)) paintText(record.target);
      } else if (record.type==='attributes') {
        if (inside(record.target)) paintAttribute(record.target,record.attributeName);
      } else {
        for (const node of record.addedNodes) paintBranch(node);
      }
    }
  }
  const receiveStorage = event => {
    if (event.key!==windowsLocaleKey || event.newValue===current) return;
    current=supported(event.newValue) ? event.newValue : 'en';
    apply();
  };
  picker(doc.querySelector('#publicHome .mktHeader'),'desktopWelcomeLanguage');
  picker(doc.querySelector('.desktopSettingsHeader'),'desktopSettingsLanguage');
  picker(doc.querySelector('.topbar .nav') || doc.querySelector('.topbar'),'desktopLanguageBar');
  picker(doc.querySelector('#authDialog .authBrand'),'desktopAuthLanguage');
  picker(doc.querySelector('#lock .pinCard') || doc.getElementById('lock'),'desktopPinLanguage');
  apply();
  const observer = new win.MutationObserver(process);
  observer.observe(doc.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});
  win.addEventListener('storage',receiveStorage);
  win.addEventListener('pagehide',event=>{
    if(event.persisted) return;
    observer.disconnect();
    win.removeEventListener('storage',receiveStorage);
  });
  return {setLanguage, get language(){return current;}};
}
