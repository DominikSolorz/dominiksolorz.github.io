import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../kamera/sw.js',import.meta.url),'utf8');
function startNavigation(path,{offline=false,cacheFailure=false,cached,networkGate,writeGate,fastWait=false,httpStatus=200}={}){
 const events={},writes=[],matches=[],requestModes=[];
 const scope={self:{location:new URL('https://dominiksolorz.github.io/kamera/sw.js'),addEventListener:(name,fn)=>events[name]=fn},URL,Response,
  setTimeout:fastWait?(fn)=>setTimeout(fn,4):setTimeout,clearTimeout,
  fetch:async(_request,options)=>{requestModes.push(options?.cache||'default');await networkGate;if(offline)throw Error('offline');return new Response('<h1>real page</h1>',{status:httpStatus,headers:{'content-type':'text/html'}});},
  caches:{open:async()=>({put:async(key)=>{await writeGate;if(cacheFailure)throw Error('quota');writes.push(key);}}),match:async(key)=>{matches.push(key);return cached?new Response(cached):undefined;}}};
 vm.runInNewContext(source,scope);let response,done;
 events.fetch({request:{url:'https://dominiksolorz.github.io'+path,method:'GET',mode:'navigate'},respondWith:promise=>response=promise,waitUntil:promise=>done=promise});
 return {response,done,writes,matches,requestModes};
}
async function navigate(path,options){
 const state=startNavigation(path,options);
 const response=await state.response;await state.done;
 return {...state,response};
}
test('blog navigation never replaces the cached panel document',async()=>{
 const value=await navigate('/kamera/blog/pierwsze-uruchomienie.html');
 assert.deepEqual(value.writes,['https://dominiksolorz.github.io/kamera/blog/pierwsze-uruchomienie.html']);
});
test('account navigation retains one query-free panel cache key',async()=>{
 assert.deepEqual((await navigate('/kamera/panel.html?auth=login')).writes,['./panel.html']);
});
test('offline article uses its own cached document, not a private panel or another article',async()=>{
 const value=await navigate('/kamera/blog/zapis-lokalny-i-drive.html',{offline:true,cached:'saved article'});
 assert.equal(await value.response.text(),'saved article');
 assert.deepEqual(value.matches,['https://dominiksolorz.github.io/kamera/blog/zapis-lokalny-i-drive.html']);
});
test('cache quota failure never turns a successful network navigation into an error',async()=>{
 const value=await navigate('/kamera/pomoc.html',{cacheFailure:true});assert.equal(value.response.status,200);
});
test('uncached offline public page gives an honest 503 response',async()=>{
 const value=await navigate('/kamera/blog/index.html',{offline:true});assert.equal(value.response.status,503);
});

test('public homepage and private panel never share an offline document cache key',async()=>{
 assert.deepEqual((await navigate('/kamera/?ui=phone')).writes,['./index.html']);
 assert.deepEqual((await navigate('/kamera/panel.html?auth=register')).writes,['./panel.html']);
 const home=await navigate('/kamera/?ui=phone',{offline:true,cached:'public home'});
 assert.deepEqual(home.matches,['./index.html']);
 const panel=await navigate('/kamera/panel.html?auth=login',{offline:true,cached:'panel'});
 assert.deepEqual(panel.matches,['./panel.html']);
});

test('a browser update bypasses stale HTML cache, preserving the authenticated panel route',async()=>{
 const value=await navigate('/kamera/panel.html?auth=login&hs_release=240&hs_refresh=123');
 assert.equal(value.response.status,200);
 assert.deepEqual(value.requestModes,['no-store']);
 assert.deepEqual(value.writes,['./panel.html'],'new HTML replaces old panel cache key');
});
test('a failed online update must not silently return an older cached screen',async()=>{
 const value=await navigate('/kamera/o-systemie.html?hs_release=240',{offline:true,cached:'outdated page'});
 assert.equal(value.response.status,503);
 assert.deepEqual(value.requestModes,['no-store']);
 assert.deepEqual(value.matches,[],'stale offline page must never be treated as an update');
});


test('the first page response does not wait for a slow cache write',async()=>{
 let finishWrite;
 const writeGate=new Promise(resolve=>finishWrite=resolve);
 const request=startNavigation('/kamera/',{writeGate});
 assert.equal((await request.response).status,200);
 assert.deepEqual(request.writes,[]);
 finishWrite();await request.done;
 assert.deepEqual(request.writes,['./index.html']);
});

test('a slow repeat visit shows only the saved public homepage and refreshes it in the background',async()=>{
 let finishNetwork;
 const networkGate = new Promise(resolve=>finishNetwork=resolve);
 const request=startNavigation('/kamera/?lang=pl',{cached:'cached home',networkGate,fastWait:true});
 assert.equal(await (await request.response).text(),'cached home');
 assert.deepEqual(request.matches,['./index.html']);
 assert.deepEqual(request.writes,[]);
 finishNetwork();await request.done;
 assert.deepEqual(request.writes,['./index.html']);
});

test('cold, sign-in, and requested update navigations never use the early cache shortcut',async()=>{
 for(const [path,cached] of [['/kamera/',undefined],['/kamera/panel.html?auth=login','cached panel'],['/kamera/?hs_release=306','cached home'],['/kamera/?code=fixture','cached home']]){
  let finishNetwork,settled=false;
  const networkGate=new Promise(resolve=>finishNetwork=resolve);
  const request=startNavigation(path,{cached,networkGate,fastWait:true});
  request.response.then(()=>settled=true);
  await new Promise(resolve=>setTimeout(resolve,12));
  assert.equal(settled,false,path);
  finishNetwork();
  assert.equal(await (await request.response).text(),'<h1>real page</h1>');
  await request.done;
 }
});


test('temporary errors use only the last copy of that public document',async()=>{
 const doc='/kamera/rodo.html';
 const value=await navigate(doc,{httpStatus:503,cached:'previous RODO'});
 assert.equal(await value.response.text(),'previous RODO');
 assert.deepEqual(value.matches,['https://dominiksolorz.github.io'+doc]);
 assert.deepEqual(value.writes,[]);
});
test('missing, login, and explicit-update pages are not masked by the temporary-error fallback',async()=>{
 for(const [path,httpStatus] of [['/kamera/rodo.html',404],['/kamera/panel.html?auth=login',503],['/kamera/?code=signed',503],['/kamera/?hs_release=306',503]]){
  const value=await navigate(path,{httpStatus,cached:'old content'});
  assert.equal(value.response.status,httpStatus,path);
  assert.deepEqual(value.matches,[],path);
 }
});
