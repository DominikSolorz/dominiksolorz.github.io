import test from 'node:test';
import assert from 'node:assert/strict';
import {guestOwnerRequest} from './guest-owner-panel.mjs';
test('owner can schedule a camera, recipient and separate media/settings',()=>{
  const now=Date.parse('2026-01-01T10:00:00Z');
  const req=guestOwnerRequest({camera:'front',recipient:' guest ',start:'2026-01-01T10:30:00Z',
    minutes:45,capabilities:['audio','settings.preview_zoom']},now);
  assert.deepEqual(req,{camera:'front',recipient:'guest',startInMinutes:30,minutes:45,capabilities:['audio','settings.preview_zoom']});
  assert.equal(guestOwnerRequest({...req,start:''},now).startInMinutes,0);
});
test('rejects unknown settings, missing consent, repeated scopes and past hours',()=>{
  const now=Date.parse('2026-01-01T10:00:00Z');
  const f={camera:'front',recipient:'guest',minutes:45,capabilities:['live']};
  for(const overrides of [{capabilities:['settings.pin']},{capabilities:[]},{capabilities:['live','live']},
     {start:'2026-01-01T09:30:00Z'},{camera:''},{recipient:''},{minutes:1}]){
    assert.throws(()=>guestOwnerRequest({...f,...overrides},now));
  }
});
