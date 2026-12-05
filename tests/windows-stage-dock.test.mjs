import {readFile} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('native Windows places the existing zoom controls in the stage dock',async()=>{
 const [desktop,css,panel,sw]=await Promise.all(['kamera/desktop.js','kamera/panel.css','kamera/panel.html','kamera/sw.js'].map(read));
 assert.match(desktop,/const zoomDock = \$\("zoomBar"\);\s*if \(zoomDock\) tools\.append\(zoomDock\);/);
 assert.match(css,/html\.desktopMode\[data-client-runtime="windows"\][^\n]*#zoomBar:not\(\[hidden\]\)\{\s*position:static!important/);
 assert.match(css,/@media \(max-width:760px\),\(max-height:520px\)/);
 for(const version of ['desktop.js?v=86','panel.css?v=55']){
  assert.ok(panel.includes(version),version);assert.ok(sw.includes('./'+version),version);
 }
});
