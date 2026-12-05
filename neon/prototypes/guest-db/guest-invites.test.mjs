import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const sql = await readFile(new URL('./guest-invites.sql', import.meta.url), 'utf8');
test('private invitation redemption', async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(sql);
  await db.exec(`
    insert into hs_guest_private.document_revision (terms,privacy,notice) values ('terms1','privacy1','notice1');
    insert into hs_guest_private.invitation
       (serial,qr_digest,manual_digest,owner_id,recipient_id,camera_id,expires_at,access_until,capabilities,revoked_at)
    select n, repeat(n::text,64), repeat((n+4)::text,64), 'owner','guest','cam',
     now() + case when n=2 then '-1 hour'::interval else '15 min'::interval end,
     now() + interval '1 day', array['live'], case when n=3 then now() else null end
    from generate_series(1,4) as n;
    create role hs_test_unauthorized;
  `);
  const redeem = (digest, opts = {}) => db.query(
    'select * from hs_guest_private.accept_invitation($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [opts.recipient ?? 'guest', opts.method ?? 'qr', digest.repeat(64), opts.terms ?? 'terms1',
      'privacy1','notice1',true,opts.ackPrivacy ?? true,opts.ackNotice ?? true]);
  await t.test('reject wrong recipient, stale documents, missing acknowledgement, expiry and revocation',async()=>{
    for (const [digest, opts] of [['1',{recipient:'other'}],['1',{terms:'terms0'}],['1',{ackNotice:false}],['1',{ackPrivacy:false}],['2',{}],['3',{}]]) {
      assert.equal((await redeem(digest,opts)).rows.length,0);
    }
    assert.equal((await db.query('select serial from hs_guest_private.camera_grant')).rows.length,0);
  });
  await t.test('manual and QR share one redemption and preserve exact camera scope',async()=>{
    const [first, second]=await Promise.all([redeem('1'),redeem('5',{method:'manual'})]);
    const accepted=[...first.rows,...second.rows];
    assert.equal(accepted.length,1);
    assert.equal(accepted[0].camera_id,'cam');
    assert.deepEqual(accepted[0].capabilities,['live']);
    assert.equal((await redeem('1')).rows.length,0);
    assert.equal((await redeem('5',{method:'manual'})).rows.length,0);
    const audit=(await db.query('select terms,privacy,notice from hs_guest_private.camera_grant')).rows;
    assert.deepEqual(audit,[{terms:'terms1',privacy:'privacy1',notice:'notice1'}]);
    const permissions = (recipient, camera) => db.query('select capability from hs_guest_private.camera_permissions($1,$2)', [recipient,camera]);
    const revoke = (owner) => db.query('select hs_guest_private.revoke_invitation($1,1) as revoked', [owner]);
    assert.deepEqual((await permissions('guest','cam')).rows, [{capability:'live'}]);
    assert.equal((await permissions('other','cam')).rows.length,0);
    assert.equal((await permissions('guest','other-camera')).rows.length,0);
    assert.equal((await revoke('other')).rows[0].revoked,false);
    assert.equal((await revoke('owner')).rows[0].revoked,true);
    assert.equal((await permissions('guest','cam')).rows.length,0);
    assert.equal((await redeem('1')).rows.length,0);
  });
  await t.test('reject direct access from unprivileged database role',async()=>{
    await db.exec('set role hs_test_unauthorized');
    try { await assert.rejects(redeem('4'), /permission denied/); }
    finally { await db.exec('reset role'); }
  });
  await t.test('grant insertion failure rolls back invitation use',async()=>{
    await db.exec("alter table hs_guest_private.camera_grant add constraint refuse_four check (serial <> 4)");
    await assert.rejects(redeem('4'), /refuse_four/);
    const rows=(await db.query('select used_at from hs_guest_private.invitation where serial=4')).rows;
    assert.equal(rows[0].used_at,null);
  });
});
