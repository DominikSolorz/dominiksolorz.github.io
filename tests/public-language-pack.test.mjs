import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {welcomeTranslations} from '../kamera/welcome-translations.mjs';
import {howBookTranslations} from '../kamera/how-book-translations.mjs';
const read=name=>readFile(new URL('../kamera/'+name,import.meta.url),'utf8');

test('public language pack has aligned, complete entries for the built-in languages',async()=>{
 const {source,languages}=JSON.parse(await read('language-pack.json'));
 assert.ok(source.length>=600);
 assert.equal(new Set(source).size,source.length);
 const reference=source.indexOf('wyroku TSUE C‑212/13 (Ryneš)');
 const title=source.indexOf('Polityka prywatności');
 assert.ok(reference>=0&&title>=0);
 for(const lang of ['en','de','fr','es','uk']){
  const values=languages[lang];
  assert.equal(values.length,source.length,lang);
  assert.notEqual(values[title],source[title],lang);
  assert.ok(values.every(x=>typeof x==='string'&&x.trim()&&!x.includes('▁')),lang);
  assert.match(values[reference],/C‑212\/13/,lang);
 }
});

test('the language picker changes language without a duplicate read control',async()=>{
 const script=await read('language-picker.mjs');
 assert.match(script,/language-pack\.json/);
 assert.doesNotMatch(script,/Czytaj na głos|function readAudio/);
 const book=await read('document-book.mjs');
 assert.match(book,/hsBookOpen','Start'/);
 assert.doesNotMatch(book,/Czytaj samodzielnie/);
});

test('site downloads only the selected locale without changing the translated copy',async()=>{
 const original=await read('language-pack.json');
 const {source,languages}=JSON.parse(original);
 const {gzipSync}=await import('node:zlib');
 for(const lang of ['en','de','fr','es','uk']){
  const text=await read('language-packs/'+lang+'.json');
  const data=JSON.parse(text);
  assert.deepEqual({lang:data.lang,source:data.source,values:data.values},{lang,source,values:languages[lang]});
  assert.deepEqual(data.welcome,welcomeTranslations[lang]);
  assert.deepEqual(howBookTranslations.pl.map(key=>data.guide[key]),howBookTranslations[lang]);
  assert.ok(gzipSync(text).length<gzipSync(original).length*0.4,lang);
 }
 const picker=await read('language-picker.mjs');
 assert.match(picker,/pack\(option\.lang\)/);
 assert.doesNotMatch(picker,/import\(['"]\.\/(?:welcome|how-book)-translations/,'hashed public entry must not rely on blocked nested imports');
 assert.match(picker,/if\(!bundled\.has\(lang\)\)/);
 assert.ok(picker.indexOf("getPack('language-packs/")<picker.indexOf("getPack('language-pack.json"));
 for(const page of ['index.html','o-systemie.html','rodo.html','sw.js'])
  assert.match(await read(page),/language-picker\.mjs\?v=8/);
});
