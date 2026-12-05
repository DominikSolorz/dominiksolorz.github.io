import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { accountLoginUrl, recentAccounts } from '../kamera/recent-accounts.mjs';
function setup() {
  const values = new Map();
  const storage = () => ({ getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) });
  return { values, storage };
}

test('remembers only email, method and time, most recent first and without duplicates', () => {
  const { storage, values } = setup();
  const accounts = recentAccounts(storage, 'neon', () => 10);
  accounts.remember('one@example.test', 'google', { token: 'secret', pin: '1234' });
  accounts.remember('two@example.test', 'google');
  accounts.remember('ONE@example.test', 'google');
  for (const invalid of ['<tag>@example.test', ' ', 'not-an-email']) accounts.remember(invalid, 'google');
  assert.deepEqual(accounts.read().entries, [
    { email: 'ONE@example.test', method: 'google', at: 10 },
    { email: 'two@example.test', method: 'google', at: 10 },
  ]);
  assert.doesNotMatch([...values.values()][0], /secret|1234|token|password/);
  assert.deepEqual(recentAccounts(storage, 'supabase').read().entries, []);
});

test('expires entries, limits storage, and allows per-account removal or opt-out', () => {
  const { storage } = setup();
  let time = 0;
  let accounts = recentAccounts(storage, 'neon', () => time);
  for (let i = 0; i < 7; i++) accounts.remember(`a${i}@example.test`, 'google');
  assert.equal(accounts.read().entries.length, 5);
  accounts.forget('a6@EXAMPLE.test');
  assert.equal(accounts.read().entries[0].email, 'a5@example.test');
  time = 30 * 24 * 60 * 60 * 1000;
  assert.equal(accounts.read().entries.length, 0);
  accounts.enable(false);
  accounts = recentAccounts(storage, 'neon', () => time);
  accounts.remember('x@example.test', 'google');
  assert.deepEqual(accounts.read(), { disabled: true, entries: [] });
  accounts.enable(true);
  accounts.remember('x@example.test', 'google');
  assert.equal(accounts.read().entries.length, 1);
});

test('unavailable storage is harmless and does not prevent login or logout', () => {
  const accounts = recentAccounts(() => { throw new Error('storage blocked'); }, 'neon');
  accounts.remember('a@example.test', 'google');
  assert.deepEqual(accounts.read().entries, []);
});

test('logout always targets a dedicated login URL and clears old state', () => {
  for (const route of ['/kamera/', '/kamera/index.html', '/kamera/panel.html']) {
    assert.equal(accountLoginUrl('https://example.test' + route + '?panel=owner&ui=phone#old', 'neon'),
      'https://example.test/kamera/panel.html?auth=login&konto=neon');
  }
  assert.equal(accountLoginUrl('https://example.test/kamera/panel.html', 'supabase'),
    'https://example.test/kamera/panel.html?auth=login&konto=supabase');
});

test('the real logout handler remembers the hint only after sign-out succeeds', async () => {
  const app = await readFile(new URL('../kamera/app.js', import.meta.url), 'utf8');
  const body = app.slice(app.indexOf('logout: async () => {') + 'logout: '.length, app.indexOf('    onError: toastMsg,')).trim().slice(0, -1);
  const calls = [];
  let authError = new Error('outage');
  const panelAccount = { email: 'a@example.test' };
  const logout = vm.runInNewContext(`(${body})`, {
    sender: { live: false, stop: () => calls.push('sender stop') },
    viewer: { stop: () => calls.push('viewer stop') },
    lock: () => calls.push('lock'),
    ACCESS_KEY: 'test',
    sessionStorage: { removeItem: () => calls.push('remove entry') },
    panelAccount, usesNeonAccounts: true, accountLoginUrl,
    rememberSignedOutAccount: user => calls.push(user.email),
    accountClient: { auth: { signOut: async () => { calls.push('signOut'); return { error: authError }; } } },
    location: { href: 'https://example.test/kamera/?panel=owner', replace: url => calls.push(url) },
  });
  await assert.rejects(logout(), authError);
  assert.deepEqual(calls, ['signOut']);
  calls.length = 0; authError = null;
  await logout();
  assert.deepEqual(calls, ['signOut', 'sender stop', 'viewer stop', 'lock', 'remove entry', 'a@example.test',
    'https://example.test/kamera/panel.html?auth=login&konto=neon']);
});
