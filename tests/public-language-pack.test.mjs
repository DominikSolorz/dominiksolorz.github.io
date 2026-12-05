import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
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
