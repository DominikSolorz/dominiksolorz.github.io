import test from 'node:test';
import assert from 'node:assert/strict';
import {faceEventsBetween,createLocalFaceHistory} from '../kamera/face-local/face-history.mjs';
test('history captures only newly completed visible events, without saving scores',()=>{
 const before={blinks:2,mouthOpens:1};
 assert.deepEqual(faceEventsBetween(before,{visible:true,blinks:3,mouthOpens:2,frame:'private'},42),[{at:42,kind:'blink'},{at:42,kind:'mouth-open'}]);
 assert.deepEqual(faceEventsBetween(before,{visible:false,blinks:3,mouthOpens:1},42),[]);
 assert.deepEqual(faceEventsBetween(before,{visible:true,blinks:0,mouthOpens:0},42),[]);
 assert.deepEqual(faceEventsBetween(before,{visible:true,blinks:3,mouthOpens:1},NaN),[]);
});
test('constructing history does not open a database and invalid events cannot trigger storage',async()=>{
 let opens=0; const store=createLocalFaceHistory({indexedDB:{open(){opens++;throw Error('unexpected');}}});
 await assert.rejects(store.record({at:42,kind:'image'}));
 assert.equal(opens,0);
});
