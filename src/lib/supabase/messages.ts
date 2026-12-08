/**
 * Persistence functions for the messaging system.
 * All functions use the Supabase service-role client (server-only); callers
 * are responsible for passing the signed-in user's ID from the session.
 */
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import type { MessageRow, ConversationRow, ProfileRow } from '@/lib/supabase/types';
import { isUuid } from '@/lib/security/validate';

export type { MessageRow, ConversationRow, ProfileRow };

function db() {
  const sb = getSupabaseServiceClient();
  if (!sb) throw new Error('Supabase is not configured');
  return sb;
}

/**
 * Guards the few queries that build a PostgREST filter string (`.or(...)`).
 * Values there are not parameterised, so only a strict UUID may be inserted
 * (SCA-11). Every other query uses .eq()/.in(), which escape their values.
 */
function assertUuid(value: string, name: string): string {
  if (!isUuid(value)) throw new Error(`Invalid ${name}`);
  return value;
}

/** Conversations store each pair once, with the smaller UUID in user_a. */
function orderPair(userId: string, otherId: string): [string, string] {
  return userId < otherId ? [userId, otherId] : [otherId, userId];
}

export async function listOtherProfiles(userId: string): Promise<ProfileRow[]> {
  const { data, error } = await db()
    .from('profiles')
    .select('*')
    .neq('id', userId)
    .not('role', 'is', null)
    .order('full_name');
  if (error) throw new Error(`listOtherProfiles: ${error.message}`);
  return data ?? [];
}

export async function getProfile(userId: string): Promise<ProfileRow | null> {
  if (!isUuid(userId)) return null;
  const { data, error } = await db().from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw new Error(`getProfile: ${error.message}`);
  return data;
}

export async function listConversationsForUser(userId: string): Promise<ConversationRow[]> {
  assertUuid(userId, 'user id');
  const { data, error } = await db()
    .from('conversations')
    .select('*')
    .or(`user_a.eq.${userId},user_b.eq.${userId}`);
  if (error) throw new Error(`listConversationsForUser: ${error.message}`);
  return data ?? [];
}

export async function isParticipant(conversationId: string, userId: string): Promise<boolean> {
  if (!isUuid(conversationId) || !isUuid(userId)) return false;
  const { data, error } = await db()
    .from('conversations')
    .select('id')
    .eq('id', conversationId)
    .or(`user_a.eq.${userId},user_b.eq.${userId}`)
    .maybeSingle();
  if (error) return false;
  return Boolean(data);
}

export async function upsertConversation(
  userId: string,
  otherId: string
): Promise<ConversationRow> {
  const [user_a, user_b] = orderPair(userId, otherId);
  const { data, error } = await db()
    .from('conversations')
    .upsert({ user_a, user_b }, { onConflict: 'user_a,user_b', ignoreDuplicates: false })
    .select('*')
    .single();
  if (error) throw new Error(`upsertConversation: ${error.message}`);
  return data;
}

export async function getMessages(
  conversationId: string,
  limit = 50,
  beforeTimestamp?: string
): Promise<MessageRow[]> {
  let query = db()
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

/** Messages in the given conversations that were sent by someone else and not yet read by readerId. */
async function unreadMessageIds(conversationIds: string[], readerId: string): Promise<{ id: string; conversation_id: string }[]> {
  if (conversationIds.length === 0) return [];
  const sb = db();
  const { data: messages, error } = await sb
    .from('messages')
    .select('id, conversation_id')
    .in('conversation_id', conversationIds)
    .neq('sender_id', readerId);
  if (error || !messages || messages.length === 0) return [];
  const { data: reads } = await sb
    .from('message_reads')
    .select('message_id')
    .eq('reader_id', readerId)
    .in('message_id', messages.map((m) => m.id));
  const readIds = new Set((reads ?? []).map((r) => r.message_id));
  return messages.filter((m) => !readIds.has(m.id));
}

export async function getUnreadCounts(
  conversationIds: string[],
  readerId: string
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const m of await unreadMessageIds(conversationIds, readerId)) {
    counts[m.conversation_id] = (counts[m.conversation_id] ?? 0) + 1;
  }
  return counts;
}

export async function getTotalUnreadCount(readerId: string): Promise<number> {
  const convos = await listConversationsForUser(readerId);
  return (await unreadMessageIds(convos.map((c) => c.id), readerId)).length;
}

export async function getLatestMessage(
  conversationId: string
): Promise<Pick<MessageRow, 'body' | 'attachment_name' | 'created_at' | 'sender_id'> | null> {
  const { data, error } = await db()
    .from('messages')
    .select('body, attachment_name, created_at, sender_id')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return null;
  return data;
}

/**
 * Returns the set of message IDs (from the given list) that have been read
 * by someone other than the sender. Used to hydrate the `status: 'seen'` flag.
 */
export async function getReadMessageIds(
  messageIds: string[],
  senderId: string
): Promise<Set<string>> {
  if (messageIds.length === 0) return new Set();
  const { data, error } = await db()
    .from('message_reads')
    .select('message_id')
    .in('message_id', messageIds)
    .neq('reader_id', senderId);
  if (error || !data) return new Set();
  return new Set(data.map((r) => r.message_id));
}

export async function markMessagesRead(conversationId: string, readerId: string): Promise<void> {
  const unread = await unreadMessageIds([conversationId], readerId);
  if (unread.length === 0) return;
  await db()
    .from('message_reads')
    .insert(unread.map((m) => ({ message_id: m.id, reader_id: readerId })))
    .throwOnError();
}

export async function upsertPresence(userId: string): Promise<void> {
  await db()
    .from('user_presence')
    .upsert({ user_id: userId, last_seen_at: new Date().toISOString() }, { onConflict: 'user_id' });
}

export async function getPresence(userIds: string[]): Promise<Record<string, string>> {
  userIds = userIds.filter(isUuid).slice(0, 500);
  if (userIds.length === 0) return {};
  const { data } = await db()
    .from('user_presence')
    .select('user_id, last_seen_at')
    .in('user_id', userIds);
  return Object.fromEntries((data ?? []).map((r) => [r.user_id, r.last_seen_at]));
}
