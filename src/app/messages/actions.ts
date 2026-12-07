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
import { createSupabaseAuthClient, getCurrentIdentity } from '@/lib/supabase/auth-server';
import { ALLOWED_TYPES, extensionOf } from '@/lib/security/file-signature';
import { securityLog } from '@/lib/security/log';
import {
  MAX_MESSAGE_LENGTH,
  MAX_MESSAGE_PAGE,
  isAttachmentPathFor,
  isUuid,
} from '@/lib/security/validate';
import type { MessageContact } from './types';

// Every action identifies the caller from their Supabase session; none of them
// accept a user ID from the browser.
async function currentUserId(): Promise<string> {
  const identity = await getCurrentIdentity();
  if (!identity) throw new UserFacingError('Please sign in again.');
  return identity.userId;
}

/** An error whose message is safe to show; anything else is logged and replaced. */
class UserFacingError extends Error {}

/**
 * Turns any caught error into a message for the browser. Internal details
 * (database errors, table names) are logged on the server only (UIA-4, SCA-12).
 */
async function publicError(err: unknown, action: string, fallback: string): Promise<string> {
  if (err instanceof UserFacingError) return err.message;
  await securityLog({
    event: 'server.error',
    severity: 'warn',
    details: { action, error: err instanceof Error ? err.message : String(err) },
  });
  return fallback;
}

/** Logs a request for a conversation the caller is not part of. */
async function denied(userId: string, action: string, conversationId: unknown): Promise<void> {
  await securityLog({
    event: 'access.denied',
    severity: 'warn',
    userId,
    details: { action, conversationId: String(conversationId).slice(0, 64) },
  });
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
        const name = p.full_name.trim() || 'Unnamed user';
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
    return { success: false, error: await publicError(err, 'getMessageContacts', 'Failed to load contacts') };
  }
}

// ─────────────────────────────────────────────
// Sender name (for toast notifications)
// ─────────────────────────────────────────────

export async function getSenderNameAction(senderId: string): Promise<string> {
  try {
    await currentUserId();
    const profile = await getProfile(senderId);
    return profile?.full_name.trim() || 'Someone';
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
    if (!isUuid(otherUserId) || otherUserId === userId) {
      return { success: false, error: 'Invalid contact' };
    }
    if (!(await getProfile(otherUserId))) {
      return { success: false, error: 'That user no longer exists' };
    }
    const convo = await upsertConversation(userId, otherUserId);
    return { success: true, conversationId: convo.id };
  } catch (err) {
    return { success: false, error: await publicError(err, 'getOrCreateConversation', 'Failed to open conversation') };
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
      await denied(userId, 'getInitialMessages', conversationId);
      return { success: false, error: 'Conversation not found' };
    }
    // The browser chooses the page size, so clamp it (it could ask for millions).
    const pageSize = Math.min(Math.max(Math.trunc(Number(limit)) || 50, 1), MAX_MESSAGE_PAGE);
    const messages = await getMessages(conversationId, pageSize);
    // Which of the current user's outgoing messages have been read by the other party
    const outgoingIds = messages.filter((m) => m.sender_id === userId).map((m) => m.id);
    const readSet = await getReadMessageIds(outgoingIds, userId);
    return { success: true, messages, readMessageIds: Array.from(readSet) };
  } catch (err) {
    return { success: false, error: await publicError(err, 'getInitialMessages', 'Failed to load messages') };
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
    if (!(await isParticipant(conversationId, userId))) {
      await denied(userId, 'markMessagesRead', conversationId);
      return;
    }
    await markMessagesRead(conversationId, userId);
  } catch (err) {
    // Non-fatal for the user, but no longer silent (SCA-12).
    await publicError(err, 'markMessagesRead', '');
  }
}

// ─────────────────────────────────────────────
// User presence — persisted last-seen timestamp
// ─────────────────────────────────────────────

/** Upserts the current user's last_seen_at to now. Call on page load and periodically. */
export async function upsertUserPresenceAction(): Promise<void> {
  try {
    await upsertPresence(await currentUserId());
  } catch (err) {
    await publicError(err, 'upsertUserPresence', '');
  }
}

/** Returns the ISO last_seen_at timestamps for a list of user IDs. */
export async function getUserPresenceAction(userIds: string[]): Promise<Record<string, string>> {
  try {
    await currentUserId();
    if (!Array.isArray(userIds)) return {};
    return await getPresence(userIds);
  } catch (err) {
    await publicError(err, 'getUserPresence', '');
    return {};
  }
}

// ─────────────────────────────────────────────
// Send message
// ─────────────────────────────────────────────

export interface SendMessageInput {
  conversationId: string;
  body: string;
  attachment?: { path: string; name: string; mime: string } | null;
}

export type SendMessageResult = { success: true } | { success: false; error: string };

/**
 * Sends a message. Moved here from a direct browser insert so every message is
 * validated on the server first (DB-1, SCA-7): length limit, membership,
 * and an attachment that really was uploaded to this conversation. The
 * database repeats the same checks as CHECK constraints in case anyone calls
 * the API directly.
 */
export async function sendMessageAction(input: SendMessageInput): Promise<SendMessageResult> {
  try {
    const userId = await currentUserId();
    const conversationId = input?.conversationId;
    const body = typeof input?.body === 'string' ? input.body.trim() : '';
    const attachment = input?.attachment ?? null;

    const reject = async (reason: string, message: string): Promise<SendMessageResult> => {
      await securityLog({
        event: 'message.rejected',
        severity: 'warn',
        userId,
        details: { reason, conversationId: String(conversationId).slice(0, 64), length: body.length },
      });
      return { success: false, error: message };
    };

    if (!isUuid(conversationId)) return reject('bad_conversation_id', 'Conversation not found');
    if (!(await isParticipant(conversationId, userId))) {
      await denied(userId, 'sendMessage', conversationId);
      return { success: false, error: 'Conversation not found' };
    }
    if (!body && !attachment) return reject('empty', 'Message is empty');
    if (body.length > MAX_MESSAGE_LENGTH) {
      return reject('too_long', `Messages can be at most ${MAX_MESSAGE_LENGTH} characters.`);
    }

    if (attachment) {
      const allowedExtensions = ALLOWED_TYPES[attachment.mime];
      if (
        !isAttachmentPathFor(conversationId, attachment.path) ||
        !allowedExtensions ||
        !allowedExtensions.includes(extensionOf(attachment.path)) ||
        typeof attachment.name !== 'string' ||
        attachment.name.length === 0 ||
        attachment.name.length > 255
      ) {
        return reject('bad_attachment', 'That attachment is not valid. Please upload it again.');
      }
    }

    // The user's own session, so the row-level security policies apply too.
    const supabase = await createSupabaseAuthClient();
    const { error } = await supabase.from('messages').insert({
      conversation_id: conversationId,
      sender_id: userId,
      body,
      attachment_url: attachment?.path ?? null,
      attachment_name: attachment?.name ?? null,
      attachment_mime: attachment?.mime ?? null,
    });
    if (error) throw new Error(`insert message: ${error.code} ${error.message}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: await publicError(err, 'sendMessage', 'Message could not be sent') };
  }
}
