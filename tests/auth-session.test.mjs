import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { getMappedNeonUser, isNeonAccountRoute } from '../kamera/neon-web-account.mjs';
const source = await readFile(new URL('../kamera/auth.js', import.meta.url), 'utf8');
const functionSource = source.slice(source.indexOf('export async function currentAccountUser()'), source.indexOf('export async function accessRoleForCurrentUser()')).replace('export ', '');
function readUser({ user = null, error = null, neon = false, profileId = null } = {}) {
  const context = {
    usesNeonAccounts: neon,
    getMappedNeonUser,
    accountClient: {
      auth: { getUser: async () => ({ data: { user }, error }) },
      rpc: async () => ({ data: profileId }),
    },
  };
  vm.runInNewContext(functionSource, context);
  return context.currentAccountUser();
}
test('normal signed-out visitor receives an anonymous result, not a startup exception', async () => {
  assert.equal(await readUser({ error: { name: 'AuthSessionMissingError' } }), null);
});
test('network, server and token failures are not treated as valid sessions', async () => {
  for (const name of ['AuthApiError', 'AuthRetryableFetchError', 'AuthInvalidJwtError']) {
    const error = { name };
    await assert.rejects(readUser({ error }), value => value === error);
  }
});
test('a successfully server-verified user is retained', async () => {
  const user = { id: 'verified-user', identities: [] };
  assert.equal(await readUser({ user }), user);
});
test('Google email verification remains required', async () => {
  await assert.rejects(readUser({ user: { id: 'google-user', identities: [{ provider: 'google' }] } }), /nie został potwierdzony/);
});

test('Neon web login keeps the existing account ID used by the PIN', async () => {
  const profileId = 'c0cc5916-697f-4fc6-8ca6-fbdc40ffba80';
  const user = { id: 'neon-user', email_confirmed_at: '2026-12-04', identities: [{ provider: 'google' }] };
  assert.equal((await readUser({ user, neon: true, profileId })).id, profileId);
  assert.equal(user.id, 'neon-user');
  await assert.rejects(readUser({ user, neon: true }), /nie jest powiązane/);
});

test('Neon is the owner login default and never activates for camera receiver links', () => {
  assert.equal(isNeonAccountRoute('?auth=login&konto=neon'), true);
  assert.equal(isNeonAccountRoute('?auth=login'), true);
  assert.equal(isNeonAccountRoute('?auth=login&konto=supabase'), false);
  assert.equal(isNeonAccountRoute('?konto=neon&odbiorca=cam-00000000000000000000000000000000'), false);
});
