/**
 * Persistence functions for the messaging system.
 * All functions use the Supabase service-role client (server-only).
 * Returns safe empty values when Supabase is not configured.
 */
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import type { MessageRow, ConversationRow } from '@/lib/supabase/types';

export type { MessageRow, ConversationRow };

function isConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY
  );
}

export async function getConversation(
  studentWpId: number,
  tutorWpId: number
): Promise<ConversationRow | null> {
  if (!isConfigured()) return null;
  const sb = getSupabaseServiceClient();
  if (!sb) return null;
  const { data, error } = await sb
    .from('conversations')
    .select('*')
    .eq('student_wp_id', studentWpId)
    .eq('tutor_wp_id', tutorWpId)
    .maybeSingle();
  if (error) throw new Error(`getConversation: ${error.message}`);
  return data;
}

export async function upsertConversation(
  studentWpId: number,
  tutorWpId: number
): Promise<ConversationRow> {
  if (!isConfigured()) {
    // Return a deterministic fake UUID so the UI doesn't crash
    return {
      id: `mock-${studentWpId}-${tutorWpId}`,
      student_wp_id: studentWpId,
      tutor_wp_id: tutorWpId,
      created_at: new Date().toISOString(),
    };
  }
  const sb = getSupabaseServiceClient();
  if (!sb) {
    return {
      id: `mock-${studentWpId}-${tutorWpId}`,
      student_wp_id: studentWpId,
      tutor_wp_id: tutorWpId,
      created_at: new Date().toISOString(),
    };
  }

  const { data, error } = await sb
    .from('conversations')
    .upsert(
      { student_wp_id: studentWpId, tutor_wp_id: tutorWpId },
      { onConflict: 'student_wp_id,tutor_wp_id', ignoreDuplicates: false }
    )
    .select('*')
    .single();

  if (error) throw new Error(`upsertConversation: ${error.message}`);
  if (!data) throw new Error(`upsertConversation: row not found after upsert`);
  return data;
}

export async function getMessages(
  conversationId: string,
  limit = 50,
  beforeTimestamp?: string
): Promise<MessageRow[]> {
  if (!isConfigured() || conversationId.startsWith('mock-')) return [];
  const sb = getSupabaseServiceClient();
  if (!sb) return [];
  let query = sb
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (beforeTimestamp) query = query.lt('created_at', beforeTimestamp);
  const { data, error } = await query;
  if (error) throw new Error(`getMessages: ${error.message}`);
  return (data ?? []).reverse();
}

export async function getUnreadCount(
  conversationId: string,
  readerWpId: number
): Promise<number> {
  if (!isConfigured() || conversationId.startsWith('mock-')) return 0;
  const sb = getSupabaseServiceClient();
  if (!sb) return 0;
  const { data: messages, error: msgErr } = await sb
    .from('messages')
    .select('id')
    .eq('conversation_id', conversationId)
    .neq('sender_wp_id', readerWpId);
  if (msgErr || !messages || messages.length === 0) return 0;
  const messageIds = messages.map((m) => m.id);
  const { data: reads, error: readErr } = await sb
    .from('message_reads')
    .select('message_id')
    .eq('reader_wp_id', readerWpId)
    .in('message_id', messageIds);
  if (readErr) return 0;
  const readIds = new Set((reads ?? []).map((r) => r.message_id));
  return messageIds.filter((id) => !readIds.has(id)).length;
}

export async function getLatestMessage(
  conversationId: string
): Promise<Pick<MessageRow, 'body' | 'attachment_name' | 'created_at' | 'sender_wp_id'> | null> {
  if (!isConfigured() || conversationId.startsWith('mock-')) return null;
  const sb = getSupabaseServiceClient();
  if (!sb) return null;
  const { data, error } = await sb
    .from('messages')
    .select('body, attachment_name, created_at, sender_wp_id')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return null;
  return data;
}

/**
 * Returns the set of message IDs (from the given list) that have been read
 * by at least one other participant (i.e. not the sender themselves).
 * Used to hydrate the `status: 'seen'` flag when loading history.
 */
export async function getReadMessageIds(
  messageIds: string[],
  senderWpId: number
): Promise<Set<string>> {
  if (!isConfigured() || messageIds.length === 0) return new Set();
  const sb = getSupabaseServiceClient();
  if (!sb) return new Set();
  const { data, error } = await sb
    .from('message_reads')
    .select('message_id')
    .in('message_id', messageIds)
    .neq('reader_wp_id', senderWpId);
  if (error || !data) return new Set();
  return new Set(data.map((r) => r.message_id));
}

export async function markMessagesRead(
  conversationId: string,
  readerWpId: number
): Promise<void> {
  if (!isConfigured() || conversationId.startsWith('mock-')) return;
  const sb = getSupabaseServiceClient();
  if (!sb) return;
  const { data: messages, error: msgErr } = await sb
    .from('messages')
    .select('id')
    .eq('conversation_id', conversationId)
    .neq('sender_wp_id', readerWpId);
  if (msgErr || !messages || messages.length === 0) return;
  const messageIds = messages.map((m) => m.id);
  const { data: alreadyRead } = await sb
    .from('message_reads')
    .select('message_id')
    .eq('reader_wp_id', readerWpId)
    .in('message_id', messageIds);
  const readSet = new Set((alreadyRead ?? []).map((r) => r.message_id));
  const toInsert = messageIds
    .filter((id) => !readSet.has(id))
    .map((id) => ({ message_id: id, reader_wp_id: readerWpId }));
  if (toInsert.length === 0) return;
  await sb.from('message_reads').insert(toInsert).throwOnError();
}
