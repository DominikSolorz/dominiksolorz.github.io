import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('every legal book references the current mobile reading surface and narration',async()=>{
 const names=['polityka-prywatnosci','rodo','regulamin','zasady-korzystania','instrukcja','jak-dziala'];
 for(const n of names){
  const html=await read('kamera/'+n+'.html');
  assert.match(html,/legal-premium\.css\?v=23/);
  assert.match(html,/document-book\.mjs\?v=21/);
 }
 const sw=await read('kamera/sw.js');
 assert.match(sw,/legal-premium\.css\?v=23/);
 assert.match(sw,/document-book\.mjs\?v=21/);
});

test('reading ink stays dark on cream, with system contrast support and no cramped tab strip',async()=>{
 const css=await read('kamera/legal-premium.css');
 assert.match(css,/:root:has\(>body\.legalPage\)\{color-scheme:only light\}/);
 assert.match(css,/\.hsBookGuidedSheet\{\s*color-scheme:only light;color:#2d2117!important;\s*background:#fff5df!important/);
 assert.match(css,/@media\(forced-colors:active\)[\s\S]*background:Canvas!important;color:CanvasText!important/);
 assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:6px;overflow:visible/);
 assert.match(css,/\.hsBookQuill::after\{width:20px;height:26px/);
});
