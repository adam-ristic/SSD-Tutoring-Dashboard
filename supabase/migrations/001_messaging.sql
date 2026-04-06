-- ============================================================
-- Messaging tables for Student-Learner Dashboard
-- Run this in: Supabase Dashboard > SQL Editor
-- ============================================================

-- Conversations: one row per unique student ↔ tutor pair
CREATE TABLE IF NOT EXISTS conversations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_wp_id INTEGER NOT NULL,
  tutor_wp_id   INTEGER NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_conversation UNIQUE (student_wp_id, tutor_wp_id)
);

CREATE INDEX IF NOT EXISTS idx_conv_student ON conversations (student_wp_id);
CREATE INDEX IF NOT EXISTS idx_conv_tutor   ON conversations (tutor_wp_id);

-- Messages
CREATE TABLE IF NOT EXISTS messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_wp_id    INTEGER NOT NULL,
  sender_role     TEXT NOT NULL CHECK (sender_role IN ('student', 'tutor')),
  body            TEXT NOT NULL DEFAULT '',
  attachment_url  TEXT,
  attachment_name TEXT,
  attachment_mime TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages (conversation_id, created_at);

-- Read receipts (per-user, per-message)
CREATE TABLE IF NOT EXISTS message_reads (
  message_id   UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  reader_wp_id INTEGER NOT NULL,
  read_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (message_id, reader_wp_id)
);

CREATE INDEX IF NOT EXISTS idx_reads_reader ON message_reads (reader_wp_id);

-- User presence: tracks the last time each user was active
CREATE TABLE IF NOT EXISTS user_presence (
  wp_id        INTEGER PRIMARY KEY,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Enable Realtime on messages and message_reads tables
-- ============================================================
ALTER PUBLICATION supabase_realtime ADD TABLE messages;
ALTER PUBLICATION supabase_realtime ADD TABLE message_reads;

-- ============================================================
-- Row Level Security
-- ============================================================
ALTER TABLE conversations  ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages       ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_reads  ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_presence  ENABLE ROW LEVEL SECURITY;

-- Helper: extract wp_id from the JWT claims
-- JWT shape: { "wp_id": 123, "role": "authenticated", ... }
CREATE OR REPLACE FUNCTION current_wp_id() RETURNS INTEGER AS $$
  SELECT (current_setting('request.jwt.claims', true)::json->>'wp_id')::integer;
$$ LANGUAGE SQL STABLE;

-- conversations: participants can read their own conversations
CREATE POLICY "participants can read conversations"
  ON conversations FOR SELECT
  USING (
    student_wp_id = current_wp_id()
    OR tutor_wp_id = current_wp_id()
  );

-- conversations: only service role can insert (via Server Actions)
CREATE POLICY "service role inserts conversations"
  ON conversations FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

-- messages: participants can read messages in their conversations
CREATE POLICY "participants can read messages"
  ON messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = messages.conversation_id
        AND (c.student_wp_id = current_wp_id() OR c.tutor_wp_id = current_wp_id())
    )
  );

-- messages: participants can insert their own messages
CREATE POLICY "participants can insert messages"
  ON messages FOR INSERT
  WITH CHECK (
    sender_wp_id = current_wp_id()
    AND EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = messages.conversation_id
        AND (c.student_wp_id = current_wp_id() OR c.tutor_wp_id = current_wp_id())
    )
  );

-- message_reads: users can insert and read their own read receipts
CREATE POLICY "users can insert own reads"
  ON message_reads FOR INSERT
  WITH CHECK (reader_wp_id = current_wp_id());

CREATE POLICY "users can read own reads"
  ON message_reads FOR SELECT
  USING (reader_wp_id = current_wp_id());

-- user_presence: anyone can read presence; users can only upsert their own row
CREATE POLICY "anyone can read presence"
  ON user_presence FOR SELECT
  USING (true);

CREATE POLICY "users can upsert own presence"
  ON user_presence FOR INSERT
  WITH CHECK (wp_id = current_wp_id());

CREATE POLICY "users can update own presence"
  ON user_presence FOR UPDATE
  USING (wp_id = current_wp_id());

-- ============================================================
-- Storage bucket (run separately in Supabase dashboard or CLI)
-- ============================================================
-- INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
-- VALUES (
--   'chat-attachments',
--   'chat-attachments',
--   false,
--   26214400,  -- 25 MB
--   ARRAY['image/jpeg','image/png','image/gif','image/webp','application/pdf',
--         'text/plain','application/msword',
--         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
--         'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
-- );
