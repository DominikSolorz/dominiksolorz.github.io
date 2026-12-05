import test from 'node:test';
import assert from 'node:assert/strict';
import {createTurnIssuer} from './turn-cloudflare.mjs';
const a='server-only-fixture-token';
const localTurn='turns:turn.cloudflare.com:443?transport=tcp';
const response=value=>new Response(JSON.stringify(value),{status:201});
test('requests short-lived credentials and returns only approved relay URLs',async()=>{
  const send=createTurnIssuer({keyId:'sample_test',apiToken:a,fetcher:async(url,init)=>{
    assert.match(url,/^https:\/\/rtc\.live\.cloudflare\.com\/v1\/turn\/keys\/sample_test\/credentials\/generate-ice-servers$/);
    assert.equal(init.redirect,'error');
    assert.equal(init.headers.authorization,'Bearer '+a);
    assert.deepEqual(JSON.parse(init.body),{ttl:180});
    return response({debug:a,iceServers:[
      {urls:['stun:stun.cloudflare.com:3478','turns:example.invalid:443?transport=tcp']},
      {urls:[localTurn],username:'shortuser',credential:'shortpassword',extra:a},
    ]});
  }});
  const servers=await send({seconds:180});
  assert.deepEqual(servers,[{urls:['stun:stun.cloudflare.com:3478']},
    {urls:[localTurn],username:'shortuser',credential:'shortpassword'}]);
  assert.equal(JSON.stringify(servers).includes(a),false);
  await assert.rejects(send({seconds:901}),/TTL/);
});
test('rejects malformed, unauthorized, or secret-echoing provider output',async()=>{
  for(const payload of [new Response('provider error',{status:401}),response({iceServers:[{urls:[localTurn],username:'shortuser',credential:a}]}),response({iceServers:[{urls:['stun:stun.cloudflare.com:3478']}]})]){
    const send=createTurnIssuer({keyId:'test',apiToken:a,fetcher:async()=>payload});
    await assert.rejects(send({seconds:100}),/issuance failed|No permitted/);
  }
  assert.throws(()=>createTurnIssuer({keyId:'../wrong',apiToken:a}),/configuration/);
});
