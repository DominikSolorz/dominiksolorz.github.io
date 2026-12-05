import test from 'node:test';
import assert from 'node:assert/strict';
import {issueGuestQr, guestQrDigest, matchesGuestQr} from './guest-qr.mjs';
function fixture(options = {}) {
  let seq = 0n;
  const rows = new Map();
  const issue = () => issueGuestQr({
    nextSerial: async () => ++seq,
    reserve: async row => {
      if (rows.has(row.serial)) return false;
      rows.set(row.serial, row);
      return true;
    },
    now: () => Date.UTC(2026, 11, 5),
    ...options,
  });
  return {rows, issue};
}

test('creates a new QR payload automatically with explicit expiry and no plaintext persistence', async () => {
  const {issue, rows} = fixture();
  const {token, expiresAt} = await issue();
  assert.equal(expiresAt, '2026-12-05T00:15:00.000Z');
  const row = rows.get('1');
  assert.equal(token.includes('.1.'), true);
  assert.equal(JSON.stringify(row).includes(token), false);
  assert.equal(matchesGuestQr(token, row.tokenDigest), true);
});

test('concurrent invites are unique even when randomness deliberately repeats', async () => {
  const {issue, rows} = fixture({entropy: () => Buffer.alloc(32, 255)});
  const invitations = await Promise.all(Array.from({length: 100}, issue));
  assert.equal(new Set(invitations.map(x => x.token)).size, 100);
  assert.equal(new Set([...rows.values()].map(x => x.tokenDigest)).size, 100);
  assert.equal(matchesGuestQr(invitations[1].token, rows.get('1').tokenDigest), false);
});

test('if database reservation fails duplicate payload is not returned', async () => {
  const {issue} = fixture({reserve: async () => false});
  await assert.rejects(issue(), /not durably reserved/);
});

test('rejects invalid ID, secret and noncanonical representation', async () => {
  const {issue} = fixture({nextSerial: async () => 0n});
  await assert.rejects(issue(), /positive/);
  const x = await fixture().issue();
  for (const token of [null, x.token + '=', x.token.replace('.1.', '.01.'), x.token.replace('v1.', 'v2.'), 'https://x?' + x.token]) {
    assert.equal(guestQrDigest(token), null);
  }
  assert.equal(matchesGuestQr(x.token, 'invalid'), false);
});
