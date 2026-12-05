import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {PGlite} from '@electric-sql/pglite';
import {chromium} from 'playwright-core';
import {createGuestHandler} from './guest-http.mjs';
import {guestQrDigest} from '../guest-qr.mjs';
test('phone viewport accepts QR after all three document actions',async t=>{
  const db=await PGlite.create();t.after(()=>db.close());
  await db.exec(await readFile(new URL('./guest-invites.sql',import.meta.url),'utf8'));
  const src=await readFile(new URL('./guest-receiver-panel.mjs',import.meta.url));
  const qr='v1.1.'+Buffer.alloc(32,42).toString('base64url');
  await db.exec("insert into hs_guest_private.document_revision(terms,privacy,notice) values ('T','P','N')");
  await db.query(`insert into hs_guest_private.invitation(serial,qr_digest,owner_id,recipient_id,camera_id,expires_at,access_from,access_until,capabilities)
    values (1,$1,'owner','guest','cam',now()+interval '15 min',now()+interval '30 min',now()+interval '60 min',array['live'])`,[guestQrDigest(qr).digest]);
  const origin='https://guest-ui.invalid';
  const handler=createGuestHandler({origin,query:db.query.bind(db),auth:async()=>({id:'guest'}),
    ownsCamera:async()=>false,allowAttempt:async()=>true,manualKey:Buffer.alloc(32,13)});
  const server=createServer(async(req,res)=>{
    if(req.url==='/guest-receiver-panel.mjs'){res.setHeader('content-type','text/javascript');return res.end(src);}
    if(req.url==='/guest/accept'&&req.method==='POST'){
      const h={...req.headers,origin};
      try{
        const r=await handler(new Request(origin+req.url,{method:'POST',headers:h,
          body:Readable.toWeb(req),duplex:'half'}));res.writeHead(r.status,Object.fromEntries(r.headers));
        return res.end(Buffer.from(await r.arrayBuffer()));
      }catch{res.writeHead(500);return res.end();}
    }
    res.setHeader('content-type','text/html');
    res.end('<main></main><script type="module">import {mountGuestReceiver,consumeInviteFragment} from "/guest-receiver-panel.mjs";const qr=consumeInviteFragment(window);mountGuestReceiver(document.querySelector("main"),{signedIn:true,qr,documents:{terms:{url:"/terms",version:"T"},privacy:{url:"/privacy",version:"P"},notice:{url:"/notice",version:"N"}}});</script>');
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>server.close(resolve)));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
  await page.goto('http://127.0.0.1:'+server.address().port+'/#invite='+qr);
  await page.getByText('Wczytano zaproszenie z QR.',{exact:false}).waitFor();
  assert.equal(new URL(page.url()).hash,'');
  const accept=page.getByRole('button',{name:'Przyjmij zaproszenie'});
  assert.equal(await accept.isEnabled(),false);
  await page.getByLabel('Akceptuję regulamin',{exact:true}).check();
  await page.getByLabel('Zapoznałem się z polityką prywatności',{exact:true}).check();
  assert.equal(await accept.isEnabled(),false);
  await page.getByLabel('Zapoznałem się z informacją RODO',{exact:true}).check();
  await accept.click();
  await page.getByText('Zaproszenie przyjęte. Dostęp od',{exact:false}).waitFor();
  assert.equal((await db.query('select serial from hs_guest_private.camera_grant')).rows.length,1);
  assert.equal((await db.query("select * from hs_guest_private.camera_permissions('guest','cam')")).rows.length,0);
  assert.equal(await page.locator('body').textContent().then(x=>x.includes(qr)),false);
});
