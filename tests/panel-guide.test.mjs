import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { authSteps, bookPages, journeyStoreKey, phaseFor } from '../kamera/panel-guide.mjs';
import {autoBookPage,connectBookPreference} from '../kamera/panel-book-preferences.mjs';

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
  for(const anchor of ['hs-start','hs-wejscie','hs-prawo','hs-konto'])assert.match(page,new RegExp('id="'+anchor+'"'));
  assert.ok(page.includes('panel.html?auth=login&amp;prowadzenie=1'));
  assert.ok(page.includes('panel.html?auth=register&amp;konto=neon&amp;prowadzenie=1'));
 }
 for(const page of [alias,index])assert.doesNotMatch(page,/src="panel-guide/);
 assert.match(panel,/<template id="panelRuntime">[\s\S]*src="panel-guide\.mjs\?v=7"[\s\S]*<\/template>/);
 assert.ok(sw.includes('./panel-guide.mjs?v=7'));
 assert.doesNotMatch(module,/__openSecurePanel|__ensureAccountReady|fetch\(|getUserMedia|\.submit\(|getMappedNeonUser/);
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

test('the last book resumes unfinished progress and respects the saved account choice',()=>{
 const mk=(preference,shown=false,open=false)=>autoBookPage({preference,shown,open});
 assert.equal(mk({show_mode:'once',last_page:3,finished:false}),3);
 assert.equal(mk({show_mode:'once',last_page:0,finished:true}),null);
 assert.equal(mk({show_mode:'always',last_page:3,finished:true}),0);
 assert.equal(mk({show_mode:'manual',last_page:2,finished:false}),null);
 assert.equal(mk({show_mode:'always',last_page:0,finished:true},true),null);
 assert.equal(mk({show_mode:'once',last_page:0,finished:false},false,true),null);
});
test('preference writes are partial and account scoped',async()=>{
 const writes=[];
 const client={from(name){assert.equal(name,'panel_book_preferences');return {
  select(){return {eq(key,id){assert.equal(key,'user_id');assert.equal(id,'synthetic-account');return {maybeSingle:async()=>({data:null})};}};},
  async upsert(data,options){assert.equal(options.onConflict,'user_id');writes.push(data);return {};}
 };}};
 const store=await connectBookPreference(async()=>({usesNeonAccounts:true,accountClient:client,currentAccountUser:async()=>({id:'synthetic-account'})}));
 assert.equal(store.preference.show_mode,'once');
 await Promise.all([store.save({last_page:2,finished:false}),store.save({show_mode:'manual',extra:'do not persist'})]);
 assert.deepEqual(writes,[{user_id:'synthetic-account',last_page:2,finished:false},{user_id:'synthetic-account',show_mode:'manual'}]);
 assert.equal(await connectBookPreference(async()=>({usesNeonAccounts:false})),null);
});

test('the public welcome follows the reading order, with independent legal links and Neon access',async()=>{
 const home=await readFile(new URL('../design/marketing/home.html',import.meta.url),'utf8');
 const ids=['hs-start','hs-wejscie','hs-prawo','hs-konto'].map(id=>home.indexOf('id="'+id+'"'));
 assert.ok(ids[0]>=0&&ids.every((n,i)=>i===0||n>ids[i-1]));
 const law=home.slice(ids[2],ids[3]);
 for(const page of ['polityka-prywatnosci','rodo','regulamin','zasady-korzystania','instrukcja'])assert.ok(law.includes('href="'+page+'.html"'));
 assert.match(home.slice(ids[3]), /auth=register&amp;konto=neon&amp;prowadzenie=1/);
});

test('account guidance observes hidden changes without repeatedly writing unchanged state',async()=>{
 const source=await readFile(new URL('../kamera/panel-guide.mjs',import.meta.url),'utf8');
 assert.match(source,/const hideBackToChoice=!requested\|\|viewer;\s*if\(backToChoice\.hidden!==hideBackToChoice\)backToChoice\.hidden=hideBackToChoice;/);
 assert.doesNotMatch(source,/backToChoice\.hidden=!requested\|\|viewer/);
});
