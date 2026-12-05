import {readFile} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('native Windows places the existing zoom controls in the stage dock',async()=>{
 const [desktop,css,panel,sw]=await Promise.all(['kamera/desktop.js','kamera/panel.css','kamera/panel.html','kamera/sw.js'].map(read));
 assert.match(desktop,/const zoomDock = \$\("zoomBar"\);\s*if \(zoomDock\) tools\.append\(zoomDock\);/);
 assert.match(css,/html\.desktopMode\[data-client-runtime="windows"\][^\n]*#zoomBar:not\(\[hidden\]\)\{\s*position:static!important/);
 assert.match(css,/@media \(max-width:760px\),\(max-height:520px\)/);
 for (const [asset, firstDockVersion] of [['desktop.js',86],['panel.css',55]]) {
  const versions=[...new Set([...panel.matchAll(/(?:desktop\.js|panel\.css)\?v=\d+/g)].map(m=>m[0]).filter(v=>v.startsWith(asset+'?')))];
  assert.equal(versions.length,1,asset+' must use one cache version in panel markup');
  const [version]=versions;
  assert.ok(Number(version.split('=')[1])>=firstDockVersion, version+' predates the dock fix');
  assert.ok(sw.includes('"./'+version+'"'),version+' must match the offline shell');
 }
});
