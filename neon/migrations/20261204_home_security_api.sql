-- Apply once to a new Neon database after restoring the private archive and
-- importing Google subject digests into its google_identity_links table.
-- Expose hs_api in Neon Data API only after this transaction commits.
BEGIN;

CREATE SCHEMA hs_api;

REVOKE ALL ON SCHEMA hs_api FROM PUBLIC;

GRANT USAGE ON SCHEMA hs_api TO authenticated;

CREATE FUNCTION hs_api.account_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT (array_agg(i.source_user_id))[1]
  FROM neon_auth.account a
  JOIN supabase_backup_20261204.google_identity_links i
    ON i.subject_digest = encode(sha256(convert_to(a."accountId", 'UTF8')), 'hex')
  WHERE a."providerId" = 'google' AND a."userId"::text = auth.user_id()
  HAVING count(*) = 1
$fn$;

REVOKE ALL ON FUNCTION hs_api.account_id() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION hs_api.account_id() TO authenticated;

CREATE TABLE hs_api.user_profiles (LIKE supabase_backup_20261204.user_profiles INCLUDING ALL);

INSERT INTO hs_api.user_profiles SELECT * FROM supabase_backup_20261204.user_profiles;

ALTER TABLE hs_api.user_profiles ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON hs_api.user_profiles FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON hs_api.user_profiles TO authenticated;

CREATE POLICY account_owns_row ON hs_api.user_profiles FOR ALL TO authenticated USING (user_id = (select hs_api.account_id())) WITH CHECK (user_id = (select hs_api.account_id()));

CREATE TABLE hs_api.user_security (LIKE supabase_backup_20261204.user_security INCLUDING ALL);

INSERT INTO hs_api.user_security SELECT * FROM supabase_backup_20261204.user_security;

ALTER TABLE hs_api.user_security ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON hs_api.user_security FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON hs_api.user_security TO authenticated;

CREATE POLICY account_owns_row ON hs_api.user_security FOR ALL TO authenticated USING (user_id = (select hs_api.account_id())) WITH CHECK (user_id = (select hs_api.account_id()));

CREATE TABLE hs_api.user_recording_preferences (LIKE supabase_backup_20261204.user_recording_preferences INCLUDING ALL);

INSERT INTO hs_api.user_recording_preferences SELECT * FROM supabase_backup_20261204.user_recording_preferences;

ALTER TABLE hs_api.user_recording_preferences ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON hs_api.user_recording_preferences FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON hs_api.user_recording_preferences TO authenticated;

CREATE POLICY account_owns_row ON hs_api.user_recording_preferences FOR ALL TO authenticated USING (user_id = (select hs_api.account_id())) WITH CHECK (user_id = (select hs_api.account_id()));

CREATE TABLE hs_api.user_access_roles (LIKE supabase_backup_20261204.user_access_roles INCLUDING ALL);

INSERT INTO hs_api.user_access_roles SELECT * FROM supabase_backup_20261204.user_access_roles;

ALTER TABLE hs_api.user_access_roles ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON hs_api.user_access_roles FROM PUBLIC;

GRANT SELECT ON hs_api.user_access_roles TO authenticated;

CREATE POLICY account_owns_row ON hs_api.user_access_roles FOR SELECT TO authenticated USING (user_id = (select hs_api.account_id()));

CREATE FUNCTION hs_api.google_access() RETURNS TABLE (access_role text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $fn$
  SELECT role FROM hs_api.user_access_roles WHERE user_id = hs_api.account_id()
$fn$;

REVOKE ALL ON FUNCTION hs_api.google_access() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION hs_api.google_access() TO authenticated;

CREATE TABLE hs_api.user_cameras (LIKE supabase_backup_20261204.user_cameras INCLUDING ALL);

INSERT INTO hs_api.user_cameras SELECT * FROM supabase_backup_20261204.user_cameras;

ALTER TABLE hs_api.user_cameras ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON hs_api.user_cameras FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON hs_api.user_cameras TO authenticated;

CREATE POLICY camera_owner ON hs_api.user_cameras FOR ALL TO authenticated USING (owner_id = (select hs_api.account_id())) WITH CHECK (owner_id = (select hs_api.account_id()));

CREATE TABLE hs_api.camera_status (LIKE supabase_backup_20261204.camera_status INCLUDING ALL);

INSERT INTO hs_api.camera_status SELECT * FROM supabase_backup_20261204.camera_status;

ALTER TABLE hs_api.camera_status ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON hs_api.camera_status FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE ON hs_api.camera_status TO authenticated;

CREATE POLICY camera_owner ON hs_api.camera_status FOR ALL TO authenticated USING (owner_id = (select hs_api.account_id())) WITH CHECK (owner_id = (select hs_api.account_id()));

CREATE TABLE hs_api.hs_remote_hosts (LIKE supabase_backup_20261204.hs_remote_hosts INCLUDING ALL);

INSERT INTO hs_api.hs_remote_hosts SELECT * FROM supabase_backup_20261204.hs_remote_hosts;

ALTER TABLE hs_api.hs_remote_hosts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON hs_api.hs_remote_hosts FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON hs_api.hs_remote_hosts TO authenticated;

CREATE POLICY camera_owner ON hs_api.hs_remote_hosts FOR ALL TO authenticated USING (owner_id = (select hs_api.account_id())) WITH CHECK (owner_id = (select hs_api.account_id()));

CREATE TABLE hs_api.hs_remote_requests (LIKE supabase_backup_20261204.hs_remote_requests INCLUDING ALL);

INSERT INTO hs_api.hs_remote_requests SELECT * FROM supabase_backup_20261204.hs_remote_requests;

ALTER TABLE hs_api.hs_remote_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON hs_api.hs_remote_requests FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON hs_api.hs_remote_requests TO authenticated;

CREATE POLICY camera_owner ON hs_api.hs_remote_requests FOR ALL TO authenticated USING (owner_id = (select hs_api.account_id())) WITH CHECK (owner_id = (select hs_api.account_id()) AND EXISTS (SELECT 1 FROM hs_api.hs_remote_hosts h WHERE h.id = hs_remote_requests.host_id AND h.owner_id = hs_remote_requests.owner_id));

ALTER TABLE hs_api.hs_remote_requests ADD CONSTRAINT hs_remote_requests_host_fkey FOREIGN KEY (host_id) REFERENCES hs_api.hs_remote_hosts(id) ON DELETE CASCADE;

NOTIFY pgrst, 'reload schema';

COMMIT;
