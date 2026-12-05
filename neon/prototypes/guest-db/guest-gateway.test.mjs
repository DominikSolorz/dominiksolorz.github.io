import test from 'node:test';
import assert from 'node:assert/strict';
import {createGuestGateway,neonAccountResolver} from './guest-gateway.mjs';
const panel='https://owner.example.test';
const service='https://functions.example.test';
const dataApi='https://ep-test.eu.aws.neon.tech/homesecurity/rest/v1';
const account='15a971c7-41a4-4f4d-8a8b-2e6e9d8aa101';
const jwt='Bearer jwt.fixture.signature';
function post({origin=panel,token=jwt,path='/guest/turn',body={serial:'1',camera:'cam',role:'owner',counterparty:'guest'},method='POST',headers={}}={}){
  return new Request(service+path,{method,headers:{origin,authorization:token,'content-type':'application/json',...headers},
    ...(method==='POST'?{body:JSON.stringify(body)}:{})});
}
function fixture({isMapped=true,hasGrant=true}={}){
  const calls=[];
  const gateway=createGuestGateway({serviceOrigin:service,panelOrigins:[panel],neonDataApiUrl:dataApi,
    manualKey:Buffer.alloc(32,13),turnixApiToken:'server-only-demo-fixture',ownsCamera:async()=>false,allowAttempt:async()=>true,
    query:async(sql,params)=>{
      calls.push(['db',params]);
      return {rows:hasGrant?[{id:'1',recipient:'guest',camera:'cam',video:true,audio:false,live:true,expires:Date.now()+950000}]:[]};
    },
    fetcher:async(url,init)=>{
      calls.push([url,init.headers.authorization]);
      if(url===dataApi+'/rpc/account_id'){
        assert.equal(init.headers['content-profile'],'hs_api');
        assert.equal(init.headers.authorization,jwt);
        assert.equal(init.redirect,'error');
        return isMapped?Response.json(account):Response.json(null);
      }
      assert.equal(url,'https://turnix.io/api/v1/credentials/ice');
      assert.equal(init.headers.authorization,'Bearer server-only-demo-fixture');
      return Response.json({iceServers:[{urls:['turns:eu-central.turnix.io:443?transport=tcp'],username:'short',credential:'ephemeral'}]});
    }
  });
  return {gateway,calls};
}
test('owner identity comes from authenticated Neon mapping, not request data',async()=>{
  const {gateway,calls}=fixture();
  const response=await gateway(post({body:{serial:'1',camera:'cam',role:'owner',counterparty:'guest',owner:'spoofed'}}));
  assert.equal(response.status,200);
  assert.deepEqual(calls.map(x=>x[0]),[dataApi+'/rpc/account_id','db','https://turnix.io/api/v1/credentials/ice']);
  assert.deepEqual(calls[1][1],[account,'guest','cam','1']);
  assert.equal(response.headers.get('access-control-allow-origin'),panel);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal((await response.text()).includes('server-only-demo-fixture'),false);
});
test('foreign origin, unmapped account and no active grant cannot reach relay issuer',async()=>{
  const a=fixture();
  assert.equal((await a.gateway(post({origin:'https://other.invalid'}))).status,403);
  assert.equal((await a.gateway(post({token:''}))).status,401);
  assert.deepEqual(a.calls,[]);
  const b=fixture({isMapped:false});
  assert.equal((await b.gateway(post())).status,401);
  assert.equal(b.calls.length,1);
  const c=fixture({hasGrant:false});
  assert.equal((await c.gateway(post())).status,404);
  assert.equal(c.calls.length,2);
});
test('strict CORS and fixed upstream refuse cross-origin or token forwarding elsewhere',async()=>{
  const {gateway,calls}=fixture();
  const allowed=await gateway(post({method:'OPTIONS',headers:{
    'access-control-request-method':'POST','access-control-request-headers':'authorization,content-type'}}));
  assert.equal(allowed.status,204);
  assert.equal(allowed.headers.get('access-control-allow-origin'),panel);
  assert.equal((await gateway(post({method:'OPTIONS',headers:{'access-control-request-method':'POST',
    'access-control-request-headers':'x-user-id'}}))).status,403);
  assert.deepEqual(calls,[]);
  assert.throws(()=>neonAccountResolver({dataApiUrl:dataApi.replace('neon.tech','neon.tech.example.com')}),/fixed Neon/);
});
