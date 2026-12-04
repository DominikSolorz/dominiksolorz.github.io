import test from 'node:test';
import assert from 'node:assert/strict';
import { createFaceCounter, readOneFace } from '../kamera/face-local/face-counter.mjs';
const frame = (leftEye=0, rightEye=0, jaw=0) => ({leftEye,rightEye,jaw});
test('counts one blink on reopening and an independent mouth opening on closing', () => {
  const c=createFaceCounter();
  c.sample(0,frame());
  c.sample(50,frame(.8,.9,.8));
  assert.equal(c.sample(120,frame(0,0,.8)).blinks,1);
  assert.equal(c.sample(200,frame()).mouthOpens,1);
  assert.equal(c.sample(230,frame()).blinks,1);
});
test('wink and long eye closure are not counted as a blink', () => {
  const c=createFaceCounter();
  c.sample(0,frame()); c.sample(100,frame(.95,0)); c.sample(170,frame());
  for(let t=200;t<=900;t+=100)c.sample(t,frame(.9,.9));
  assert.equal(c.sample(1000,frame()).blinks,0);
});
test('does not count gestures crossing a missing face or a discontinuity', () => {
  const c=createFaceCounter();
  c.sample(0,frame()); c.sample(80,frame(.9,.9,.9)); c.sample(150,null);
  assert.equal(c.snapshot().eyes,'unknown');
  assert.equal(c.sample(240,frame()).blinks,0);
  c.sample(300,frame(.9,.9,.9));
  assert.equal(c.sample(620,frame()).mouthOpens,0);
});
test('short jitter and invalid scores do not add events; reset clears counts', () => {
  const c=createFaceCounter();
  c.sample(0,frame()); c.sample(15,frame(.9,.9,.9)); c.sample(29,frame());
  c.sample(100,frame(.9,.9,NaN));
  assert.equal(c.sample(170,frame()).visible,true);
  c.sample(210,frame(.9,.9)); c.sample(280,frame());
  assert.equal(c.snapshot().blinks,1);
  assert.equal(c.reset().blinks,0);
  assert.equal(c.sample(330,frame()).blinks,0);
});
test('accepts only one detector face and exposes just the three required scores', () => {
  const categories=[{categoryName:'eyeBlinkLeft',score:.8},{categoryName:'eyeBlinkRight',score:.7},{categoryName:'jawOpen',score:.2},{categoryName:'unused',score:1}];
  assert.deepEqual(readOneFace({faceBlendshapes:[{categories}]}),frame(.8,.7,.2));
  assert.equal(readOneFace({faceBlendshapes:[]}),null);
  assert.equal(readOneFace({faceBlendshapes:[{categories},{categories}]}),null);
});

test('calibrated eyelids count a brief bilateral partial blink below the raw threshold', () => {
  const c=createFaceCounter(), both=(signal,open)=>({leftEye:signal,rightEye:signal,jaw:0,leftAperture:open,rightAperture:open});
  for(let t=0;t<=200;t+=40)c.sample(t,both(.1,.30));
  c.sample(240,both(.21,.22));
  assert.equal(c.sample(280,both(.12,.30)).blinks,1);
});
test('adaptive detection ignores slight jitter and one-eye closures', () => {
  const c=createFaceCounter(), sample=(l,r,s=.18)=>({leftEye:s,rightEye:s,jaw:0,leftAperture:l,rightAperture:r});
  for(let t=0;t<=200;t+=40)c.sample(t,sample(.30,.30,.1));
  c.sample(240,sample(.27,.26)); c.sample(280,sample(.30,.30,.1));
  c.sample(320,sample(.15,.30)); c.sample(360,sample(.30,.30,.1));
  assert.equal(c.snapshot().blinks,0);
});
