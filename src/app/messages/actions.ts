'use server';

import {
  getLatestMessage,
  getMessages,
  getPresence,
  getProfile,
  getReadMessageIds,
  getTotalUnreadCount,
  getUnreadCounts,
  isParticipant,
  listConversationsForUser,
  listOtherProfiles,
  markMessagesRead,
  upsertConversation,
  upsertPresence,
  type MessageRow,
} from '@/lib/supabase/messages';
import { getCurrentIdentity } from '@/lib/supabase/auth-server';
import type { MessageContact } from './types';

// Every action identifies the caller from their Supabase session; none of them
// accept a user ID from the browser.
async function currentUserId(): Promise<string> {
  const identity = await getCurrentIdentity();
  if (!identity) throw new Error('Please sign in again.');
  return identity.userId;
}

const AVATAR_COLORS = [
  'bg-secondary', 'bg-primary', 'bg-tertiary', 'bg-orange-400',
  'bg-teal-500', 'bg-purple-500', 'bg-pink-500', 'bg-amber-700',
];

function avatarColor(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function initials(name: string): string {
  const parts = name.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
}

// ─────────────────────────────────────────────
// Contacts: every other user, with conversation state
// ─────────────────────────────────────────────

export type GetMessageContactsResult =
  | { success: true; contacts: MessageContact[] }
  | { success: false; error: string };

export async function getMessageContactsAction(): Promise<GetMessageContactsResult> {
  try {
    const userId = await currentUserId();
    const [profiles, conversations] = await Promise.all([
      listOtherProfiles(userId),
      listConversationsForUser(userId),
    ]);

    const conversationByOther = new Map(
      conversations.map((c) => [c.user_a === userId ? c.user_b : c.user_a, c.id])
    );
    const unread = await getUnreadCounts(conversations.map((c) => c.id), userId);

    const contacts = await Promise.all(
      profiles.map(async (p): Promise<MessageContact> => {
        const name = p.full_name.trim() || p.email;
        const conversationId = conversationByOther.get(p.id);
        const latest = conversationId ? await getLatestMessage(conversationId) : null;
        return {
          id: p.id,
          conversation_id: conversationId,
          name,
          role: p.role ?? 'student',
          avatarColor: avatarColor(p.id),
          avatarInitials: initials(name),
          lastMessage: latest
            ? (latest.attachment_name ? `[File] ${latest.attachment_name}` : latest.body)
            : '',
          lastMessageTime: latest ? formatTime(latest.created_at) : '',
          lastMessageAt: latest?.created_at,
          unreadCount: conversationId ? unread[conversationId] ?? 0 : 0,
        };
      })
    );

    // Most recent conversations first, then everyone else alphabetically.
    contacts.sort((a, b) =>
      (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? '') || a.name.localeCompare(b.name)
    );
    return { success: true, contacts };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to load contacts' };
  }
}

// ─────────────────────────────────────────────
// Sender name (for toast notifications)
// ─────────────────────────────────────────────

export async function getSenderNameAction(senderId: string): Promise<string> {
  try {
    await currentUserId();
    const profile = await getProfile(senderId);
    return profile?.full_name.trim() || profile?.email || 'Someone';
  } catch {
    return 'Someone';
  }
}

// ─────────────────────────────────────────────
// Conversation
// ─────────────────────────────────────────────

export type GetOrCreateConversationResult =
  | { success: true; conversationId: string }
  | { success: false; error: string };

export async function getOrCreateConversationAction(
  otherUserId: string
): Promise<GetOrCreateConversationResult> {
  try {
    const userId = await currentUserId();
    if (!otherUserId || otherUserId === userId) {
      return { success: false, error: 'Invalid contact' };
    }
    if (!(await getProfile(otherUserId))) {
      return { success: false, error: 'That user no longer exists' };
    }
    const convo = await upsertConversation(userId, otherUserId);
    return { success: true, conversationId: convo.id };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to open conversation' };
  }
}

// ─────────────────────────────────────────────
// Initial messages load
// ─────────────────────────────────────────────

export type GetInitialMessagesResult =
  | { success: true; messages: MessageRow[]; readMessageIds: string[] }
  | { success: false; error: string };

export async function getInitialMessagesAction(
  conversationId: string,
  limit = 50
): Promise<GetInitialMessagesResult> {
  try {
    const userId = await currentUserId();
    if (!(await isParticipant(conversationId, userId))) {
      return { success: false, error: 'Conversation not found' };
    }
    const messages = await getMessages(conversationId, limit);
    // Which of the current user's outgoing messages have been read by the other party
    const outgoingIds = messages.filter((m) => m.sender_id === userId).map((m) => m.id);
    const readSet = await getReadMessageIds(outgoingIds, userId);
    return { success: true, messages, readMessageIds: Array.from(readSet) };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to load messages' };
  }
}

// ─────────────────────────────────────────────
// Unread counts and read receipts
// ─────────────────────────────────────────────

export async function getTotalUnreadCountAction(): Promise<number> {
  try {
    return await getTotalUnreadCount(await currentUserId());
  } catch {
    return 0;
  }
}

export async function markMessagesReadAction(conversationId: string): Promise<void> {
  try {
    const userId = await currentUserId();
    if (!(await isParticipant(conversationId, userId))) return;
    await markMessagesRead(conversationId, userId);
  } catch {
    // Non-fatal — silently ignore read receipt failures
  }
}

// ─────────────────────────────────────────────
// User presence — persisted last-seen timestamp
// ─────────────────────────────────────────────

/** Upserts the current user's last_seen_at to now. Call on page load and periodically. */
export async function upsertUserPresenceAction(): Promise<void> {
  try {
    await upsertPresence(await currentUserId());
  } catch {
    // Non-fatal
  }
}

/** Returns the ISO last_seen_at timestamps for a list of user IDs. */
export async function getUserPresenceAction(userIds: string[]): Promise<Record<string, string>> {
  try {
    await currentUserId();
    return await getPresence(userIds);
  } catch {
    return {};
  }
}
