import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { getMappedNeonUser, isNeonAccountRoute, withinNeonDeadline } from '../kamera/neon-web-account.mjs';
const source = await readFile(new URL('../kamera/auth.js', import.meta.url), 'utf8');
const functionSource = source.slice(source.indexOf('const accountRead ='), source.indexOf('export async function accessRoleForCurrentUser()')).replace('export ', '');
function readUser({ user = null, error = null, neon = false, profileId = null, stalled = false, registration = false, expectedEmail = '', rpcCalls = [] } = {}) {
  const context = {
    usesNeonAccounts: neon,
    getMappedNeonUser,
    requestedGoogleEmail: () => expectedEmail,
    takeGoogleRegistration: () => registration,
    googleEnrollment: undefined,
    withinNeonDeadline: read => withinNeonDeadline(read, 25),
    accountClient: {
      auth: { getUser: async () => stalled ? new Promise(()=>{}) : ({ data: { user }, error }) },
      rpc: async name => {
        rpcCalls.push(name);
        return { data: profileId };
      },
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

test('a stalled Neon session read is an explicit outage, not an anonymous or verified user',async()=>{
 await assert.rejects(readUser({neon:true,stalled:true}),error=>error.code==='HS_NEON_UNAVAILABLE');
});

test('explicit Google registration enrolls the confirmed account before opening the profile', async () => {
  const profileId = 'c0cc5916-697f-4fc6-8ca6-fbdc40ffba80';
  const user = { id: 'neon-user', email: 'viewer@example.test', email_confirmed_at: '2026-12-04', identities: [{ provider: 'google' }] };
  for (const [registration, expectedEmail, expectedRpcs] of [
    [true, user.email, ['enroll_google_account', 'account_id']],
    [false, user.email, ['account_id']],
    [true, 'other@example.test', ['account_id']],
  ]) {
    const rpcCalls = [];
    assert.equal((await readUser({ user, neon: true, profileId, registration, expectedEmail, rpcCalls })).id, profileId);
    assert.deepEqual(rpcCalls, expectedRpcs);
  }
});
