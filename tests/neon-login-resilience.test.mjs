import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createNeonWebAccountClient,withinNeonDeadline} from '../kamera/neon-web-account.mjs';

test('a stalled SDK import fails closed without constructing a client after the timeout',async()=>{
 let resolve, created=0;
 const stalled=new Promise(r=>resolve=r);
 await assert.rejects(createNeonWebAccountClient({loadSDK:()=>stalled,timeoutMs:8}),x=>x.code==='HS_NEON_UNAVAILABLE');
 resolve({createClient(){created++;}});
 await new Promise(r=>setImmediate(r));
 assert.equal(created,0);
});

test('blocked SDK is reported without exposing internals; successful SDK keeps the same client mapping',async()=>{
 await assert.rejects(createNeonWebAccountClient({loadSDK:async()=>{throw Error('fixture-private');}}),x=>x.code==='HS_NEON_UNAVAILABLE'&&!x.message.includes('fixture-private'));
 const auth={};
 const api={from(){return this;},rpc(){return this;}};
 const client=await createNeonWebAccountClient({loadSDK:async()=>({createClient:()=>({auth,schema:name=>{assert.equal(name,'hs_api');return api;}})})});
 assert.equal(client.auth,auth);
 assert.equal(client.rpc(),api);
 assert.equal(await withinNeonDeadline(async()=>123,15),123);
});

test('Neon failure has recovery links and cannot be overwritten by the general boot error',async()=>{
 const [auth,panel,entry]=await Promise.all(['auth.js','panel.html','panel-entry.mjs'].map(p=>readFile(new URL('../kamera/'+p,import.meta.url),'utf8')));
 assert.match(auth,/window.dispatchEvent\(new Event\("hs-neon-unavailable"\)\);\s*throw error;/);
 assert.match(panel,/documents\.href="\.\/spis-podstron\.html"/);
 assert.match(panel,/retry\.addEventListener\("click",[\s\S]*?next\.searchParams\.set\("konto","neon"\)[\s\S]*?next\.searchParams\.set\("bootRetry",String\(Date\.now\(\)\)\)/);
 assert.match(panel,/b\.dataset\.kind==="neon-unavailable"/);
 assert.match(entry,/box\.dataset\?\.kind === "neon-unavailable"/);
});
