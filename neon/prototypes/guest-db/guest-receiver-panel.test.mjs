import test from 'node:test';
import assert from 'node:assert/strict';
import {consumeInviteFragment,normalizeGuestCode} from './guest-receiver-panel.mjs';
test('invite fragment is removed before the token is returned to the signed-in guest screen',()=>{
  const qr='v1.12.'+Buffer.alloc(32,42).toString('base64url');
  const changes=[];const win={location:{href:'https://example.test/guest?view=receiver#invite='+qr},
    history:{state:null,replaceState:(...args)=>{changes.push(args);}}};
  assert.equal(consumeInviteFragment(win),qr);
  assert.deepEqual(changes,[[null,'','/guest?view=receiver']]);
  win.history.replaceState=()=>{throw new Error('test restriction');};
  assert.equal(consumeInviteFragment(win),null);
});
test('manual keyboard needs digits only, without falling back to QR for invalid input',()=>{
  assert.deepEqual(normalizeGuestCode('1200123456'),{method:'manual',code:'12 00123456'});
  assert.deepEqual(normalizeGuestCode('12 00123456'),{method:'manual',code:'12 00123456'});
  const qr='v1.12.'+Buffer.alloc(32,42).toString('base64url');
  assert.equal(normalizeGuestCode('wrong',qr),null);
  assert.deepEqual(normalizeGuestCode('',qr),{method:'qr',code:qr});
});
