import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {PGlite} from '@electric-sql/pglite';
import {chromium} from 'playwright-core';

test('Chromium: revoke active guest video without stopping local recording',async t=>{
  const db=await PGlite.create();
  t.after(()=>db.close());
  await db.exec(await readFile(new URL('./guest-invites.sql',import.meta.url),'utf8'));
  await db.exec(`
    insert into hs_guest_private.document_revision(terms,privacy,notice) values ('T','P','N');
    insert into hs_guest_private.invitation(serial,qr_digest,owner_id,recipient_id,camera_id,expires_at,access_until,capabilities)
     values(1,repeat('a',64),'owner','guest','cam',now()+interval '60 minutes',now()+interval '60 minutes',array['live']);
    select * from hs_guest_private.accept_invitation('guest','qr',repeat('a',64),'T','P','N',true,true,true);
  `);
  assert.equal((await db.query("select * from hs_guest_private.live_grant('other','guest','cam',1)")).rows.length,0);
  assert.equal((await db.query("select * from hs_guest_private.live_grant('owner','guest','cam',2)")).rows.length,0);
  const source=await readFile(new URL('./guest-live.mjs',import.meta.url));
  const server=createServer(async (req,res)=>{
    if(req.url==='/guest-live.mjs'){res.setHeader('content-type','text/javascript');return res.end(source);}
    if(req.url==='/fixture/access'){
      const {rows}=await db.query('select * from hs_guest_private.live_grant($1,$2,$3,$4)',
        ['owner','guest','cam','1']);
      const r=rows[0];
      res.setHeader('cache-control','no-store');
      return res.end(JSON.stringify(r?{...r,expiresAtMs:Number(r.expires)}:null));
    }
    res.setHeader('content-type','text/html');
    res.end('<html><body></body></html>');
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(async ()=>{
    const {guardGuestPeer}=await import('/guest-live.mjs');
    const owner=new RTCPeerConnection(),guest=new RTCPeerConnection();
    const canvas=Object.assign(document.createElement('canvas'),{width:160,height:90});
    const ctx=canvas.getContext('2d');
    let hue=0;
    const paint=setInterval(()=>{ctx.fillStyle='hsl('+(hue+=10)+' 80% 45%)';ctx.fillRect(0,0,160,90);},25);
    const stream=canvas.captureStream(25);
    const recorder=new MediaRecorder(stream);
    const state=window.demo={owner,guest,stream,recorder,paint,chunks:0,frames:0,closed:null};
    recorder.ondataavailable=event=>{if(event.data.size)state.chunks++;};
    recorder.start(120);
    owner.onicecandidate=e=>{if(e.candidate) notYet(guest,e.candidate);};
    guest.onicecandidate=e=>{if(e.candidate) notYet(owner,e.candidate);};
    const waiting=new Map([[owner,[]],[guest,[]]]);
    function notYet(pc,c){if(pc.remoteDescription)void pc.addIceCandidate(c);else waiting.get(pc).push(c);}
    const drain=async pc=>{for(const c of waiting.get(pc).splice(0))await pc.addIceCandidate(c);};
    guest.ontrack=e=>{
      const v=Object.assign(document.createElement('video'),{muted:true,autoplay:true,playsInline:true,srcObject:e.streams[0]});
      document.body.append(v);
      const frame=()=>{state.frames++;v.requestVideoFrameCallback(frame);};
      v.requestVideoFrameCallback(frame);
    };
    const guard=guardGuestPeer({peer:owner,grant:{id:'1',recipient:'guest',camera:'cam'},
     readAccess:async(_g,signal)=>(await fetch('/fixture/access',{signal})).json(),
     pollMs:50,onClosed:reason=>{state.closed=reason;}});
    if(!await guard.ready)throw new Error('test grant not accepted');
    owner.addTrack(stream.getVideoTracks()[0],stream);
    await owner.setLocalDescription(await owner.createOffer());
    await guest.setRemoteDescription(owner.localDescription);
    await drain(guest);
    await guest.setLocalDescription(await guest.createAnswer());
    await owner.setRemoteDescription(guest.localDescription);
    await drain(owner);
  });
  await page.waitForFunction(()=>demo.frames>=5&&demo.chunks>=1,{},{timeout:10000});
  t.diagnostic('Gość odebrał co najmniej 5 klatek WebRTC; lokalny zapis działał');
  await db.query("select hs_guest_private.revoke_invitation('owner',1)");
  await page.waitForFunction(()=>demo.owner.connectionState==='closed'&&demo.closed==='access_lost',{},{timeout:5000});
  await page.waitForTimeout(500);
  const a=await page.evaluate(()=>({frames:demo.frames,chunks:demo.chunks}));
  await page.waitForTimeout(600);
  const b=await page.evaluate(()=>({frames:demo.frames,chunks:demo.chunks,recorder:demo.recorder.state,track:demo.stream.getVideoTracks()[0].readyState}));
  assert.equal(b.frames,a.frames);
  assert.ok(b.chunks>a.chunks);
  assert.equal(b.recorder,'recording');
  assert.equal(b.track,'live');
  t.diagnostic('Po cofnięciu: kolejne klatki gościa = 0, nowe porcje lokalnego nagrania = '+(b.chunks-a.chunks));
});
