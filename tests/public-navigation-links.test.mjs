import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('common public footer exposes FAQ, legal documents and the account removal page',async()=>{
 for(const page of ['index.html','kontakt.html','pomoc.html','pobierz.html','wymagania.html','blog/index.html']){
  const html=await read('kamera/'+page),footer=html.match(/<footer class="mktFooter">[\s\S]*?<\/footer>/)?.[0];
  const prefix=page.startsWith('blog/')?'../':'';
  assert.ok(footer,page);
  for(const name of ['pytania.html','pomoc.html','kontakt.html','dokumenty.html','zasady-korzystania.html','instrukcja.html','usun-konto.html'])
    assert.ok(footer.includes('href="'+prefix+name+'"'),page+' → '+name);
 }
});

test('email remains the visible contact path while the unavailable form is hidden',async()=>{
 for(const page of ['kontakt.html','pomoc.html']){
  const html=await read('kamera/'+page);
  assert.match(html,/Formularz kontaktowy jest chwilowo niedostępny/);
  assert.match(html,/<a class="mktButton" href="mailto:goldservicepoland@gmail.com">Napisz e-mail/);
  assert.match(html,/<form id="mktContactForm"[^>]* hidden>/);
 }
});
