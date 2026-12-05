import test from 'node:test';
import assert from 'node:assert/strict';
import {createFreeTurnixIssuer,RelayQuotaExceeded} from './turn-turnix.mjs';
test('uses fixed Turnix endpoint with a short TTL and no person or address fields',async()=>{
  const send=createFreeTurnixIssuer({apiToken:'secret-fixture',fetcher:async(url,init)=>{
    assert.equal(url,'https://turnix.io/api/v1/credentials/ice');
    assert.equal(init.redirect,'error');
    assert.deepEqual(JSON.parse(init.body),{ttl:120});
    assert.equal(init.headers['X-TURN-CLIENT-IP'],undefined);
    return Response.json({iceServers:[{urls:['stun:stun.turnix.io:3478','turns:foreign.invalid:443?transport=tcp']},
      {urls:['turns:eu-west.turnix.io:443?transport=tcp'],username:'temporary',credential:'ephemeral'}]});
  }});
  const result=await send({seconds:120});
  assert.equal(result.length,2);
  assert.equal(JSON.stringify(result).includes('secret-fixture'),false);
  assert.equal(JSON.stringify(result).includes('foreign.invalid'),false);
  await assert.rejects(send({seconds:1000}),/TTL/);
});
test('quota stops relay issuance and cannot invoke a paid provider',async()=>{
  let called=0;
  const send=createFreeTurnixIssuer({apiToken:'secret-fixture',fetcher:async()=>{
    called++;return Response.json({error:'Usage limit exceeded'},{status:429});
  }});
  await assert.rejects(send({seconds:900}),RelayQuotaExceeded);
  assert.equal(called,1);
});
