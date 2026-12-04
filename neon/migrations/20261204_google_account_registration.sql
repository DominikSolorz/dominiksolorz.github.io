-- Apply after the HOME SECURITY account API migration.
BEGIN;

CREATE SCHEMA hs_accounts;

REVOKE ALL ON SCHEMA hs_accounts FROM PUBLIC;

CREATE TABLE hs_accounts.enrolled_google (
  neon_user_id uuid PRIMARY KEY,
  enrolled_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE hs_accounts.enrolled_google ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION hs_api.account_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  WITH verified_google AS (
    SELECT a."userId" AS uid, a."accountId" AS subject
    FROM neon_auth.account a JOIN neon_auth."user" u ON u.id = a."userId"
    WHERE a."providerId" = 'google' AND a."userId"::text = auth.user_id()
      AND u."emailVerified" AND NOT coalesce(u.banned, false)
  ), candidates AS (
    SELECT g.uid, m.source_user_id
    FROM verified_google g LEFT JOIN supabase_backup_20261204.google_identity_links m
      ON m.subject_digest = encode(sha256(convert_to(g.subject, 'UTF8')), 'hex')
  )
  SELECT CASE
    WHEN count(DISTINCT source_user_id) = 1 THEN (array_agg(DISTINCT source_user_id) FILTER (WHERE source_user_id IS NOT NULL))[1]
    WHEN count(source_user_id) = 0 AND EXISTS (SELECT 1 FROM hs_accounts.enrolled_google WHERE neon_user_id = (array_agg(uid))[1])
      THEN (array_agg(uid))[1]
    ELSE NULL
  END
  FROM candidates
$fn$;

CREATE FUNCTION hs_api.account_access() RETURNS TABLE (account_id uuid)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $fn$
  SELECT matches.account_id FROM (SELECT hs_api.account_id() AS account_id) matches
  WHERE matches.account_id IS NOT NULL
$fn$;

CREATE FUNCTION hs_api.enroll_google_account() RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE neon_id uuid;
DECLARE existing uuid := hs_api.account_id();
BEGIN
  IF existing IS NOT NULL THEN RETURN existing; END IF;
  SELECT u.id INTO neon_id FROM neon_auth."user" u
  WHERE u.id::text = auth.user_id() AND u."emailVerified" AND NOT coalesce(u.banned, false)
    AND EXISTS (SELECT 1 FROM neon_auth.account a WHERE a."userId" = u.id AND a."providerId" = 'google')
    AND NOT EXISTS (
      SELECT 1 FROM neon_auth.account a JOIN supabase_backup_20261204.google_identity_links m
        ON m.subject_digest = encode(sha256(convert_to(a."accountId", 'UTF8')), 'hex')
      WHERE a."providerId" = 'google' AND a."userId" = u.id
    );
  IF neon_id IS NULL THEN RAISE EXCEPTION 'Verified Google account required' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM supabase_backup_20261204.source_account_ids WHERE id = neon_id) THEN
    RAISE EXCEPTION 'Existing profile requires manual reconciliation' USING ERRCODE = '23505';
  END IF;
  INSERT INTO hs_accounts.enrolled_google (neon_user_id) VALUES (neon_id) ON CONFLICT DO NOTHING;
  INSERT INTO hs_api.user_access_roles (user_id, role) VALUES (neon_id, 'viewer') ON CONFLICT (user_id) DO NOTHING;
  RETURN neon_id;
END
$fn$;

REVOKE ALL ON FUNCTION hs_api.account_access() FROM PUBLIC;

REVOKE ALL ON FUNCTION hs_api.enroll_google_account() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION hs_api.account_access() TO authenticated;

GRANT EXECUTE ON FUNCTION hs_api.enroll_google_account() TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
