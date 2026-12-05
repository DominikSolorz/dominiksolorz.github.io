import test from 'node:test';
import assert from 'node:assert/strict';
import { beginAndroidNeonAuthorization, androidOAuthBridge, isAndroidNative } from '../../kamera/android-neon-oauth.mjs';
import { isNeonAccountRoute } from '../../kamera/neon-web-account.mjs';

const origin = 'https://dominiksolorz.github.io';
const panel = new URL(origin + '/kamera/panel.html?konto=neon&panel=owner');
const authorize = 'https://ep-super-water-bh3zxt4a.neonauth.c-10.eu-central-1.aws.neon.tech/homesecurity/auth/sign-in/social/init?token=sample_token';
const ua = 'Mozilla/5.0 HomeSecurityNative/0.3.7 Android';
const options = { here: panel, random: a => a.fill(9) };
const endpoint = value => async () => ({ ok: true, json: async () => ({ url: value }) });

class FakeBridge extends EventTarget {
  messages = [];
  postMessage(raw) { this.messages.push(JSON.parse(raw)); }
  result(state, verifier) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'result', state, verifier }) }));
  }
}
async function opened(bridge) {
  for (let i=0; i<10 && !bridge.messages.length; i++) await Promise.resolve();
  return bridge.messages[0];
}

test('legacy APK and invalid Android routes stay disabled', () => {
  assert.equal(isAndroidNative(ua), true);
  assert.equal(androidOAuthBridge(new FakeBridge()) instanceof FakeBridge, true);
  assert.equal(androidOAuthBridge({ postMessage(){} }), null);
  assert.equal(isNeonAccountRoute(panel.search, ua), false);
  assert.equal(isNeonAccountRoute(panel.search, ua, true), true);
  for (const search of ['?auth=login', '?konto=neon&panel=owner&odbiorca=test', '?konto=neon&konto=neon&panel=owner', '?konto=neon&panel=owner&code=a']) {
    assert.equal(isNeonAccountRoute(search, ua, true), false);
  }
  assert.equal(isNeonAccountRoute('?auth=login', 'Firefox'), true);
});

test('same WebView asks Neon first; ignores foreign nonce and accepts one verifier', async () => {
  const bridge = new FakeBridge();
  const promise = beginAndroidNeonAuthorization({ ...options, bridge, fetchRequest: async (service, init) => {
    assert.match(service, /\/auth\/sign-in\/social$/);
    assert.equal(init.credentials, 'include');
    assert.equal(init.redirect, 'error');
    const req = JSON.parse(init.body);
    assert.equal(req.provider, 'google');
    assert.equal(req.disableRedirect, true);
    assert.equal(new URL(req.callbackURL).pathname, '/kamera/android-neon-return.html');
    assert.match(new URL(req.callbackURL).searchParams.get('state'), /^[a-f0-9]{64}$/);
    return await endpoint(authorize)();
  }});
  const open = await opened(bridge);
  assert.equal(open.type, 'open');
  bridge.result('bad-nonce', 'wrong_verifier');
  bridge.result(open.state, 'correct_verifier');
  bridge.result(open.state, 'replayed_verifier');
  assert.equal(await promise, 'correct_verifier');
});

test('no browser launch on a foreign panel or untrusted auth URL', async () => {
  const bridge = new FakeBridge();
  await assert.rejects(beginAndroidNeonAuthorization({ ...options, here:new URL('https://elsewhere.invalid/kamera/panel.html'), bridge, fetchRequest: endpoint(authorize) }));
  await assert.rejects(beginAndroidNeonAuthorization({ ...options, bridge, fetchRequest: endpoint(authorize + '&redirect=https://elsewhere.invalid') }));
  assert.deepEqual(bridge.messages, []);
});

test('cancel tears down the initiating attempt', async () => {
  const bridge = new FakeBridge();
  const controller = new AbortController();
  const promise = beginAndroidNeonAuthorization({ ...options, bridge, signal:controller.signal, fetchRequest: endpoint(authorize) });
  const open = await opened(bridge);
  controller.abort();
  await assert.rejects(promise);
  assert.deepEqual(bridge.messages.at(-1), { type: 'cancel', state: open.state });
  bridge.result(open.state, 'correct_verifier');
});
