import {embeddedPublicHome,normalizePublicHero} from './helpers/public-home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';

const read=async path=>(await readFile(new URL('../'+path,import.meta.url),'utf8')).replaceAll('\r\n','\n');

test('public hero shows the house photo with priority and fixed size',async()=>{
 const [source,index,brochure]=await Promise.all([
  read('design/marketing/home.html'),read('kamera/panel.html'),read('kamera/o-systemie.html')]);
 const hero=source.match(/<img src="assets\/site-hero-dom\.webp"[^>]+>/)?.[0];
 assert.ok(hero,'homepage shows the house photo');
 assert.ok(hero.includes('width="1540" height="610"'));
 assert.ok(hero.includes('fetchpriority="high"'));
 assert.ok(source.includes('Zdjęcie poglądowe, nie transmisja z kamery'),'photo is labelled');
 assert.ok((await stat(new URL('../kamera/assets/site-hero-dom.webp',import.meta.url))).size<110000,'hero photo stays light');
 const explanation=await read('design/documents/jak-dziala.html');
 assert.equal((explanation.match(/<svg /g)||[]).length,4);
 assert.ok(Buffer.byteLength(explanation)<14_000,'inline chapter art stays lightweight');
 assert.ok(index.includes(embeddedPublicHome(source)));
 const publicBody=brochure.slice(brochure.indexOf('<div role="group" id="publicHome"'),brochure.lastIndexOf('</body>')).trimEnd();
 const withoutSeasonSelector=normalizePublicHero(publicBody,source);
 assert.equal(withoutSeasonSelector,source.trimEnd(),'only the hero image changes between public and embedded markup');
 for(const [name,limit] of [['site-hero-dom-480.webp',26000],['site-hero-dom-800.webp',50000],['december-book-cover-320.webp',30000],['december-book-cover-480.webp',64000]]){
  assert.ok((await stat(new URL('../kamera/assets/'+name,import.meta.url))).size<limit,name);
  assert.ok(brochure.includes(name),name);
 }
 assert.match(brochure,/<noscript><img src="assets\/site-hero-dom\.webp"/);
});

test('gallery uses the eight requested full-resolution URLs',async()=>{
 const [gallery,full]=await Promise.all([read('design/marketing/gallery.html'),read('kamera/galeria.html')]);
 const {galleryBoards}=await import('../kamera/gallery-catalog.mjs');
 assert.equal(galleryBoards.length,8);
 for(const board of galleryBoards){
  assert.ok(gallery.includes(`href="${board.url}"`));
  assert.ok(gallery.includes(`src="${board.url}"`));
  assert.ok(gallery.includes(board.title));assert.ok(gallery.includes(board.caption));
 }
 assert.equal((gallery.match(/<figure /g)||[]).length,8);
 assert.ok(full.includes(gallery.trimEnd()));
 for(const x of [gallery]){
  for(const [,url] of x.matchAll(/href="(\.\.\/docs\/ui-193\/[^"]+\.png)" data-mkt-image-view/g)){
   assert.ok((await stat(new URL('../kamera/'+url,import.meta.url))).size>100_000);
  }
 }
});

test('build generates optimized images only from local public illustrations, after the site snapshot',async()=>{
 const [pipeline,workflow]=await Promise.all([
  read('scripts/optimize-marketing-images.mjs'),read('.github/workflows/pages.yml')]);
 for(const name of ['home-security-hero','home-security-how-it-works','ds-logo','01-pulpit','07-telefon','08-konto-i-przyciski'])assert.ok(pipeline.includes(name));
 assert.ok(pipeline.includes('.webp({quality:'));
 assert.ok(pipeline.includes('withoutEnlargement:true'));
 assert.ok(!pipeline.includes('camera')||pipeline.includes('camera, video streams'),'output does not manipulate camera video');
 const rsync=workflow.indexOf('rsync -a'),images=workflow.indexOf('node scripts/optimize-marketing-images.mjs _site'),upload=workflow.indexOf('uses: actions/upload-pages-artifact');
 assert.ok(rsync>0&&images>rsync&&upload>images,'transcoding runs only after dist copy, before upload');
 assert.ok(workflow.includes('node --check scripts/optimize-marketing-images.mjs'));
});

test('marketing updates retain SW version consistency and original image links',async()=>{
 const [sw,app,manifest,index,source]=await Promise.all([
  read('kamera/sw.js'),read('kamera/app.js'),read('kamera/version.json'),
  read('kamera/panel.html'),read('design/marketing/home.html')]);
 const build=JSON.parse(manifest).version;
 assert.ok(/^\d+$/.test(build));
 assert.ok(app.includes('const VERSION = "'+build+'"'));
 const shell=app.match(/SERVICE_WORKER_BUILD = "(\d+)"/)?.[1];
 assert.ok(/^\d+$/.test(shell));
 assert.ok(sw.includes('kamera-domowa-shell-v'+shell));
 assert.ok(sw.includes('./app.js?v='+build));
 assert.ok(index.includes('home-security-build" content="'+build+'"'));
 assert.ok(index.includes('app.js?v='+build));
 assert.ok(source.includes('src="assets/site-hero-dom.webp"'));
});

test('public branding retains optimized assets and locked screens use a compact vector shield',async()=>{
 const [html,optimizer,workflow]=await Promise.all([
   read('kamera/panel.html'),read('scripts/optimize-marketing-images.mjs'),
   read('.github/workflows/pages.yml')
 ]);
 const privateLogos=[...html.matchAll(/<img class="(?:dsBrandLogo|dsPanelLogo)"[^>]+>/g)];
 assert.equal(privateLogos.length,4);
 for(const logo of privateLogos)assert.ok(logo[0].includes('src="assets/hs-logo.webp"'));
 const {stat}=await import('node:fs/promises');
 assert.ok((await stat(new URL('../kamera/assets/hs-logo.webp',import.meta.url))).size<20000,'compact panel logo');
 assert.ok(optimizer.includes("out:'kamera/assets/ds-logo-192.webp'"));
 assert.ok(workflow.includes('_site/kamera/assets/ds-logo-192.webp'));
});
