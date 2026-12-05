import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');
const pages=['kamera/index.html','kamera/o-systemie.html','kamera/panel.html',
 'kamera/pobierz.html','kamera/galeria.html','kamera/pomoc.html',
 'kamera/blog/index.html','kamera/blog/pierwsze-uruchomienie.html',
 'kamera/blog/zapis-lokalny-i-drive.html','kamera/blog/diagnostyka-monitoringu.html'];

test('navigation module is valid, progressive and independent of recorder/account',async()=>{
 const url=new URL('kamera/marketing-navigation.mjs',root);
 const syntax=spawnSync(process.execPath,['--check',fileURLToPath(url)],{encoding:'utf8'});
 assert.equal(syntax.status,0,syntax.stderr||syntax.error?.message);
 const src=await read('kamera/marketing-navigation.mjs');
 assert.ok(src.includes("'.mktHeader .mktMobileMenu'"));
 assert.ok(src.includes("event.key === 'Escape'"));
 assert.ok(src.includes("event.target.closest('a[href]')"));
 assert.ok(src.includes("event.target"));
 assert.ok(!/localStorage|fetch\(|getUserMedia|MediaRecorder|createClient|signInWithPassword/.test(src));
});

test('native hamburger opens, closes by second tap, Escape, link and outside pointer',async()=>{
 const code=await read('kamera/marketing-navigation.mjs');
 const listeners={},documentListeners={},windowListeners={},attributes={};
 let focused=0;
 const trigger={isConnected:true,setAttribute:(k,v)=>{attributes[k]=v;},focus:()=>{focused++;}};
 const nav={addEventListener:(type,callback)=>{listeners['nav:'+type]=callback;}};
 const menu={open:false,querySelector:s=>s.includes('summary')?trigger:s.includes('nav')?nav:null,
  addEventListener:(type,callback)=>{listeners['menu:'+type]=callback;},
  contains:node=>node===trigger||node===nav};
 const document={querySelectorAll:()=>[menu],
  addEventListener:(type,callback)=>{documentListeners[type]=callback;}};
 const window={addEventListener:(type,callback)=>{windowListeners[type]=callback;},
  matchMedia:()=>({matches:true})};
 vm.runInNewContext(code,{document,window});
 assert.equal(attributes['aria-expanded'],'false');
 assert.equal(attributes['aria-label'],'Otwórz menu nawigacji');
 menu.open=true;listeners['menu:toggle']();
 assert.equal(attributes['aria-expanded'],'true');
 assert.equal(attributes['aria-label'],'Zamknij menu nawigacji');
 // The native details element owns the first and second summary clicks.
 menu.open=false;listeners['menu:toggle']();
 assert.equal(attributes['aria-expanded'],'false');
 menu.open=true;listeners['menu:toggle']();
 listeners['nav:click']({target:{closest:()=>({href:'#mozliwosci'})}});
 assert.equal(menu.open,false,'link closes menu');
 menu.open=true;documentListeners.pointerdown({target:{}});
 assert.equal(menu.open,false,'outside press closes menu');
 menu.open=true;
 let cancelled=0;
 documentListeners.keydown({key:'Escape',preventDefault(){cancelled++;}});
 assert.equal(cancelled,1);
 assert.equal(menu.open,false);
 assert.equal(focused,1,'keyboard focus returns to hamburger');
 menu.open=true;windowListeners.resize();
 assert.equal(menu.open,false,'desktop switch closes mobile drawer');
});

test('all public pages use one grouped navigation, deep footer and versioned assets',async()=>{
 for(const path of pages){
  const html=await read(path);
  const prefix=path.startsWith('kamera/blog/')?'../':'';
  for(const asset of ['marketing-navigation.css?v=5','marketing-navigation.mjs?v=2']){
   assert.ok(html.includes(prefix+asset),path+' missing '+asset);
  }
  assert.equal((html.match(/class="mktMobileMenu"/g)||[]).length,1,path);
  assert.equal((html.match(/class="mktMenuGroup/g)||[]).length,3,path);
  for(const title of ['Strona','Dokumenty','Konto'])
   assert.ok(html.includes('aria-label="'+title+'"'),path+' group '+title);
  for(const href of ['polityka-prywatnosci.html','regulamin.html','rodo.html'])
   assert.ok(html.includes('href="'+prefix+href+'"'),path+' legal link '+href);
  assert.ok(html.includes('mktMobileNavigation'),path);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.filter(id=>id==='mktMobileNavigation').length,1,path);
 }
});

test('homepage header shows the nine main links, account buttons and a mobile menu',async()=>{
 const home=await read('design/marketing/home.html');
 const header=home.match(/<header class="mktHeader">([\s\S]*?)<\/header>/)?.[1];
 assert.ok(header);
 const top=header.match(/<nav class="mktTopNav" aria-label="Nawigacja strony">([\s\S]*?)<\/nav>/)?.[1];
 assert.ok(top);
 assert.doesNotMatch(home,/mozliwosci\.html/);
 assert.equal((top.match(/<a /g)||[]).length,9);
 for(const label of ['Start','Jak działa','Prezentacja','Oferta','Pobierz','Poradniki','Pomoc','Kontakt','Prawo'])assert.ok(top.includes(label),label);
 assert.ok(header.includes('href="panel.html?auth=login"')&&header.includes('href="panel.html?auth=register&amp;konto=neon&amp;prowadzenie=1"'));
 assert.ok(top.includes('href="dokumenty.html">Prawo</a>'));
 assert.ok(header.includes('aria-controls="mktMobileNavigation"'));
 assert.ok(header.includes('<details class="mktMobileMenu">'));
 assert.ok(header.includes('mktMenuTextOpen'));
 assert.ok(header.includes('mktMenuTextClosed'));
 const footer=home.match(/<footer class="mktFooter">([\s\S]*?)<\/footer>/)?.[1];
 assert.ok(footer);
 assert.equal((footer.match(/<nav aria-label=/g)||[]).length,4);
 assert.ok(footer.includes('href="dla-firm.html"')&&footer.includes('href="plany.html"'));
 assert.ok(footer.includes('href="rodo.html">RODO'));
 assert.ok(footer.includes('Wydanie rozwojowe.'));
 for(const page of ['jak-dziala','prezentacja','wymagania','stan-projektu'])
  assert.ok(home.includes('href="'+page+'.html"'));
});

test('mobile navigation is legible, keyboard-accessible and supports reduced motion',async()=>{
 const css=await read('kamera/marketing-navigation.css');
 for(const part of ['@media(max-width:760px)', '.mktMobileMenu[open]', '.mktMenuBars i:first-child',
   '.mktMenuGroupLabel',':focus-visible','@media(prefers-reduced-motion:reduce)','min-height:46px'])
  assert.ok(css.includes(part),'missing CSS behavior '+part);
 assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
 const [sw,app,manifest]=await Promise.all(['kamera/sw.js','kamera/app.js','kamera/version.json'].map(read));
 assert.ok(sw.includes('./marketing-navigation.css?v=5'));
 assert.ok(sw.includes('./marketing-navigation.mjs?v=2'));
 const currentRelease=JSON.parse(manifest).version;
 const shell=app.match(/SERVICE_WORKER_BUILD = "(\d+)"/)?.[1];
 assert.ok(shell,'PWA shell revision must be declared');
 assert.ok(sw.includes('kamera-domowa-shell-v'+shell));
 assert.ok(app.includes('const VERSION = "'+currentRelease+'"'));
});
