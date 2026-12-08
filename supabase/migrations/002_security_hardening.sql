-- ============================================================
-- 002 — Security hardening (Group Application Hardening, Group 10)
--
-- Run ONCE in: Supabase Dashboard > SQL Editor, AFTER 001_schema.sql
-- and BEFORE deploying the hardened app. Safe to run again.
-- Everything runs in one transaction: it applies fully or not at all.
--
-- Fixes (IDs from Group 9's ethical hack report / our own review):
--   DB-1   no message length limit            -> CHECK constraints
--   DB-4   profiles exposes everyone's email  -> column-level grants
--   SCA-7  attachments trusted from browser   -> attachment CHECK constraints
--   SCA-12 no server-side logging             -> security_events table
--   SCA-15 anyone can listen to typing        -> Realtime authorization policies
--   OA-2   no login lockout                   -> login_attempts + functions
--   OA-3   token works after logout           -> restrictive "active session" policies
--   R-1    (own review) attachment URL could point to any website
--   R-2    (own review) anon role still had table privileges
--   R-8    (own review) a self-registered account with no role could use the API
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Session must still exist (OA-3)
--
-- Supabase access tokens are JWTs: the database only checks the signature,
-- so a token copied before logout kept working until it expired. Logout
-- deletes the session row in auth.sessions; this function makes every policy
-- also require that row to exist.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.session_is_active()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.sessions s
    WHERE s.id = NULLIF(auth.jwt() ->> 'session_id', '')::uuid
      AND s.user_id = auth.uid()
      AND (s.not_after IS NULL OR s.not_after > now())
  );
$$;

REVOKE ALL ON FUNCTION public.session_is_active() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.session_is_active() TO authenticated;

-- RESTRICTIVE policies are ANDed with the existing permissive ones, so they
-- can only take access away. "(SELECT ...)" makes Postgres run the check
-- once per query instead of once per row.
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles','conversations','messages','message_reads','user_presence']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "require active session" ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY "require active session" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated
         USING ((SELECT public.session_is_active()))
         WITH CHECK ((SELECT public.session_is_active()))', t);
  END LOOP;
END $$;

-- ------------------------------------------------------------
-- 1b. Only accounts with an assigned role (R-8)
--
-- Supabase allows sign-ups through the public API unless they are turned
-- off. Such an account has no student/professor role, so the app refuses
-- it, but the database used to treat it like any signed-in user (read the
-- directory, open conversations). Roles live in app_metadata, which only
-- the service role can write.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_app_role()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') IN ('student', 'professor');
$$;

REVOKE ALL ON FUNCTION public.has_app_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_app_role() TO authenticated;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles','conversations','messages','message_reads','user_presence']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "require assigned role" ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY "require assigned role" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated
         USING ((SELECT public.has_app_role()))
         WITH CHECK ((SELECT public.has_app_role()))', t);
  END LOOP;
END $$;

-- ------------------------------------------------------------
-- 2. Least privilege for table access (DB-4, R-2)
-- ------------------------------------------------------------
-- Visitors who are not signed in need nothing from these tables. RLS already
-- returned empty results (DB-2); removing the grants is a second layer.
REVOKE ALL ON public.profiles, public.conversations, public.messages,
              public.message_reads, public.user_presence FROM anon;

-- Signed-in users may see other users' names and roles (to start a chat) but
-- not their email addresses. The app reads emails only on the server with
-- the service role, which is unaffected.
REVOKE ALL ON public.profiles FROM authenticated;
GRANT SELECT (id, full_name, role, created_at) ON public.profiles TO authenticated;

-- Messages and receipts can only be added, never changed or deleted, by users.
REVOKE UPDATE, DELETE, TRUNCATE ON public.messages, public.message_reads,
                                   public.conversations FROM authenticated;

-- ------------------------------------------------------------
-- 3. Message content limits (DB-1, SCA-7, R-1)
-- ------------------------------------------------------------
-- Existing oversized test messages (one was ~2.8 million characters) are
-- cut down so the new constraint can be validated.
UPDATE public.messages
SET body = left(body, 4000)
WHERE char_length(body) > 4000;

-- Attachments used to store a 7-day signed URL supplied by the browser.
-- Convert those to the bare storage path; clear anything that is not one of
-- our own storage objects (e.g. a link to another site).
UPDATE public.messages
SET attachment_url = substring(attachment_url FROM '/object/sign/chat-attachments/([^?]+)')
WHERE attachment_url LIKE 'http%'
  AND attachment_url ~ '/object/sign/chat-attachments/[^?]+';

UPDATE public.messages
SET attachment_url = NULL, attachment_name = NULL, attachment_mime = NULL
WHERE attachment_url IS NOT NULL
  AND attachment_url !~ ('^' || conversation_id::text || '/[0-9a-f-]{36}-[A-Za-z0-9._-]{1,100}$');

UPDATE public.messages
SET attachment_name = left(attachment_name, 255)
WHERE char_length(attachment_name) > 255;

ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_body_length;
ALTER TABLE public.messages ADD CONSTRAINT messages_body_length
  CHECK (char_length(body) <= 4000);

ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_attachment_path;
ALTER TABLE public.messages ADD CONSTRAINT messages_attachment_path
  CHECK (
    attachment_url IS NULL
    OR attachment_url ~ ('^' || conversation_id::text || '/[0-9a-f-]{36}-[A-Za-z0-9._-]{1,100}$')
  );

ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_attachment_fields;
ALTER TABLE public.messages ADD CONSTRAINT messages_attachment_fields
  CHECK (
    (attachment_url IS NULL AND attachment_mime IS NULL)
    OR (
      attachment_url IS NOT NULL
      AND char_length(coalesce(attachment_name, '')) BETWEEN 1 AND 255
      AND attachment_mime IN (
        'image/jpeg','image/png','image/gif','image/webp','application/pdf','text/plain',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      )
    )
  );

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_full_name_length;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_full_name_length
  CHECK (char_length(full_name) <= 80) NOT VALID;

-- ------------------------------------------------------------
-- 4. Realtime authorization (SCA-15)
--
-- The app now joins only PRIVATE channels. Supabase checks these policies
-- on realtime.messages before letting a client join or send on a channel.
-- Topics used by the app:
--   conversation:<conversation id>   messages, read receipts, typing
--   watch:<conversation id>          unread counters
--   unread-badge-messages-<user id>  navbar badge / toasts (that user only)
--   unread-badge-reads-<user id>     navbar badge (that user only)
--   online-users                     who is online (signed-in users only)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_access_realtime_topic(topic TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  conv UUID;
BEGIN
  IF auth.uid() IS NULL OR NOT public.session_is_active() OR NOT public.has_app_role() THEN
    RETURN FALSE;
  END IF;
  IF topic = 'online-users' THEN
    RETURN TRUE;
  ELSIF topic IN ('unread-badge-messages-' || auth.uid()::text,
                  'unread-badge-reads-'    || auth.uid()::text) THEN
    RETURN TRUE;
  ELSIF topic LIKE 'conversation:%' THEN
    conv := substr(topic, length('conversation:') + 1)::uuid;
  ELSIF topic LIKE 'watch:%' THEN
    conv := substr(topic, length('watch:') + 1)::uuid;
  ELSE
    RETURN FALSE;
  END IF;
  RETURN public.is_conversation_participant(conv);
EXCEPTION
  WHEN invalid_text_representation THEN
    RETURN FALSE;  -- topic suffix was not a UUID
END;
$$;

REVOKE ALL ON FUNCTION public.can_access_realtime_topic(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_realtime_topic(TEXT) TO authenticated;

DROP POLICY IF EXISTS "participants receive on their topics" ON realtime.messages;
CREATE POLICY "participants receive on their topics"
  ON realtime.messages FOR SELECT TO authenticated
  USING ((SELECT public.can_access_realtime_topic(realtime.topic())));

DROP POLICY IF EXISTS "participants send on their topics" ON realtime.messages;
CREATE POLICY "participants send on their topics"
  ON realtime.messages FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.can_access_realtime_topic(realtime.topic())));

-- ------------------------------------------------------------
-- 5. Login lockout (OA-2)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.login_attempts (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email        TEXT NOT NULL,
  ip           TEXT,
  succeeded    BOOLEAN NOT NULL,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_email ON public.login_attempts (email, attempted_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip    ON public.login_attempts (ip, attempted_at DESC);

-- RLS on with no policies: only the service role (the app's server) can use it.
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.login_attempts FROM PUBLIC, anon, authenticated;

-- Seconds until this email / IP may try again (0 = allowed).
--   5 failures for an email within 15 minutes (since its last success) -> 15 min lock
--  20 failures from an IP within 15 minutes                            -> 15 min lock
CREATE OR REPLACE FUNCTION public.login_lockout_seconds(p_email TEXT, p_ip TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  window_start TIMESTAMPTZ := now() - interval '15 minutes';
  last_success TIMESTAMPTZ;
  nth_failure  TIMESTAMPTZ;
  wait_email   INTEGER := 0;
  wait_ip      INTEGER := 0;
BEGIN
  SELECT max(attempted_at) INTO last_success
  FROM public.login_attempts
  WHERE email = lower(p_email) AND succeeded;

  SELECT attempted_at INTO nth_failure
  FROM public.login_attempts
  WHERE email = lower(p_email)
    AND NOT succeeded
    AND attempted_at > greatest(window_start, coalesce(last_success, window_start))
  ORDER BY attempted_at DESC
  OFFSET 4 LIMIT 1;                       -- the 5th most recent failure
  IF nth_failure IS NOT NULL THEN
    wait_email := ceil(extract(epoch FROM (nth_failure + interval '15 minutes' - now())));
  END IF;

  IF p_ip IS NOT NULL THEN
    SELECT attempted_at INTO nth_failure
    FROM public.login_attempts
    WHERE ip = p_ip AND NOT succeeded AND attempted_at > window_start
    ORDER BY attempted_at DESC
    OFFSET 19 LIMIT 1;                    -- the 20th most recent failure
    IF nth_failure IS NOT NULL THEN
      wait_ip := ceil(extract(epoch FROM (nth_failure + interval '15 minutes' - now())));
    END IF;
  END IF;

  RETURN greatest(wait_email, wait_ip, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_login_attempt(p_email TEXT, p_ip TEXT, p_succeeded BOOLEAN)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  INSERT INTO public.login_attempts (email, ip, succeeded)
  VALUES (lower(left(p_email, 254)), left(p_ip, 64), p_succeeded);
  -- Keep the table small: attempts older than a day are no longer needed.
  DELETE FROM public.login_attempts WHERE attempted_at < now() - interval '1 day';
$$;

REVOKE ALL ON FUNCTION public.login_lockout_seconds(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_login_attempt(TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.login_lockout_seconds(TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_login_attempt(TEXT, TEXT, BOOLEAN) TO service_role;

-- ------------------------------------------------------------
-- 6. Security event log (SCA-12)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.security_events (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  event       TEXT NOT NULL,
  severity    TEXT NOT NULL CHECK (severity IN ('info', 'warn', 'alert')),
  user_id     UUID,
  ip          TEXT,
  details     JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_security_events_time  ON public.security_events (occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_event ON public.security_events (event, occurred_at DESC);

ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.security_events FROM PUBLIC, anon, authenticated;

COMMIT;

-- ============================================================
-- Quick checks after running (each should return the value shown)
-- ============================================================
-- SELECT count(*) FROM pg_policies WHERE policyname = 'require active session';      -- 5
-- SELECT count(*) FROM pg_policies WHERE policyname = 'require assigned role';       -- 5
-- SELECT count(*) FROM pg_policies WHERE schemaname = 'realtime'
--   AND policyname LIKE 'participants % on their topics';                             -- 2
-- SELECT has_column_privilege('authenticated', 'public.profiles', 'email', 'SELECT'); -- false
-- SELECT max(char_length(body)) FROM public.messages;                                 -- <= 4000
-- SELECT public.login_lockout_seconds('nobody@example.com', NULL);                    -- 0
