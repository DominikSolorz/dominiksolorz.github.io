import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=(await readFile(new URL('../kamera/panel-entry.mjs',import.meta.url),'utf8')).replace('export function','function');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('panel styles and vendor load together, while account code waits for both',async()=>{
 const order=[];
 const vendor={type:'',attributes:[{name:'src',value:'vendor.js'}]};
 const auth={type:'module',attributes:[{name:'src',value:'auth.js'},{name:'type',value:'module'}]};
 const document={
  createElement:()=>({setAttribute(name,value){this[name]=value;}}),
  getElementById(id){return {content:{querySelectorAll:()=>id==='panelStyles'?[{cloneNode:()=>({src:'panel.css'})}]:[vendor,auth]}};},
  head:{append(node){order.push(node);}},
  body:{append(node){order.push(node);}},
  documentElement:{classList:{remove(name){order.push({src:name});}}}
 };
 const window={addEventListener(){},dispatchEvent(){}};
 vm.runInNewContext(source,{window,document,URLSearchParams,Event,location:{search:'?auth=login',hash:'',pathname:'/kamera/panel.html'},sessionStorage:{getItem:()=>null}});
 assert.equal(window.__panelRuntimeStarted,true);
 assert.deepEqual(order.map(n=>n.src),['panel.css','vendor.js']);
 order[1].onload();await tick();
 assert.deepEqual(order.map(n=>n.src),['panel.css','vendor.js']);
 order[0].onload();await tick();
 assert.deepEqual(order.map(n=>n.src),['panel.css','vendor.js','publicLanding','auth.js']);
});
