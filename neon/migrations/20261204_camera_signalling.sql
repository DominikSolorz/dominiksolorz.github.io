-- Apply after 20261204_home_security_api.sql.
BEGIN;

CREATE SCHEMA hs_signal;

REVOKE ALL ON SCHEMA hs_signal FROM PUBLIC;

CREATE TABLE hs_signal.events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id uuid NOT NULL,
  topic text NOT NULL CHECK (topic ~ '^cam-[0-9a-f]{32}$'),
  sender uuid NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 65536),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX events_account_topic_id ON hs_signal.events(account_id, topic, id);

CREATE INDEX events_created_at ON hs_signal.events(created_at);

ALTER TABLE hs_signal.events ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION hs_api.signal_cursor(channel_topic text) RETURNS bigint
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE account uuid := hs_api.account_id();
BEGIN
  IF account IS NULL OR channel_topic IS NULL OR channel_topic !~ '^cam-[0-9a-f]{32}$' THEN
    RAISE EXCEPTION 'Invalid camera channel' USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE((SELECT max(e.id) FROM hs_signal.events e WHERE e.account_id = account AND e.topic = channel_topic), 0);
END
$fn$;

CREATE FUNCTION hs_api.signal_send(channel_topic text, sender_id uuid, event_payload jsonb) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE account uuid := hs_api.account_id();
BEGIN
  IF account IS NULL OR channel_topic IS NULL OR channel_topic !~ '^cam-[0-9a-f]{32}$' THEN
    RAISE EXCEPTION 'Invalid camera channel' USING ERRCODE = '42501';
  END IF;
  -- Serialize inserts per account and topic so an acknowledged cursor cannot skip a concurrent insert.
  PERFORM pg_advisory_xact_lock(hashtextextended(account::text || ':' || channel_topic, 0));
  DELETE FROM hs_signal.events WHERE account_id = account AND created_at < clock_timestamp() - interval '2 minutes';
  IF (SELECT count(*) FROM hs_signal.events WHERE account_id = account) >= 3000 THEN
    RAISE EXCEPTION 'Camera signal limit exceeded' USING ERRCODE = '54000';
  END IF;
  INSERT INTO hs_signal.events (account_id, topic, sender, payload)
  VALUES (account, channel_topic, sender_id, event_payload);
END
$fn$;

CREATE FUNCTION hs_api.signal_receive(channel_topic text, sender_id uuid, after_id bigint)
RETURNS TABLE (id bigint, payload jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE account uuid := hs_api.account_id();
BEGIN
  IF account IS NULL OR channel_topic IS NULL OR channel_topic !~ '^cam-[0-9a-f]{32}$' THEN
    RAISE EXCEPTION 'Invalid camera channel' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT e.id, e.payload
  FROM hs_signal.events e
  WHERE e.account_id = account AND e.topic = channel_topic AND e.id > after_id
    AND e.sender <> sender_id AND e.created_at > statement_timestamp() - interval '2 minutes'
  ORDER BY e.id LIMIT 100;
END
$fn$;

REVOKE ALL ON FUNCTION hs_api.signal_cursor(text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION hs_api.signal_cursor(text) TO authenticated;

REVOKE ALL ON FUNCTION hs_api.signal_send(text,uuid,jsonb) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION hs_api.signal_send(text,uuid,jsonb) TO authenticated;

REVOKE ALL ON FUNCTION hs_api.signal_receive(text,uuid,bigint) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION hs_api.signal_receive(text,uuid,bigint) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
