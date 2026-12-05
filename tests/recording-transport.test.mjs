import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient,serve} from '../kamera/recproto.js';
class Channel extends EventTarget {
 readyState='open';bufferedAmount=0;send(data) {
   if(this.readyState!=='open')throw Error('closed');
   if(typeof data==='string' && Buffer.byteLength(data)>65_536)throw Error('maximum data message size');
   queueMicrotask(()=>this.peer.onmessage?.({data}));
 }
 close() {this.readyState='closed';this.onclose?.();this.dispatchEvent(new Event('close'));}
}
function pair(){const a=new Channel(),b=new Channel();a.peer=b;b.peer=a;return [a,b]}
test('days with many thumbnails and fragmented files survive the WebRTC message limit',async()=>{
 const [host,phone]=pair();const client=createClient();
 const thumbnail='data:image/jpeg;base64,'+'a'.repeat(36000);
 const list={files:Array.from({length:14},(_,start)=>({thumbnail,start,name:'Plik'+start}))};
 const blob=new Blob([new Uint8Array(180000).fill(5)],{type:'video/mp4'});
 serve(host,{list:async()=>list,file:async()=>({blob,meta:list.files[0]})});client.attach(phone);
 assert.deepEqual(await client.list('demo'),list);
 const progress=[];const got=await client.get('Plik0',(n,m)=>progress.push([n,m]));
 assert.equal(got.blob.size,180000);
 assert.equal(new Uint8Array(await got.blob.arrayBuffer())[179999],5);
 assert.deepEqual(progress.at(-1),[180000,180000]);
});
test('stalled transfers fail visibly and another fragment can be requested',async()=>{
 const [host,phone]=pair();const client=createClient({transferIdleMs:45});client.attach(phone);
 let cancel=false;
 host.onmessage=({data})=>{
   const m=JSON.parse(data);
   if(m.t==='cancel') {cancel=true;return;}
   if(m.name==='stuck') host.send(JSON.stringify({t:'res',id:m.id,file:{size:100}}));
   else {host.send(JSON.stringify({t:'res',id:m.id,file:{size:20}}));host.send(new Uint8Array(20));}
 };
 await assert.rejects(client.get('stuck'),/nie postępuje/);
 assert.equal((await client.get('new')).blob.size,20);
 assert.equal(cancel,true);
});
test('an old channel closing cannot reject requests on its replacement',async()=>{
 const [oldHost,oldPhone]=pair(),[host,phone]=pair();const client=createClient();
 client.attach(oldPhone);const stale=client.list('old');await Promise.resolve();
 client.attach(phone);await assert.rejects(stale,/odnowione/);
 serve(host,{days:async()=>['new']});const current=client.days();oldPhone.close();
 assert.deepEqual(await current,['new']);
});
