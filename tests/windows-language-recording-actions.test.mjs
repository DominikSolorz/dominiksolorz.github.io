import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {translateWindows} from '../kamera/desktop-locale.mjs';
const read=p=>readFile(new URL('../kamera/'+p,import.meta.url),'utf8');

test('Windows defaults to English with the same language preference before login and in Settings',async()=>{
 const [locale,html,worker]=await Promise.all(['desktop-locale.mjs','panel.html','sw.js'].map(read));
 assert.match(locale,/if \(!nativeHost \|\| doc.documentElement.dataset.clientRuntime !== 'windows'\) return null/);
 assert.match(locale,/current = supported\(stored\) \? stored : 'en'/);
 for(const id of ['desktopWelcomeLanguage','desktopSettingsLanguage','desktopAuthLanguage','desktopPinLanguage'])assert.ok(locale.includes(id));
 assert.match(locale,/localStorage.setItem\(windowsLocaleKey,next\)/);
 assert.ok(worker.includes('./desktop-locale.mjs?v=1')&&worker.includes('./desktop-locale-en.mjs?v=1'));
 const v=html.match(/desktop\.js\?v=\d+/)?.[0];
 assert.ok(v&&worker.includes('"./'+v+'"'));
 assert.equal(translateWindows('Otwórz ustawienia nagrywania','en'),'Open recording settings');
 assert.match(translateWindows('Nie wykonano polecenia: System nie zezwolił na dostęp do kamery.','en'),/^Command not completed: /);
 assert.equal(translateWindows('Nagrania','pl'),'Nagrania');
});

test('the recorder being blocked does not mean the live camera should be stopped',async()=>{
 const [app,desktop]=await Promise.all(['app.js','desktop.js'].map(read));
 assert.match(app,/if \(mode !== "off" && !sender.hasCamera\) throw new Error\(sender.missingVideoTrackMessage\(\)\)/);
 assert.match(app,/recordingBlock:"outside-schedule"/);
 assert.match(app,/showRecordingSettings/);
 assert.match(app,/try \{ await archive.start\(s\); \}\s*catch \{/);
 assert.match(app,/if \(!live \|\| stream !== s \|\| prefs.mode === "off"\) return false/);
 assert.match(desktop,/event.detail\?\.group === "recording"/);
 assert.match(desktop,/settingsScreen.querySelector\('\[data-settings-group="recording"\]'\)/);
});
