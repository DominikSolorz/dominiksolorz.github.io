import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {welcomeTranslations} from '../kamera/welcome-translations.mjs';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('all bundled welcome languages translate all four chapters and the legal and entry actions',async()=>{
 const pl=await read('design/marketing/home.html');
 const guide=pl.slice(pl.indexOf('    <section id="hs-start"'),pl.indexOf('    <section class="hsWhy'));
 const essentials=['Witaj w HOME SECURITY','Gdzie co znajdziesz','Prawo i dokumenty','Zaloguj się albo załóż konto','Polityka prywatności','Informacja RODO','Regulamin','Zasady korzystania','Instrukcja obsługi','Zaloguj się','Załóż konto'];
 const required=guide.split(/<[^>]+>/).map(text=>text.trim()).filter(text=>text&&/\p{L}/u.test(text));
 for(const language of ['en','de','fr','es','uk']){
  const dict=welcomeTranslations[language];
  for(const node of new Set([...essentials,...required]))assert.ok(dict[node],language+': '+node);
  for(const node of essentials)assert.notEqual(dict[node],node);
 }
});

test('the language picker stays local; the reader follows the same language',async()=>{
 const [picker,book]=await Promise.all(['kamera/language-picker.mjs','kamera/marketing-book.mjs'].map(read));
 assert.doesNotMatch(picker,/translate\.google|translate\.goog|_x_tr/);
 assert.match(picker,/const data=await pack\(option\.lang\)/);
 assert.match(picker,/Object\.entries\(data\?\.welcome/);
 assert.doesNotMatch(picker,/import\(['"]\.\/welcome-translations/);
 assert.match(picker,/delete document\.documentElement\.dataset\.hsLanguageRequested/);
 assert.match(book,/utterance\.lang=voice\.lang/);
 assert.match(book,/prefers-reduced-motion: reduce/);
 assert.match(book,/hs-language-active/);
 assert.match(book,/hs-home-writing/);
});
