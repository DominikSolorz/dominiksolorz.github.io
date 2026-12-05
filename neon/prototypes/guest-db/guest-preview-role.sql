-- Run only against the isolated hs_guest_preview database after guest-invites.sql.
-- Provision a password for hs_guest_runtime through Neon separately; never commit it.
begin;
do $$
begin
  if current_database() <> 'hs_guest_preview' then raise exception 'Preview database required'; end if;
end $$;
create table hs_guest_private.camera_owner (
  camera_id text primary key check(length(camera_id) between 1 and 200),
  owner_id text not null check(length(owner_id) between 1 and 200),
  enabled boolean not null default false
);
create table hs_guest_private.request_limit (
  scope text not null check(scope in ('issue','accept','turn')),
  actor_id text not null check(length(actor_id) between 1 and 200),
  bucket timestamptz not null,
  used integer not null check(used>0),
  primary key(scope,actor_id,bucket)
);
revoke all on hs_guest_private.camera_owner,hs_guest_private.request_limit from public;
grant usage on schema hs_guest_private to hs_guest_runtime;
grant select on hs_guest_private.camera_owner,hs_guest_private.document_revision to hs_guest_runtime;
grant usage on sequence hs_guest_private.invitation_serial to hs_guest_runtime;
grant select,insert,update on hs_guest_private.invitation,hs_guest_private.request_limit to hs_guest_runtime;
grant select,insert on hs_guest_private.camera_grant to hs_guest_runtime;
grant execute on function
  hs_guest_private.accept_invitation(text,text,text,text,text,text,boolean,boolean,boolean),
  hs_guest_private.camera_permissions(text,text),
  hs_guest_private.live_grant(text,text,text,bigint),
  hs_guest_private.revoke_invitation(text,bigint)
to hs_guest_runtime;
commit;
