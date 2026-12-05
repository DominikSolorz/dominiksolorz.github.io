import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('public home links directly to the directory and law without opening the welcome book',async()=>{
 for(const page of ['index.html','o-systemie.html']){
  const html=await read('kamera/'+page);
  const links=html.match(/<nav class="hsHomeBookQuick"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(links);
  assert.match(links,/href="spis-podstron\.html"/);
  assert.match(links,/href="dokumenty\.html"/);
  assert.match(links,/href="panel\.html\?auth=login"/);
 }
});

test('each destination remains independent; directory has no camera, account or book runtime',async()=>{
 const [html,sitemap]=await Promise.all(['kamera/spis-podstron.html','kamera/sitemap.xml'].map(read));
 for(const href of ['polityka-prywatnosci.html','rodo.html','regulamin.html','zasady-korzystania.html','instrukcja.html','dokumenty.html','jak-dziala.html','pobierz.html','pomoc.html','panel.html?auth=login&amp;konto=neon'])assert.ok(html.includes('href="'+href+'"'),href);
 assert.match(html,/rel="canonical" href="https:\/\/dominiksolorz\.github\.io\/kamera\/spis-podstron\.html"/);
 assert.doesNotMatch(html,/<script[^>]+src=|<iframe|<video|<audio|<form|<[^>]+data-hs-legal-book/);
 assert.equal((html.match(/data-directory-language/g)||[]).length,1);
 assert.ok(Buffer.byteLength(html)<18000,'no heavy resources on the directory');
 assert.ok(sitemap.includes('/kamera/spis-podstron.html</loc>'));
});

test('the directory can display all six existing website languages without external requests',async()=>{
 const data=JSON.parse(await read('design/marketing/site-directory.json'));
 const count=data.keys.split(' ').length;
 assert.deepEqual(Object.keys(data.languages),['pl','en','de','fr','es','uk']);
 for(const [lang,row] of Object.entries(data.languages)){
  assert.equal(row.split('|').length,count,lang);
  assert.ok(row.split('|').every(Boolean),lang);
 }
 const cfg=await read('scripts/build-site-directory.mjs');
 assert.doesNotMatch(cfg,/fetch\(|import\(/);
});
