import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {detailWords,detailLabel,archiveListMessage} from '../kamera/mobile-detail-language.mjs';
test('every implemented mobile language covers each new label and preserves time and percentage',()=>{
  const keys=Object.keys(detailWords.pl);
  assert.equal(keys.length,36);
  assert.deepEqual(Object.keys(detailWords),['pl','en','de','fr','es','uk']);
  for(const [lang,rows] of Object.entries(detailWords)){
    assert.deepEqual(Object.keys(rows),keys);
    assert.ok(Object.values(rows).every(s=>s.trim().length));
    assert.match(detailLabel(lang,'downloading',{time:'18:23',percent:45}),/18:23.*45%/);
    assert.equal(detailLabel(lang,'rawRecordingName'),'');
  }
  assert.equal(detailLabel('ru','download'),'Pobierz');
  assert.equal(detailLabel('fr','share'),'Partager');
});
test('offline, unavailable and still-recording do not claim the archive is empty',()=>{
  const cases=[
    [{connected:false,driveFailed:true},'noConnection'],
    [{connected:true,localFailed:true,hasOpenSegment:true},'readFailed'],
    [{connected:true,driveFailed:true},'driveFailed'],
    [{connected:true,hasOpenSegment:true},'openSegment'],
    [{connected:true},'none']
  ];
  for(const [condition,key] of cases)assert.equal(archiveListMessage(condition),key);
  for(const lang of Object.keys(detailWords))assert.equal(new Set(cases.map(([condition])=>detailLabel(lang,archiveListMessage(condition)))).size,5);
});
test('the mobile language event repaints existing file buttons without archive or camera operations',async()=>{
  const dvr=await readFile(new URL('../kamera/dvr-ui.js',import.meta.url),'utf8');
  assert.match(dvr,/\[null,"share","Wyślij"\]/);
  assert.match(dvr,/\["aria-label","clipAt",/);
  const event=dvr.slice(dvr.indexOf('  function paintToolsLocale()'),dvr.indexOf('  document.addEventListener("hs-mobile-language"'));
  assert.match(event,/querySelectorAll\("\.dvrLocalized"\).forEach\(paintDetail\)/);
  assert.doesNotMatch(event,/\b(refresh|fetchFile|drawLib|goLive|play|save|share|removeFile)\(/);
});
