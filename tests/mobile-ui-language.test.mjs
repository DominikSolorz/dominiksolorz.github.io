import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chooseLanguage,createMobileLanguage,languages,labels} from '../kamera/mobile-ui-language.mjs';
test('every supported mobile navigation language has the same keys',()=>{
 const source=Object.keys(labels.pl);
 for(const code of Object.keys(languages)){
  assert.deepEqual(Object.keys(labels[code]),source,code);
  assert.ok(Object.values(labels[code]).every(v=>v.trim().length>0),code);
 }
 assert.equal(chooseLanguage({query:'not_supported',saved:'pl'}),'pl');
 assert.equal(chooseLanguage({query:'en',saved:'pl'}),'en');
 assert.equal(chooseLanguage(), 'en');
});
test('switches persist without replacing account or viewer parameters',()=>{
 const store=new Map([['hs-public-language','en']]);
 const history={state:{view:'home'},replaceState(state,title,url){
  assert.deepEqual(state,{view:'home'});
  assert.equal(url.search,'?auth=login&konto=neon&prowadzenie=1');
  assert.equal(url.hash,'#example');
 }};
 const cfg={location:{href:'https://example.test/panel.html?auth=login&konto=neon&lang=de&prowadzenie=1#example'},history,storage:()=>({getItem:key=>store.get(key),setItem:(k,v)=>store.set(k,v)})};
 const phone=createMobileLanguage(cfg);assert.equal(phone.label('settings'),'Einstellungen');assert.equal(store.get('hs-public-language'),'de');
 assert.equal(phone.select('pl'),true);assert.equal(phone.label('home'),'Monitoring');assert.equal(store.get('hs-public-language'),'pl');
 assert.equal(phone.select('ar'),false);
 const n=createMobileLanguage({...cfg,native:true});assert.equal(n.language,'de');assert.equal(store.get('hs-public-language'),'pl');
});
test('the mobile language pack is part of the panel and offline shell',async()=>{
 const get=name=>readFile(new URL('../kamera/'+name,import.meta.url),'utf8');
 const [script,markup,sw]=await Promise.all(['mobile.js','panel.html','sw.js'].map(get));
 assert.match(script,/settingsHome.querySelector\('\.settingsTitle'\)\?\.after\(phoneLanguageLabel\)/);
 assert.match(script,/paintMobileTitle\(view\)/);
 assert.match(script,/if \(!isNativeShell\) \{ app\?\.append\(tabBar\)/);
 const rev=markup.match(/mobile\.js\?v=\d+/)?.[0];assert.ok(rev);assert.ok(sw.includes('./'+rev));assert.match(sw,/mobile-ui-language\.mjs\?v=1/);
});
