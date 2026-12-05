-- Optional onboarding metadata only. Reuses the existing verified account
-- mapping and profile deletion; no changes to sign-in, PIN, media or roles.
CREATE TABLE hs_api.panel_book_preferences (
  user_id uuid PRIMARY KEY REFERENCES hs_api.user_profiles(user_id) ON DELETE CASCADE,
  show_mode text NOT NULL DEFAULT 'once' CHECK (show_mode IN ('once', 'always', 'manual')),
  last_page smallint NOT NULL DEFAULT 0 CHECK (last_page BETWEEN 0 AND 24),
  finished boolean NOT NULL DEFAULT false
);

ALTER TABLE hs_api.panel_book_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hs_api.panel_book_preferences FROM PUBLIC, anonymous;
GRANT SELECT, INSERT, UPDATE ON hs_api.panel_book_preferences TO authenticated;

CREATE POLICY account_owns_panel_book_preferences
  ON hs_api.panel_book_preferences FOR ALL TO authenticated
  USING (user_id = (SELECT hs_api.account_id()))
  WITH CHECK (user_id = (SELECT hs_api.account_id()));
