import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {PGlite} from '@electric-sql/pglite';
import {chromium} from 'playwright-core';
import {createGuestHandler} from './guest-http.mjs';

test('Windows owner screen creates exact access and revokes it against local test database',async t=>{
  const db=await PGlite.create();
  t.after(()=>db.close());
  await db.exec(await readFile(new URL('./guest-invites.sql',import.meta.url),'utf8'));
  const src=await readFile(new URL('./guest-owner-panel.mjs',import.meta.url));
  const origin='https://owner-ui.invalid';
  const handler=createGuestHandler({origin,query:db.query.bind(db),auth:async()=>({id:'owner'}),
    ownsCamera:async(o,c)=>o==='owner'&&c==='front',allowAttempt:async()=>true,manualKey:Buffer.alloc(32,13)});
  const server=createServer(async(req,res)=>{
    if(req.url==='/guest-owner-panel.mjs'){res.setHeader('content-type','text/javascript');return res.end(src);}
    if(req.url?.startsWith('/guest/')&&req.method==='POST'){
      const h={...req.headers,origin};
      try{
        const r=await handler(new Request(origin+req.url,{method:'POST',headers:h,
          body:Readable.toWeb(req),duplex:'half'}));
        res.writeHead(r.status,Object.fromEntries(r.headers));return res.end(Buffer.from(await r.arrayBuffer()));
      }catch{res.writeHead(500);return res.end();}
    }
    res.setHeader('content-type','text/html');
    res.end('<main></main><script type="module">import {mountGuestOwner} from "/guest-owner-panel.mjs";mountGuestOwner(document.querySelector("main"),{windowsOwner:true,cameras:[{id:"front",title:"Wejście"}]});</script>');
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.getByLabel('Identyfikator konta odbiorcy').fill('guest');
  await page.getByLabel('Czas dostępu w minutach').fill('75');
  await page.getByText('Dźwięk z kamery',{exact:true}).click();
  await page.getByText('Zmiana powiększenia podglądu',{exact:true}).click();
  await page.getByRole('button',{name:'Utwórz zaproszenie'}).click();
  await page.waitForFunction(()=>/^1 [0-9]{8}$/.test(document.querySelector('output').textContent));
  const {rows}=await db.query("select recipient_id,camera_id,capabilities,extract(epoch from access_until-access_from)::int as seconds from hs_guest_private.invitation");
  assert.deepEqual(rows,[{recipient_id:'guest',camera_id:'front',capabilities:['audio','settings.preview_zoom'],seconds:4500}]);
  await page.getByRole('button',{name:'Cofnij to zaproszenie'}).click();
  await page.getByText('Dostęp cofnięty.',{exact:true}).waitFor();
  assert.equal(await page.locator('output').textContent(),'');
  assert.equal((await db.query('select revoked_at is not null as revoked from hs_guest_private.invitation')).rows[0].revoked,true);
});
