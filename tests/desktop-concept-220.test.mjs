import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {panelStylesheet,panelSection} from './helpers/panel-css.mjs';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('real HOME SECURITY 220 owner interface loads the UI-concept design last and offline',async()=>{
 const [html,sw,css,version,app]=await Promise.all([
  'kamera/panel.html','kamera/sw.js','kamera/panel.css',
  'kamera/version.json','kamera/app.js'].map(read));
 const release=JSON.parse(version).version;
 const shell=app.match(/SERVICE_WORKER_BUILD = "(\d+)"/)?.[1];
 assert.ok(/^\d+$/.test(release)&&/^\d+$/.test(shell),'manifest and service worker revisions must be numeric');
 assert.ok(app.includes('const VERSION = "'+release+'"'));
 assert.ok(app.includes('SERVICE_WORKER_BUILD = "'+shell+'"'));
 assert.ok(sw.includes('kamera-domowa-shell-v'+shell));
 assert.ok(html.includes('home-security-build" content="'+release+'"'));
 assert.ok(html.includes('app.js?v='+release));
 const desktopScript=html.match(/desktop\.js\?v=\d+/)?.[0];assert.ok(desktopScript);
 assert.ok(sw.includes('./'+desktopScript));
 const sheet=panelStylesheet(html);
 assert.ok(sw.includes('./'+sheet),'the single panel stylesheet is available offline');
 assert.ok((await panelSection('interface-concept.css')).length>10000);
 assert.ok(css.length>10000,'design is implemented in production CSS, not merely a concept document');
});

test('the styling applies to all real operator screens and is not a fake screenshot overlay',async()=>{
 const css=await panelSection('interface-concept.css');
 for(const selector of ['.desktopSidebar','.desktopNav','.desktopBrand','.topbar','.desktopContext',
  '.desktopCameraTile','.desktopEventsDrawer','.desktopControlsScreen','.desktopSettingsScreen',
  '.desktopEventsScreen','.desktopDiagnosticsScreen','.componentCards','.componentCard',
  '.archiveModal','.archiveModalHead','.archiveStorageSidebar','.mobileAppHeader','.mobileBottomNav']){
  assert.ok(css.includes(selector),'missing real screen selector '+selector);
 }
 for(const status of ['error','failed','auth_required','permission_required','degraded','recording','connected']){
  assert.ok(css.includes('[data-state='+status+']'),'real diagnostic state not styled: '+status);
 }
 assert.ok(css.includes('object-fit:contain'));
 assert.ok(!css.includes('filter:none'),'visual mode controls may apply user-selected camera filters');
 assert.ok(css.includes('#stage video'));
 assert.ok(!css.includes('01-pulpit.png'),'must not substitute a mockup for camera frames');
 assert.ok(!css.includes('07-telefon.png'),'must not substitute a mockup for real mobile owner panel');
 assert.ok(!css.includes('data:image/'),'must not bake test snapshots into UI');
 assert.ok(!css.includes('background-image:url('));
});

test('special-purpose police and military themes remain independent and user motion settings are respected',async()=>{
 const css=await panelSection('interface-concept.css');
 for(const cls of ['html.desktopMode:not(.policeCommand):not(.usMilitary)',
  'html.mobileOwnerMode:not(.policeCommand):not(.usMilitary)'])
  assert.ok(css.includes(cls));
 assert.ok(css.includes('@media(prefers-reduced-motion:reduce)'));
 assert.ok(css.includes(':focus-visible'));
 assert.ok(css.includes('button:disabled'));
 assert.ok(css.includes('@media(min-width:1024px) and (max-width:1410px)'));
 assert.ok(css.includes('@media(max-width:430px)'));
 assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length,'CSS braces are balanced');
});

test('desktop navigation derives current location from real router and never claims recording success',async()=>{
 const [desktop,panels,html]=await Promise.all([
  'kamera/desktop.js','kamera/workspace-panels.mjs','kamera/panel.html'].map(read));
 assert.ok(desktop.includes('setAttribute("aria-current", "page")'));
 assert.ok(desktop.includes('removeAttribute("aria-current")'));
 assert.ok(desktop.includes('desktopSummaryCamera">Sprawdzam…'));
 assert.ok(!desktop.includes('<strong>Gotowy</strong><small>wykrywanie ruchu i dźwięku'));
 assert.ok(desktop.includes('Podgląd obrazu nie potwierdza zapisanego nagrania'));
 assert.ok(desktop.includes('mountDiagnosticWorkspace'));
 assert.ok(desktop.includes('mirrorLivePreview'));
 assert.ok(desktop.includes('data-desktop-view="archive"'));
 assert.ok(panels.includes('Nie potwierdzono zamkniętego pliku.'));
 assert.ok(html.includes('id="stage"'));
});

test('Windows WebView2 preview uses the updated bundle but does not change release identity or private data',async()=>{
 const [program,project,installer]=await Promise.all([
  'desktop-client/Program.cs','desktop-client/HomeSecurityDesktop.csproj',
  'desktop-client/installer/HomeSecurityDesktop.iss'].map(read));
 const installedWeb=Number(program.match(/WebPanelBuild = "(\d+)"/)?.[1]);
 const currentWeb=Number(JSON.parse(await read('kamera/version.json')).version);
 const nativeVersion=program.match(/DesktopVersion = "([\d.]+)"/)?.[1];
 assert.ok(installedWeb>=220&&installedWeb<=currentWeb,'native bundle must never point to a future web build');
 assert.ok(/^\d+\.\d+\.\d+$/.test(nativeVersion),'native release must be semantic');
 assert.ok(project.includes('<Version>'+nativeVersion+'</Version>'));
 assert.ok(installer.includes('AppVersion "'+nativeVersion+'"'));
 assert.ok(program.includes('installedShell = DesktopVersion + ":" + WebPanelBuild'));
 const clear=program.match(/Storage.clearDataForOrigin[\s\S]*?\);/);
 assert.ok(clear,'bundle migration should retain explicit cache migration');
 assert.ok(!/indexeddb|local_storage|cookies/i.test(clear[0]),'installed UI preview must not reset auth or recordings');
});

test('real desktop UI preview is a downloadable CI artifact rather than a fake released installer',async()=>{
 const workflow=await read('.github/workflows/desktop-ui-preview.yml');
 assert.ok(workflow.includes('workflow_dispatch:'));
 assert.ok(workflow.includes('desktop-client/build-release.ps1'));
 assert.ok(workflow.includes('actions/upload-artifact@v4'));
 assert.ok(workflow.includes('preview'));
 assert.ok(!workflow.includes('desktop-update.json'),'preview must not rewrite live auto-update manifest');
});

test('native Windows navigation groups secondary tools and preserves matching cached assets',async()=>{
 const [desktop,css,html,sw]=await Promise.all(['kamera/desktop.js','kamera/panel.css','kamera/panel.html','kamera/sw.js'].map(read));
 const compact=desktop.replace(/\r\n/g,'\n').match(/if \(document\.documentElement\.dataset\.clientRuntime === "windows"\) \{([\s\S]*?)\n  \}\n  const navPaths/)?.[1];
 assert.ok(compact,'the compact menu must not run in desktop browsers or PWA');
 assert.match(compact,/createElement\("details"\)/);
 assert.match(compact,/createElement\("summary"\)/);
 for(const tool of ['map','schedule','diagnostics','ctrl']) assert.ok(compact.includes('"'+tool+'"'),tool+' is still reachable');
 assert.doesNotMatch(desktop,/data-hs-go="updates"|desktop\.update\.check/, 'no manual check; the native offer appears automatically');
 assert.match(compact,/profile\.title = "Mój profil"/);
 assert.match(compact,/textContent = "Dom"/);
 assert.match(css,/\.desktopMore:not\(\[open\]\)>\.desktopMoreTools\{display:none\}/);
 for(const asset of ['panel.css','desktop.js']) {
  const source=html.split('"').find(value=>value.startsWith(asset+'?v='));
  assert.ok(source && sw.includes('"./'+source+'"'),asset+' cache must match the panel');
 }
});
