import test from 'node:test';
import assert from 'node:assert/strict';
import {guardGuestPeer} from './guest-live.mjs';
function fixture(readAccess, options={}){
  const grant={id:'123',recipient:'guest',camera:'cam'};
  const valid={...grant,live:true,expiresAtMs:Date.now()+10000};
  let closes=0;
  let closed;
  const done=new Promise(resolve=>{closed=resolve;});
  const handle=guardGuestPeer({grant,peer:{close(){closes++;}},readAccess:(g,s)=>readAccess(valid,g,s),
    pollMs:15,timeoutMs:40,onClosed:closed,...options});
  return {handle,done,closes:()=>closes};
}
test('checks exactly one invitation and closes only its peer when revoked',async()=>{
  let reads=0;
  const a=fixture((valid,g)=>{
    assert.deepEqual(g,{id:'123',recipient:'guest',camera:'cam'});
    return ++reads===1?valid:null;
  });
  assert.equal(await a.handle.ready,true);
  assert.equal(await a.done,'access_lost');
  a.handle.close();
  assert.equal(a.closes(),1);
});
test('does not open before initial authorization and cannot switch to another invite',async()=>{
  const a=fixture(valid=>({...valid,id:'other'}));
  assert.equal(await a.handle.ready,false);
  assert.equal(a.closes(),1);
});
test('a stuck check closes the peer instead of allowing continued access',async()=>{
  let reads=0;
  const a=fixture((valid,g,signal)=>{
    if(++reads===1)return valid;
    assert.equal(signal.aborted,false);
    return new Promise(()=>{});
  });
  assert.equal(await a.handle.ready,true);
  await a.done;
  assert.equal(a.closes(),1);
});
test('an authorization error closes the peer',async()=>{
  let reads=0;
  const a=fixture(valid=>{
    if(++reads===1)return valid;
    throw new Error('test outage');
  });
  assert.equal(await a.handle.ready,true);
  assert.equal(await a.done,'access_check_failed');
});
test('a later response cannot extend the original session expiry',async()=>{
  let reads=0;
  const a=fixture(valid=> ++reads===1 ? {...valid,expiresAtMs:Date.now()+65}:valid);
  assert.equal(await a.handle.ready,true);
  assert.equal(await a.done,'expired');
  assert.equal(a.closes(),1);
});
