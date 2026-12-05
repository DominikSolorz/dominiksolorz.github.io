import test from "node:test";
import assert from "node:assert/strict";
import {captureRewindFrame, createRewindRing, validRewindFrame, rewindProof, validRewindRequest} from "../kamera/core/live-rewind.mjs";
const image="data:image/jpeg;base64,abc=";
test("rewind returns the exact second, never approximates a missing frame, and forgets expired frames",()=>{
 let now=20_000;
 const ring=createRewindRing({limit:5,now:()=>now});
 assert.equal(ring.capture(now,image),true);
 assert.equal(ring.capture(now+500,image),false);
 ring.capture(22_000,image);now=22_000;
 assert.deepEqual(ring.read(),{from:20,to:22});
 assert.deepEqual(ring.read(21),{from:20,to:22,missing:true});
 assert.deepEqual(ring.read(22),{from:20,to:22,at:22,image});
 now=27_000;assert.deepEqual(ring.read(22),{empty:true});
});
test("rewind buffers are cleared on stop and reject large frames, non-JPEG URLs and stale requests",()=>{
 const ring=createRewindRing({now:()=>25_000});
 assert.equal(validRewindFrame("data:image/svg+xml;base64,a="),false);
 assert.equal(ring.capture(24_000,"data:image/jpeg;base64,"+"a".repeat(41_000)),false);
 ring.capture(25_000,image);ring.clear();assert.deepEqual(ring.read(),{empty:true});
 assert.equal(validRewindRequest(25,25_000,25_001),true);
 assert.equal(validRewindRequest(null,25_000,55_001),false);
 assert.notEqual(rewindProof("owner",25,25_000),rewindProof("other",25,25_000));
 assert.notEqual(rewindProof("owner",25,25_000),rewindProof("owner",26,25_000));
});

test("rewind capture falls back to a JPEG small enough for its channel",()=>{
  const sizes=[];
  const canvas={width:0,height:0,getContext:()=>({drawImage(){}}),
    toDataURL(_,q){sizes.push([this.width,this.height,q]);return sizes.length<3?"data:image/jpeg;base64,"+"a".repeat(42000):image;}};
  assert.equal(captureRewindFrame({videoWidth:1920,videoHeight:1080,readyState:2},canvas),image);
  assert.deepEqual(sizes,[[320,180,.55],[320,180,.35],[240,135,.4]]);
});

import {createRewindSession} from "../kamera/core/live-rewind.mjs";

function sessionFixture() {
  let n=0, now=1_000_000;
  const rows=new Map();
  const calls=[];
  const rewind=createRewindSession({now:()=>now,newId:()=>String(++n),store:{
    async put(id,sec,image){calls.push('put');rows.set(id+'/'+sec,image);},
    async get(id,sec){calls.push('get');return rows.get(id+'/'+sec);},
    async deleteSession(id){calls.push('clear');for(const key of rows.keys())if(key.startsWith(id+'/'))rows.delete(key);},
    async clearAbandoned(){rows.clear();}
  }});
  return {rewind,rows,calls,now:at=>{now=at;}};
}

test("a recording retains its exact opening frame past 5 min, 10 min and a file rotation", async()=>{
 const {rewind,rows,calls,now}=sessionFixture(),begin=1000_000;
 rewind.begin(begin);
 assert.equal(rewind.capture(begin,image),true);
 assert.equal((await rewind.read(1000)).image,image);
 for(const sec of [1300,1600,1720]){
   now(sec*1000);rewind.begin(begin);
   assert.equal(rewind.capture(sec*1000,image),true);
   await new Promise(resolve=>setImmediate(resolve));
 }
 const writes=calls.filter(x=>x==='put').length;
 assert.deepEqual(await rewind.read(1000),{from:1000,to:1720,at:1000,image});
 assert.deepEqual(await rewind.read(1599),{from:1000,to:1720,missing:true});
 assert.equal(calls.filter(x=>x==='put').length,writes,'reads must not create data or trigger a recorder command');
 assert.equal(rows.size,4);
});

test("stopping or changing the recorder session cannot serve old frames",async()=>{
 const {rewind,rows,now}=sessionFixture();
 rewind.begin(1000_000);rewind.capture(1000_000,image);
 await rewind.read();
 rewind.begin(1100_000);now(1100_000);
 assert.deepEqual(await rewind.read(1000),{empty:true});
 assert.equal(rewind.capture(1100_000,image),true);
 assert.deepEqual(await rewind.read(1100),{from:1100,to:1100,at:1100,image});
 assert.deepEqual([...rows.keys()],['2/1100']);
 rewind.clear();assert.deepEqual(await rewind.read(),{empty:true});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(rows.size,0);
});

test("slow or unavailable preview storage never queues unlimited JPEGs and gives an explicit warning",async()=>{
 let finish, now=1000_000;
 const rewind=createRewindSession({now:()=>now,newId:()=>'a',store:{
   put:()=>new Promise((_,reject)=>{finish=reject;}), async deleteSession(){},async get(){throw Error('offline');}
 }});
 rewind.begin(now);
 assert.equal(rewind.capture(now,image),true);
 await Promise.resolve();
 assert.equal(rewind.capture(now+1000,image),false);
 finish(Error('quota'));
 assert.deepEqual(await rewind.read(),{empty:true,limited:true});
 assert.equal(rewind.capture(now+1000,image),false);
 rewind.clear();
 assert.deepEqual(await rewind.read(),{empty:true});
});

test("late frame during an old session cannot leak into a new session",async()=>{
 let resolveGet, id=0;
 const rewind=createRewindSession({now:()=>1000_000,newId:()=>String(++id),store:{
   async put(){},get:()=>new Promise(resolve=>{resolveGet=resolve;}),async deleteSession(){}
 }});
 rewind.begin(1000_000);rewind.capture(1000_000,image);
 await rewind.read();
 const old=rewind.read(1000);
 rewind.begin(1001_000);resolveGet(image);
 assert.deepEqual(await old,{empty:true});
});
