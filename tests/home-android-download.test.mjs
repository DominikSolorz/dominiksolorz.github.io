import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('home download chapter offers the official Android APK with a clearly separate Neon web route',async()=>{
 const paths=['design/marketing/home.html','kamera/index.html','kamera/o-systemie.html','kamera/panel.html'];
 const downloads=await read('kamera/pobierz.html');
 const official=downloads.match(/https:\/\/github\.com\/DominikSolorz\/dominiksolorz\.github\.io\/releases\/download\/android-[0-9.]+\/HOME-SECURITY-Android-[0-9.]+\.apk/)?.[0];
 assert.ok(official);
 for(const f of paths){
  const html=await read(f);
  assert.match(html,/href="#hs-pobierz"/);
  const section=html.match(/<section[^>]*id="hs-urzadzenia"[\s\S]*?<\/section>/)?.[0];
  assert.ok(section?.includes('id="hs-pobierz"'),f);
  assert.ok(section.includes('href="'+official+'">Pobierz APK na Androida<'),f);
  assert.match(section,/Obecny instalator APK nie obsługuje logowania Neon/);
  assert.match(section,/auth=login&amp;konto=neon/);
 }
});
