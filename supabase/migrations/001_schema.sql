-- ============================================================
-- Tutoring Dashboard schema: profiles + messaging
-- Run this once in: Supabase Dashboard > SQL Editor
-- Every user is a Supabase Auth user; all IDs are auth.users UUIDs.
-- ============================================================

-- ------------------------------------------------------------
-- Profiles: one row per auth user, kept in sync by a trigger.
-- role comes from app_metadata (admin-controlled), full_name
-- from user_metadata.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id         UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email      TEXT NOT NULL,
  full_name  TEXT NOT NULL DEFAULT '',
  role       TEXT CHECK (role IN ('student', 'professor')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.sync_profile_from_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    NULLIF(NEW.raw_app_meta_data ->> 'role', '')
  )
  ON CONFLICT (id) DO UPDATE
    SET email     = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        role      = EXCLUDED.role;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_changed ON auth.users;
CREATE TRIGGER on_auth_user_changed
  AFTER INSERT OR UPDATE OF email, raw_user_meta_data, raw_app_meta_data ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_from_auth_user();

-- Backfill profiles for users created before this script ran.
INSERT INTO public.profiles (id, email, full_name, role)
SELECT id,
       COALESCE(email, ''),
       COALESCE(raw_user_meta_data ->> 'full_name', ''),
       NULLIF(raw_app_meta_data ->> 'role', '')
FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------
-- Conversations: one row per pair of users. user_a < user_b so
-- each pair has exactly one conversation.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.conversations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a     UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  user_b     UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT conversation_pair_ordered CHECK (user_a < user_b),
  CONSTRAINT conversation_pair_unique UNIQUE (user_a, user_b)
);

CREATE INDEX IF NOT EXISTS idx_conv_user_a ON public.conversations (user_a);
CREATE INDEX IF NOT EXISTS idx_conv_user_b ON public.conversations (user_b);

CREATE TABLE IF NOT EXISTS public.messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations (id) ON DELETE CASCADE,
  sender_id       UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  body            TEXT NOT NULL DEFAULT '',
  attachment_url  TEXT,
  attachment_name TEXT,
  attachment_mime TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_msg_conv ON public.messages (conversation_id, created_at);

CREATE TABLE IF NOT EXISTS public.message_reads (
  message_id UUID NOT NULL REFERENCES public.messages (id) ON DELETE CASCADE,
  reader_id  UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  read_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (message_id, reader_id)
);

CREATE INDEX IF NOT EXISTS idx_reads_reader ON public.message_reads (reader_id);

CREATE TABLE IF NOT EXISTS public.user_presence (
  user_id      UUID PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- Row Level Security
-- ------------------------------------------------------------
ALTER TABLE public.profiles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reads  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_presence  ENABLE ROW LEVEL SECURITY;

-- SECURITY DEFINER avoids RLS recursion when policies on messages /
-- message_reads need to look at conversations.
CREATE OR REPLACE FUNCTION public.is_conversation_participant(conv_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = conv_id
      AND auth.uid() IN (c.user_a, c.user_b)
  );
$$;

-- profiles: any signed-in user can see the directory. There is no update
-- policy: names change through Auth user_metadata and the trigger above,
-- so users can never edit their own role.
DROP POLICY IF EXISTS "signed-in users read profiles" ON public.profiles;
CREATE POLICY "signed-in users read profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING (true);

-- conversations
DROP POLICY IF EXISTS "participants read conversations" ON public.conversations;
CREATE POLICY "participants read conversations"
  ON public.conversations FOR SELECT TO authenticated
  USING (auth.uid() IN (user_a, user_b));

DROP POLICY IF EXISTS "participants create conversations" ON public.conversations;
CREATE POLICY "participants create conversations"
  ON public.conversations FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IN (user_a, user_b));

-- messages
DROP POLICY IF EXISTS "participants read messages" ON public.messages;
CREATE POLICY "participants read messages"
  ON public.messages FOR SELECT TO authenticated
  USING (public.is_conversation_participant(conversation_id));

DROP POLICY IF EXISTS "participants send own messages" ON public.messages;
CREATE POLICY "participants send own messages"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.is_conversation_participant(conversation_id)
  );

-- message_reads: both participants can see receipts (needed for "seen").
DROP POLICY IF EXISTS "participants read receipts" ON public.message_reads;
CREATE POLICY "participants read receipts"
  ON public.message_reads FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_reads.message_id
        AND public.is_conversation_participant(m.conversation_id)
    )
  );

DROP POLICY IF EXISTS "users mark own reads" ON public.message_reads;
CREATE POLICY "users mark own reads"
  ON public.message_reads FOR INSERT TO authenticated
  WITH CHECK (
    reader_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_reads.message_id
        AND public.is_conversation_participant(m.conversation_id)
    )
  );

-- user_presence
DROP POLICY IF EXISTS "signed-in users read presence" ON public.user_presence;
CREATE POLICY "signed-in users read presence"
  ON public.user_presence FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "users insert own presence" ON public.user_presence;
CREATE POLICY "users insert own presence"
  ON public.user_presence FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "users update own presence" ON public.user_presence;
CREATE POLICY "users update own presence"
  ON public.user_presence FOR UPDATE TO authenticated
  USING (user_id = auth.uid());

-- ------------------------------------------------------------
-- Realtime: live messages and read receipts
-- ------------------------------------------------------------
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reads;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ------------------------------------------------------------
-- Storage: private bucket for chat attachments. Uploads and
-- signed URLs go through the server (service role), so no
-- storage policies are needed for regular users.
-- ------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chat-attachments',
  'chat-attachments',
  false,
  26214400, -- 25 MB
  ARRAY['image/jpeg','image/png','image/gif','image/webp','application/pdf',
        'text/plain','application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
)
ON CONFLICT (id) DO NOTHING;
