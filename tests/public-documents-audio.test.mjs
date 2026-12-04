import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const read=f=>readFile(new URL('../kamera/'+f,import.meta.url),'utf8');

test('public documents link to privacy, rules, sources and all installation routes', async()=>{
 const [home,docs,manual,rodo,css]=await Promise.all(['index.html','dokumenty.html','instrukcja.html','rodo.html','centrum-dokumentow.css'].map(read));
 for (const id of ['instalacja-windows','instalacja-mobilna','instalacja-www']){
   assert.ok(home.includes('instrukcja.html#instalacja"'),'A single complete guide remains linked from the homepage');
   assert.ok(manual.includes('id="'+id+'"'));
 }
 for (const path of ['rodo.html#odsluch','polityka-prywatnosci.html','regulamin.html','https://eli.gov.pl/eli/DU/2024/1221/ogl','https://uodo.gov.pl/pl/138/155'])assert.ok(docs.includes(path));
 assert.ok(rodo.includes('data-hs-read')&&rodo.includes('data-hs-readable')&&rodo.includes('lang="pl"'));
 assert.match(css, /@media \(prefers-reduced-motion:no-preference\)/);
});

test('RODO speech waits for a request, rejects remote voices and supports stop and restart', async()=>{
 let voices=[{localService:false,lang:'pl-PL'}],spoken=[],cancels=0,pauses=0,resumes=0;
 const ctrl=()=>({disabled:true,textContent:'',addEventListener(_,fn){this.act=fn;}});
 const listen=ctrl(),pause=ctrl(),stop=ctrl(),status=ctrl();
 const panel={hidden:true,querySelector(selector){return {'[data-listen]':listen,'[data-pause]':pause,'[data-stop]':stop,'[role=status]':status}[selector];}};
 const article={querySelectorAll:()=>['Dane osobowe.','Drugi paragraf.'].map(textContent=>({textContent,parentElement:{closest:()=>false},closest:()=>false}))};
 const api={getVoices:()=>voices,cancel:()=>cancels++,speak:v=>spoken.push(v),pause:()=>pauses++,resume:()=>resumes++};
 runInNewContext(await read('odsluch-rodo.mjs'),{window:{speechSynthesis:api,addEventListener(){}},document:{querySelector:s=>s==='[data-hs-read]'?panel:article},SpeechSynthesisUtterance:class{constructor(text){this.text=text;}}});
 assert.equal(spoken.length,0);
 listen.act();assert.equal(spoken.length,0);assert.match(status.textContent,/Brak lokalnego/);
 voices.push({localService:true,lang:'pl-PL'});
 listen.act();assert.equal(spoken[0].voice.localService,true);assert.equal(spoken[0].text,'Dane osobowe.');
 pause.act();pause.act();assert.equal(pauses,1);assert.equal(resumes,1);
 spoken[0].onend();assert.equal(spoken[1].text,'Drugi paragraf.');
 stop.act();spoken[1].onend();assert.equal(spoken.length,2);assert.equal(cancels,2);
 listen.act();assert.equal(spoken[2].text,'Dane osobowe.');
});
