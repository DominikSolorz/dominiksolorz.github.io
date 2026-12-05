import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('Profile links to the existing full settings routes without duplicate settings navigation',async()=>{
 const [profile, app, desktop, mobile, panel] = await Promise.all(['kamera/account-ui.mjs','kamera/app.js','kamera/desktop.js','kamera/mobile.js','kamera/panel.html'].map(read));
 assert.match(profile,/settings\.textContent = 'Ustawienia'/);
 assert.match(profile,/dialog\.close\(\);\s*openSettings\(\);/);
 assert.match(app,/dispatchEvent\(route\)\) setWorkspace\("settings"\)/);
 assert.match(desktop,/addEventListener\("hs-open-program-settings", event => \{[\s\S]{1,950}?setActive\("settings"\)/);
 assert.match(mobile,/hs-open-program-settings[^\n]+setView\("settings"\)/);
 assert.doesNotMatch(desktop,/data-desktop-view="settings"/);
 assert.doesNotMatch(mobile,/data-hs-side="settings"|data-open-mobile-view="settings"/);
 assert.doesNotMatch(panel,/data-menu-view="settings"/);
 assert.match(desktop,/data-desktop-view="live"[\s\S]*data-desktop-view="events"/);
 assert.match(mobile,/data-open-mobile-view="camera">Kamery/);
 assert.match(mobile,/menuDrawer\.append\(menuPage\.querySelector\('\.mobileFunctionLinks'\)\.cloneNode\(true\)\)/);
 assert.match(mobile,/id="hsPhoneLiveTile" aria-label="Włącz podgląd" aria-pressed="false"/);
});
