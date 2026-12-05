import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { authSteps, bookPages, journeyStoreKey, phaseFor } from '../kamera/panel-guide.mjs';

test('guidance follows the pre-existing login and PIN screens and waits for unlocked panel',()=>{
 assert.equal(phaseFor({auth:true,app:true,pin:false}),'auth');
 assert.equal(phaseFor({pin:true,app:true,accessPending:false}),'pin');
 assert.equal(phaseFor({app:true,accessPending:true}),'waiting');
 assert.equal(phaseFor({app:true,accessPending:false}),'panel');
 assert.equal(phaseFor({app:true,viewer:true}),'viewer');
 assert.equal(phaseFor({closed:true}),'closed');
 for(const n of ['accounts','login','register','confirm','forgot-password','reset-password','profile','device','pin'])assert.equal(authSteps[n].length,2);
 assert.equal(journeyStoreKey,'hs-onboarding-handoff-v1');
 assert.deepEqual(bookPages.slice(1,4).map(page=>page[2]),['live','archive','events']);
 assert.equal(bookPages.at(-1)[0],'Nie ma obrazu?');
});

test('public book chapters hand off to real account screens, not a bypass or private runtime', async()=>{
 const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
 const [home, panel, alias, index, module, sw]=await Promise.all(['design/marketing/home.html','kamera/panel.html','kamera/o-systemie.html','kamera/index.html','kamera/panel-guide.mjs','kamera/sw.js'].map(read));
 for(const page of [home,panel,alias,index]){
  for(const anchor of ['hs-start','hs-konto','hs-wejscie'])assert.match(page,new RegExp('id="'+anchor+'"'));
  assert.ok(page.includes('panel.html?auth=login&amp;prowadzenie=1'));
  assert.ok(page.includes('panel.html?auth=register&amp;prowadzenie=1'));
 }
 for(const page of [alias,index])assert.doesNotMatch(page,/src="panel-guide/);
 assert.match(panel,/<template id="panelRuntime">[\s\S]*src="panel-guide\.mjs\?v=4"[\s\S]*<\/template>/);
 assert.ok(sw.includes('./panel-guide.mjs?v=4'));
 assert.doesNotMatch(module,/__openSecurePanel|__ensureAccountReady|fetch\(|getUserMedia|\.submit\(|localStorage/);
});

test('December art is used as a decorative cover, not as content required to enter the panel',async()=>{
 const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
 const [guide,homepage,art,panel]=await Promise.all(['kamera/panel-guide.mjs','kamera/marketing-book.mjs','kamera/assets/december-book.svg','kamera/panel.html'].map(read));
 assert.match(guide,/new Date\(\)\.getMonth\(\)===11/);
 assert.match(homepage,/new Date\(\)\.getMonth\(\)===11/);
 assert.match(guide,/december&&!viewer&&!coverSeen&&at===0/);
 assert.match(guide,/prefers-reduced-motion: reduce/);
 assert.match(guide,/duration:1650/);
 assert.match(art,/<svg\b/);assert.doesNotMatch(art,/<script\b|<foreignObject\b/);
 assert.ok(Buffer.byteLength(art)<10_000);
 const photo=await readFile(new URL('../kamera/assets/december-book-cover.webp',import.meta.url));
 assert.equal(photo.toString('ascii',8,12),'WEBP');assert.ok(photo.length<150_000);
 assert.match(guide,/december-book-cover\.webp/);
 assert.ok(panel.includes('id="lock"')&&panel.includes('id="app" hidden'));
});

test('illustrated cards swipe without copying any button into the moving leaf',async()=>{
 const code=await readFile(new URL('../kamera/panel-guide.mjs',import.meta.url),'utf8');
 assert.match(code,/hsJourneyChapterArt/);
 assert.match(code,/book\.addEventListener\('pointerup'/);
 assert.match(code,/sheet\.inert=true/);
 assert.doesNotMatch(code,/sheet\.append\([^\n]*(footer|prev|next|go\.cloneNode)/);
 const doc=await readFile(new URL('../kamera/document-book.mjs',import.meta.url),'utf8');
 assert.match(doc,/hsLegalWinterArt/);
 assert.match(doc,/id\)\)return 'help'/);
 for(const key of ['home','key','archive','help']){
  const b=await readFile(new URL('../kamera/assets/december-'+key+'.webp',import.meta.url));
  assert.equal(b.toString('ascii',8,12),'WEBP');assert.ok(b.length<55_000);
 }
});
