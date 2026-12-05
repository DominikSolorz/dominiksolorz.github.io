import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {archiveLabels,toolLabel,toolWords} from '../kamera/mobile-tools-language.mjs';
import {archiveCalendarHint} from '../kamera/recording-view-state.mjs';
const read=p=>readFile(new URL('../kamera/'+p,import.meta.url),'utf8');

test('all six mobile languages have camera controls and archive reader states',()=>{
 const keys=Object.keys(toolWords.pl);
 for(const [lang,entries] of Object.entries(toolWords)){
  assert.deepEqual(Object.keys(entries),keys,lang);
  assert.ok(Object.values(entries).every(v=>v.trim().length),lang);
 }
 for(const [condition,kind] of [[{connected:false},'offline'],[{connected:true,loading:true},'loading'],[{connected:true,readFailed:true},'error'],[{connected:true,count:1},'ready'],[{connected:true,count:0},'empty']]){
  const original=archiveCalendarHint(condition);
  for(const lang of ['en','pl','de','fr','es','uk']){
   const view=archiveLabels(lang,original);
   assert.equal(view.kind,kind);
   assert.equal(view.href,original.href);
   if(lang!=='pl')assert.notEqual(view.text,original.text);
   if(original.next)assert.ok(view.next);
  }
 }
 assert.equal(toolLabel('unknown','previewOn'),'Włącz podgląd');
 assert.equal(toolLabel('fr','rawRecordingName'),'');
});

test('locale updates only the controlled camera and archive labels, with consistent cached asset versions',async()=>{
 const [camera,archive,html,worker,app]=await Promise.all(['mobile.js','dvr-ui.js','panel.html','sw.js','app.js'].map(read));
 assert.match(camera,/paintHomeMessages\(live\);syncHomeSound\(live\);/);
 assert.match(camera,/new CustomEvent\("hs-mobile-language"/);
 assert.match(archive,/document.addEventListener\("hs-mobile-language",paintToolsLocale\)/);
 const paint=archive.slice(archive.indexOf('  function paintToolsLocale()'),archive.indexOf('  document.addEventListener("hs-mobile-language"'));
 assert.doesNotMatch(paint,/playback\.play\(|goLive\(|refresh\(|replaceChildren\(/);
 for(const rev of ['mobile.js?v=75','app.js?v=306&pin=24&monitor=3&archive=1&control=2&locale=3&gallery=1&account=1']){
  assert.ok(html.includes(rev));assert.ok(worker.includes(rev));
 }
 assert.ok(worker.includes('mobile-tools-language.mjs?v=1'));
 assert.ok(worker.includes('dvr-ui.js?v=122')&&app.includes('dvr-ui.js?v=122'));
});
