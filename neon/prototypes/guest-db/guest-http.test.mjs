import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {Readable} from 'node:stream';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createGuestHandler} from './guest-http.mjs';

test('two authenticated simulated devices through HTTP and local PostgreSQL',async t=>{
  const db=await PGlite.create();
  t.after(()=>db.close());
  await db.exec(await readFile(new URL('./guest-invites.sql',import.meta.url),'utf8'));
  await db.exec("insert into hs_guest_private.document_revision(terms,privacy,notice) values ('T1','P1','N1')");
  const origin='https://home-security-test.invalid';
  const sessions=new Map([['owner-session','owner'],['guest-session','guest'],['other-session','other']]);
  let limited=false;
  const handle=createGuestHandler({origin,query:db.query.bind(db),manualKey:Buffer.alloc(32,99),
    auth:async request=>({id:sessions.get(request.headers.get('authorization'))}),
    ownsCamera:async (owner,camera)=>owner==='owner'&&camera==='demo-camera',
    issueTurn:async ({seconds})=>[{urls:['turns:turn.cloudflare.com:443?transport=tcp'],username:'short',credential:'temporary-'+seconds}],
    allowAttempt:async action=>!(action==='accept'&&limited),
  });
  const server=createServer(async (req,res)=>{
    const response=await handle(new Request(origin+req.url,{method:req.method,headers:req.headers,
      ...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})}));
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  const post=async(path,session,data,requestOrigin=origin)=>{
    const response=await fetch(base+'/guest/'+path,{method:'POST',
      headers:{'content-type':'application/json',authorization:session,origin:requestOrigin},
      body:JSON.stringify(data)});
    return {status:response.status, data:await response.json(),cache:response.headers.get('cache-control')};
  };
  const proposal={camera:'demo-camera',recipient:'guest',capabilities:['live'],minutes:60};
  const terms={terms:'T1',privacy:'P1',notice:'N1',termsAccepted:true,privacyAcknowledged:true,noticeAcknowledged:true};
  const verdict=(description,status,want)=>{assert.equal(status,want);t.diagnostic(description+': HTTP '+status);};
  verdict('Bez sesji', (await post('issue','',proposal)).status,401);
  verdict('Nie właściciel', (await post('issue','other-session',proposal)).status,403);
  verdict('Żądanie spoza własnej domeny', (await post('issue','owner-session',proposal,'https://other.invalid')).status,403);
  const a=await post('issue','owner-session',proposal);
  verdict('Właściciel zaprasza',a.status,201);
  assert.equal(a.cache,'no-store');
  const qr={...terms,method:'qr',code:a.data.token};
  const manual={...terms,method:'manual',code:a.data.manualCode};
  verdict('Inne konto nie przyjmuje zaproszenia',(await post('accept','other-session',qr)).status,404);
  verdict('Brak potwierdzenia dokumentu',(await post('accept','guest-session',{...qr,noticeAcknowledged:false})).status,404);
  verdict('Gość przyjmuje zaproszenie QR',(await post('accept','guest-session',qr)).status,200);
  verdict('Powtórne użycie tego zaproszenia kodem',(await post('accept','guest-session',manual)).status,404);
  const scope=await post('permissions','guest-session',{camera:'demo-camera'});
  verdict('Gość ma dostęp tylko do podglądu',scope.status,200);
  assert.deepEqual(scope.data.capabilities,['live']);
  verdict('Inna kamera nie jest udostępniona',(await post('permissions','guest-session',{camera:'other-camera'})).status,404);
  verdict('Ktoś inny nie może cofnąć dostępu',(await post('revoke','other-session',{serial:a.data.invitationId})).status,404);
  const lease={serial:a.data.invitationId,camera:'demo-camera',recipient:'guest'};
  const l=await post('live-grant','owner-session',lease);
  verdict('Nadajnik właściciela ma ważne pozwolenie',l.status,200);
  assert.equal(l.data.id,a.data.invitationId);
  assert.equal(l.data.live,true);
  verdict('Inne konto nie może sprawdzić pozwolenia',(await post('live-grant','other-session',lease)).status,404);
  const guestTurn={role:'guest',serial:a.data.invitationId,camera:'demo-camera',counterparty:'owner'};
  const ownerTurn={role:'owner',serial:a.data.invitationId,camera:'demo-camera',counterparty:'guest'};
  const relay=await post('turn','guest-session',guestTurn);
  verdict('Ważny gość może pobrać tymczasowy TURN',relay.status,200);
  assert.equal(relay.cache,'no-store');
  assert.equal(relay.data.validForSeconds,900);
  verdict('Właściciel też otrzymuje TURN',(await post('turn','owner-session',ownerTurn)).status,200);
  verdict('Obce konto nie otrzymuje TURN',(await post('turn','other-session',guestTurn)).status,404);
  verdict('Właściciel cofa dostęp',(await post('revoke','owner-session',{serial:a.data.invitationId})).status,200);
  verdict('Po cofnięciu brak dostępu',(await post('permissions','guest-session',{camera:'demo-camera'})).status,404);
  verdict('Nadajnik traci pozwolenie po cofnięciu',(await post('live-grant','owner-session',lease)).status,404);
  verdict('Cofnięty gość nie otrzyma nowych danych TURN',(await post('turn','guest-session',guestTurn)).status,404);
  const b=await post('issue','owner-session',proposal);
  verdict('Właściciel wydaje osobne zaproszenie',b.status,201);
  assert.notEqual(a.data.manualCode,b.data.manualCode);
  assert.notEqual(a.data.token,b.data.token);
  const second={...terms,method:'manual',code:b.data.manualCode};
  limited=true;
  verdict('Limit prób działa',(await post('accept','guest-session',second)).status,429);
  limited=false;
  verdict('Gość przyjmuje zaproszenie kodem ręcznym',(await post('accept','guest-session',second)).status,200);
  verdict('QR nie działa po przyjęciu kodem',(await post('accept','guest-session',{...terms,method:'qr',code:b.data.token})).status,404);

  verdict('Nie można delegować ochrony konta',(await post('issue','owner-session',{...proposal,capabilities:['settings.pin']})).status,400);
  const c=await post('issue','owner-session',{...proposal,startInMinutes:30,
    capabilities:['audio','settings.preview_zoom']});
  assert.equal(c.status,201);
  const later=await post('accept','guest-session',{...terms,method:'qr',code:c.data.token});
  verdict('Zaproszenie zaplanowane można przyjąć wcześniej',later.status,200);
  assert.ok(Date.parse(c.data.access_from)>Date.now());
  assert.deepEqual(later.data.capabilities,['audio','settings.preview_zoom']);
  const cLease={serial:c.data.invitationId,camera:'demo-camera',recipient:'guest'};
  verdict('Brak transmisji przed godziną startu',(await post('live-grant','owner-session',cLease)).status,404);
  await db.query("update hs_guest_private.invitation set access_from=now()-interval '1 second' where serial=$1",[c.data.invitationId]);
  const audio=await post('live-grant','owner-session',cLease);
  verdict('O wybranej porze aktywuje się tylko dźwięk',audio.status,200);
  assert.equal(audio.data.video,false);
  assert.equal(audio.data.audio,true);
});
