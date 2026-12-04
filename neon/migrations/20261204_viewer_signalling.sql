-- Compatibility for existing camera links. Apply after camera_signalling.sql.
-- Guest execution is deliberately not granted here; activate only with the
-- recipient scope and an end-to-end camera test confirmed.
BEGIN;

CREATE TABLE hs_signal.viewer_topics (
  topic text PRIMARY KEY CHECK (topic ~ '^cam-[0-9a-f]{32}$'),
  account_id uuid NOT NULL,
  refreshed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE hs_signal.viewer_topics ENABLE ROW LEVEL SECURITY;

ALTER TABLE hs_signal.events ADD COLUMN guest boolean NOT NULL DEFAULT false;

CREATE FUNCTION hs_api.register_viewer_topic(channel_topic text)
RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE account uuid := hs_api.account_id();
BEGIN
  IF account IS NULL OR channel_topic IS NULL OR channel_topic !~ '^cam-[0-9a-f]{32}$'
    OR NOT EXISTS (SELECT 1 FROM hs_api.user_access_roles r
      WHERE r.user_id = account AND r.role IN ('owner', 'administrator')) THEN
    RAISE EXCEPTION 'Invalid camera channel' USING ERRCODE = '42501';
  END IF;
  INSERT INTO hs_signal.viewer_topics (topic, account_id) VALUES (channel_topic, account)
  ON CONFLICT (topic) DO UPDATE SET refreshed_at = clock_timestamp()
  WHERE viewer_topics.account_id = EXCLUDED.account_id;
  RETURN FOUND;
END
$fn$;

CREATE FUNCTION hs_signal.active_topic_account(channel_topic text)
RETURNS uuid
LANGUAGE sql STABLE SET search_path = pg_catalog AS $fn$
  SELECT t.account_id FROM hs_signal.viewer_topics t
  WHERE t.topic = channel_topic AND t.refreshed_at >= statement_timestamp() - interval '90 seconds'
$fn$;

CREATE FUNCTION hs_api.viewer_signal_cursor(channel_topic text)
RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT COALESCE(max(e.id), 0)
  FROM hs_signal.events e
  WHERE e.account_id = hs_signal.active_topic_account(channel_topic) AND e.topic = channel_topic
$fn$;

CREATE FUNCTION hs_api.viewer_signal_send(channel_topic text, sender_id uuid, event_payload jsonb)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE account uuid := hs_signal.active_topic_account(channel_topic);
DECLARE kind text := event_payload->>'type';
BEGIN
  -- Guest capabilities cover connection setup and teardown only. In particular,
  -- a link cannot publish offers, heartbeats, signed owner commands, or replies.
  IF account IS NULL THEN RETURN; END IF;
  IF sender_id IS NULL OR kind IS NULL OR kind NOT IN ('viewer-join', 'viewer-leave', 'answer', 'ice')
    OR (event_payload->>'viewerId') IS DISTINCT FROM sender_id::text
    OR (kind = 'ice' AND event_payload->>'from' IS DISTINCT FROM 'viewer') THEN
    RAISE EXCEPTION 'Invalid viewer signal' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(account::text || ':' || channel_topic, 0));
  IF (SELECT count(*) FROM hs_signal.events e
      WHERE e.account_id = account AND e.topic = channel_topic AND e.guest
        AND e.created_at >= clock_timestamp() - interval '1 minute') >= 600 THEN
    RAISE EXCEPTION 'Viewer signal limit exceeded' USING ERRCODE = '54000';
  END IF;
  INSERT INTO hs_signal.events (account_id, topic, sender, payload, guest)
  VALUES (account, channel_topic, sender_id, event_payload, true);
END
$fn$;

CREATE FUNCTION hs_api.viewer_signal_receive(channel_topic text, sender_id uuid, after_id bigint)
RETURNS TABLE (id bigint, payload jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
  SELECT e.id, e.payload
  FROM hs_signal.events e
  WHERE e.account_id = hs_signal.active_topic_account(channel_topic)
    AND e.topic = channel_topic AND e.id > after_id AND NOT e.guest
    AND e.created_at > statement_timestamp() - interval '2 minutes'
    AND ((e.payload->>'type') IN ('broadcaster-ready', 'broadcaster-stop')
      OR ((e.payload->>'type') IN ('offer', 'ice', 'busy')
        AND (e.payload->>'viewerId') = sender_id::text))
  ORDER BY e.id LIMIT 100
$fn$;

REVOKE ALL ON FUNCTION hs_api.register_viewer_topic(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION hs_signal.active_topic_account(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION hs_api.viewer_signal_cursor(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION hs_api.viewer_signal_send(text,uuid,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION hs_api.viewer_signal_receive(text,uuid,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hs_api.register_viewer_topic(text) TO authenticated;

COMMIT;
