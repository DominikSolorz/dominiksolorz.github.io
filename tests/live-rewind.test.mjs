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
