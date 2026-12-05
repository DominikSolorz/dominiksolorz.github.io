-- Initial migration for a new, empty hs_guest_production database only.

-- The runtime role starts without login. Provision its password out of band.

-- This migration never copies production owner records, camera data or recordings.

BEGIN;

DO $$ BEGIN IF current_database() <> 'hs_guest_production' OR to_regnamespace('hs_guest_private') IS NOT NULL OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname='hs_guest_production_runtime') THEN RAISE EXCEPTION 'Isolated empty production guest database required'; END IF; END $$;

CREATE ROLE hs_guest_production_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;

create schema hs_guest_private;

revoke all on schema hs_guest_private from public;

create table hs_guest_private.document_revision (
  singleton boolean primary key default true check (singleton),
  terms text not null check (length(terms) between 1 and 80),
  privacy text not null check (length(privacy) between 1 and 80),
  notice text not null check (length(notice) between 1 and 80)
);

create sequence hs_guest_private.invitation_serial as bigint no cycle;

create table hs_guest_private.invitation (
  serial bigint primary key check (serial > 0),
  qr_digest text not null unique check (qr_digest ~ '^[0-9a-f]{64}$'),
  manual_digest text unique check (manual_digest ~ '^[0-9a-f]{64}$'),
  owner_id text not null check (length(owner_id) between 1 and 200),
  recipient_id text not null check (length(recipient_id) between 1 and 200),
  camera_id text not null check (length(camera_id) between 1 and 200),
  expires_at timestamptz not null,
  access_from timestamptz not null default statement_timestamp(),
  access_until timestamptz not null,
  capabilities text[] not null,
  used_at timestamptz,
  revoked_at timestamptz,
  check (owner_id <> recipient_id),
  check (access_until >= expires_at and access_from < access_until),
  check (cardinality(capabilities) > 0 and
    capabilities <@ array['live','audio','archive','settings.preview_zoom','settings.preview_quality']::text[] and array_position(capabilities, null) is null)
);

create table hs_guest_private.camera_grant (
  serial bigint primary key references hs_guest_private.invitation (serial),
  granted_at timestamptz not null,
  terms text not null,
  privacy text not null,
  notice text not null,
  revoked_at timestamptz
);

create function hs_guest_private.accept_invitation(
  p_recipient text, p_method text, p_digest text, p_terms text, p_privacy text, p_notice text,
  p_terms_accepted boolean, p_privacy_acknowledged boolean, p_notice_acknowledged boolean
)
returns table (camera_id text, capabilities text[], access_from timestamptz, access_until timestamptz)
language sql volatile security invoker
set search_path = pg_catalog, pg_temp
as $$
  with accepted as (
    update hs_guest_private.invitation as i
       set used_at = statement_timestamp()
      from hs_guest_private.document_revision as d
     where p_terms_accepted is true and p_privacy_acknowledged is true and p_notice_acknowledged is true
       and d.terms = p_terms and d.privacy = p_privacy and d.notice = p_notice
       and i.recipient_id = p_recipient and i.revoked_at is null and i.used_at is null
       and i.expires_at > statement_timestamp() and i.access_until > statement_timestamp()
       and p_digest ~ '^[0-9a-f]{64}$'
       and ((p_method = 'qr' and i.qr_digest = p_digest) or (p_method = 'manual' and i.manual_digest = p_digest))
    returning i.serial, i.camera_id, i.capabilities, i.access_from, i.access_until, i.used_at
  ), recorded as (
    insert into hs_guest_private.camera_grant (serial, granted_at, terms, privacy, notice)
    select serial, used_at, p_terms, p_privacy, p_notice from accepted
    returning serial
  )
  select a.camera_id, a.capabilities, a.access_from, a.access_until from accepted as a join recorded as r using (serial);
$$;

create function hs_guest_private.camera_permissions(p_recipient text, p_camera text)
returns table (capability text)
language sql stable security invoker
set search_path = pg_catalog, pg_temp
as $$
  select distinct c.capability
    from hs_guest_private.invitation as i
    join hs_guest_private.camera_grant as g using (serial)
    cross join lateral unnest(i.capabilities) as c(capability)
   where i.recipient_id = p_recipient and i.camera_id = p_camera
     and i.used_at is not null and i.revoked_at is null and g.revoked_at is null
     and i.access_from <= statement_timestamp() and i.access_until > statement_timestamp();
$$;

create function hs_guest_private.revoke_invitation(p_owner text, p_serial bigint)
returns boolean
language sql volatile security invoker
set search_path = pg_catalog, pg_temp
as $$
  with revoked as (
    update hs_guest_private.invitation as i set revoked_at = statement_timestamp()
    where i.serial = p_serial and i.owner_id = p_owner and i.revoked_at is null
    returning i.serial
  )
  select exists (select from revoked);
$$;

create function hs_guest_private.live_grant(p_owner text,p_recipient text,p_camera text,p_serial bigint)
returns table (id text,recipient text,camera text,"live" boolean,video boolean,audio boolean,expires bigint)
language sql stable security invoker
set search_path = pg_catalog, pg_temp
as $$
  select i.serial::text, i.recipient_id, i.camera_id, true, 'live'=any(i.capabilities), 'audio'=any(i.capabilities),
         floor(extract(epoch from i.access_until)*1000)::bigint
    from hs_guest_private.invitation as i
    join hs_guest_private.camera_grant as g using (serial)
   where i.owner_id=p_owner and i.recipient_id=p_recipient and i.camera_id=p_camera and i.serial=p_serial
     and i.used_at is not null and i.revoked_at is null and g.revoked_at is null
     and i.capabilities && array['live','audio']::text[]
     and i.access_from<=statement_timestamp() and i.access_until>statement_timestamp();
$$;

revoke all on all tables in schema hs_guest_private from public;

revoke all on all sequences in schema hs_guest_private from public;

revoke all on all functions in schema hs_guest_private from public;

do $$
begin
  if current_database() <> 'hs_guest_production' then raise exception 'Preview database required'; end if;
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

grant usage on schema hs_guest_private to hs_guest_production_runtime;

grant select on hs_guest_private.camera_owner,hs_guest_private.document_revision to hs_guest_production_runtime;

grant usage on sequence hs_guest_private.invitation_serial to hs_guest_production_runtime;

grant select,insert,update on hs_guest_private.invitation,hs_guest_private.request_limit to hs_guest_production_runtime;

grant select,insert on hs_guest_private.camera_grant to hs_guest_production_runtime;

grant execute on function
  hs_guest_private.accept_invitation(text,text,text,text,text,text,boolean,boolean,boolean),
  hs_guest_private.camera_permissions(text,text),
  hs_guest_private.live_grant(text,text,text,bigint),
  hs_guest_private.revoke_invitation(text,bigint)
to hs_guest_production_runtime;

COMMIT;

