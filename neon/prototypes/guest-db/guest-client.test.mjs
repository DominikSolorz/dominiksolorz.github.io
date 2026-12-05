import test from 'node:test';
import assert from 'node:assert/strict';
import {connectGuestPeer} from './guest-client.mjs';
const grant={id:'1',owner:'owner',recipient:'guest',camera:'cam'};
const relay={iceServers:[{urls:['turns:turn.cloudflare.com:443?transport=tcp'],username:'short',credential:'temporal'}],validForSeconds:900};
function fixture(overrides={}){
  const events=[];
  const track={kind:'video',readyState:'live',stop:()=>events.push('track-stopped')};
  const stream={getVideoTracks:()=>[track],getAudioTracks:()=>[{kind:'audio',readyState:'live'}]};
  const peer={config:null,close:()=>events.push('peer-close'),
     addTransceiver:(t,opt)=>events.push({t,opt}),
     getConfiguration(){return this.config;},setConfiguration(x){this.config=x;events.push('new-config');},
     restartIce(){events.push('restart-ice');}};
  const run=args=>connectGuestPeer({grant,peerFactory:x=>{peer.config=x;events.push('peer-created');return peer;},
    fetcher:async(path,init)=>{
      assert.equal(init.redirect,'error');
      assert.equal(init.cache,'no-store');
      assert.equal(init.credentials,'same-origin');
      events.push([path,JSON.parse(init.body)]);
      if(overrides.response)return overrides.response(path,init);
      return Response.json(path==='/guest/turn'?relay:{id:'1',recipient:'guest',camera:'cam',live:true,video:true,audio:false,expiresAtMs:Date.now()+60000});
    },...args});
  return {events,track,stream,run,peer};
}
test('Windows uses authorized TURN and offers video only; closing does not stop camera',async()=>{
  const f=fixture();
  const c=await f.run({role:'owner',sender:{isWindowsSender:true,stream:f.stream}});
  assert.deepEqual(f.events.slice(0,3),[
    ['/guest/turn',{serial:'1',camera:'cam',role:'owner',counterparty:'guest'}],
    'peer-created',
    ['/guest/live-grant',{serial:'1',camera:'cam',recipient:'guest'}],
  ]);
  assert.equal(f.events[3].t.kind,'video');
  assert.equal(f.events[3].opt.direction,'sendonly');
  assert.equal(f.events.length,4);
  c.close();
  assert.equal(f.events.at(-1),'peer-close');
  assert.equal(f.events.includes('track-stopped'),false);
});
test('guest receives TURN but never adds a local track and can refresh relay',async()=>{
  const f=fixture();
  const c=await f.run({role:'guest'});
  assert.deepEqual(f.events,[['/guest/turn',{serial:'1',camera:'cam',role:'guest',counterparty:'owner'}],'peer-created']);
  await c.refreshRelay();
  assert.deepEqual(f.events.slice(-2),['new-config','restart-ice']);
  c.close();
  await assert.rejects(c.refreshRelay(),/closed/);
});
test('rejects sender input on guest and rejects sender outside Windows route',async()=>{
  const f=fixture();
  await assert.rejects(f.run({role:'owner',sender:{isWindowsSender:false,stream:f.stream}}),/Invalid/);
  await assert.rejects(f.run({role:'guest',sender:{isWindowsSender:true,stream:f.stream}}),/Invalid/);
  assert.deepEqual(f.events,[]);
});
test('never starts a peer when relay credentials are denied or point at an unknown host',async()=>{
  for(const response of [()=>new Response(null,{status:404}),
    ()=>Response.json({...relay,iceServers:[{urls:['turns:other.example:443?transport=tcp'],username:'u',credential:'c'}]})]){
    const f=fixture({response});
    await assert.rejects(f.run({role:'guest'}));
    assert.equal(f.events.includes('peer-created'),false);
  }
});
test('revocation between requesting TURN and attaching video fails closed',async()=>{
  const f=fixture({response:path=>path==='/guest/turn'?Response.json(relay):new Response(null,{status:404})});
  await assert.rejects(f.run({role:'owner',sender:{isWindowsSender:true,stream:f.stream}}),/not authorized/);
  assert.equal(f.events.some(x=>x?.t?.kind==='video'),false);
  assert.equal(f.events.filter(x=>x==='peer-close').length,1);
});

test('audio-only guest receives the Windows audio track, never video or an outgoing microphone',async()=>{
  const f=fixture({response:path=>Response.json(path==='/guest/turn'?relay:{
    id:'1',recipient:'guest',camera:'cam',live:true,video:false,audio:true,expiresAtMs:Date.now()+60000
  })});
  const c=await f.run({role:'owner',sender:{isWindowsSender:true,stream:f.stream}});
  const tracks=f.events.filter(x=>x?.t);
  assert.equal(tracks.length,1);
  assert.equal(tracks[0].t.kind,'audio');
  assert.equal(tracks[0].opt.direction,'sendonly');
  c.close();
});

test('only explicit exhausted relay quota falls back to direct; no paid relay and no permission bypass',async()=>{
  const warnings=[];
  const f=fixture({response:()=>Response.json({error:'relay_quota_exceeded'},{status:429})});
  const handle=await f.run({role:'guest',onRelayUnavailable:x=>warnings.push(x)});
  assert.deepEqual(warnings,['free_relay_limit']);
  assert.deepEqual(f.peer.config.iceServers,[{urls:['stun:stun.turnix.io:3478']}]);
  handle.close();
  const g=fixture({response:()=>Response.json({error:'too_many_attempts'},{status:429})});
  await assert.rejects(g.run({role:'guest'}));
  assert.equal(g.events.includes('peer-created'),false);
});
