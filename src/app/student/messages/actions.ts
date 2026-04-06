'use server';

import {
  upsertConversation,
  getConversation,
  getMessages,
  getUnreadCount,
  getLatestMessage,
  markMessagesRead,
  getReadMessageIds,
  type MessageRow,
  type ConversationRow,
} from '@/lib/persistence/supabase-messages';
import {
  fetchCotStudentByWpId,
  fetchCotProfessorByAmeliaProviderId,
} from '@/lib/persistence';
import { fetchAppointmentsByDateRange } from '@/lib/persistence/amelia';
import type { MessageContact } from './types';
import { getMockContactsForStudent, getMockContactsForTutor, getMockStudent, getMockTutor } from './mockProfiles';

/** Returns true when the WP backend credentials are not configured. */
function isBackendUnconfigured(): boolean {
  const user = (process.env.WP_API_USER ?? '').trim();
  const pass = (process.env.WP_API_PASSWORD ?? '').trim();
  return !user || !pass;
}

// ─────────────────────────────────────────────
// Resolve a sender's display name by wp_id
// ─────────────────────────────────────────────

export async function getSenderNameAction(senderWpId: number): Promise<string> {
  if (!Number.isFinite(senderWpId) || senderWpId <= 0) return 'Someone';

  // Mock mode: check both student and tutor tables
  if (isBackendUnconfigured()) {
    const mockStudent = getMockStudent(senderWpId);
    if (mockStudent) return mockStudent.name;
    const mockTutor = getMockTutor(senderWpId);
    if (mockTutor) return mockTutor.name;
    return 'Someone';
  }

  // Production: try to resolve from WP backend
  try {
    const tutor = await fetchCotProfessorByAmeliaProviderId(senderWpId);
    if (tutor?.first_name) {
      return `${tutor.first_name} ${tutor.last_name ?? ''}`.trim();
    }
    const student = await fetchCotStudentByWpId(senderWpId);
    if (student?.first_name) {
      return `${student.first_name} ${student.last_name ?? ''}`.trim();
    }
  } catch {
    // fall through
  }
  return 'Someone';
}

// ─────────────────────────────────────────────
// Conversation
// ─────────────────────────────────────────────

export type GetOrCreateConversationResult =
  | { success: true; conversationId: string }
  | { success: false; error: string };

export async function getOrCreateConversationAction(
  studentWpId: number,
  tutorWpId: number
): Promise<GetOrCreateConversationResult> {
  if (!Number.isFinite(studentWpId) || studentWpId <= 0 ||
      !Number.isFinite(tutorWpId) || tutorWpId <= 0) {
    return { success: false, error: 'Invalid user IDs' };
  }
  try {
    const convo = await upsertConversation(studentWpId, tutorWpId);
    return { success: true, conversationId: convo.id };
  } catch (err) {
    // If Supabase is unreachable or tables not yet created, fall back to a
    // local mock conversation ID so the UI can still send/display messages.
    console.warn('getOrCreateConversationAction: Supabase unavailable, using mock ID.', err instanceof Error ? err.message : err);
    return { success: true, conversationId: `mock-${studentWpId}-${tutorWpId}` };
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
  senderWpId: number,
  limit = 50
): Promise<GetInitialMessagesResult> {
  if (!conversationId) return { success: true, messages: [], readMessageIds: [] };
  try {
    const messages = await getMessages(conversationId, limit);
    // Fetch which of the current user's outgoing messages have been read by the other party
    const outgoingIds = messages
      .filter((m) => m.sender_wp_id === senderWpId)
      .map((m) => m.id);
    const readSet = await getReadMessageIds(outgoingIds, senderWpId);
    return { success: true, messages, readMessageIds: Array.from(readSet) };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to load messages',
    };
  }
}

// ─────────────────────────────────────────────
// Total unread count across all conversations
// ─────────────────────────────────────────────

export async function getTotalUnreadCountAction(readerWpId: number): Promise<number> {
  if (!Number.isFinite(readerWpId) || readerWpId <= 0) return 0;
  try {
    const { getSupabaseServiceClient } = await import('@/lib/supabase/server');
    const sb = getSupabaseServiceClient();
    if (!sb) return 0;

    // Find only conversations this user is a participant in
    const { data: convos, error: convoErr } = await sb
      .from('conversations')
      .select('id')
      .or(`student_wp_id.eq.${readerWpId},tutor_wp_id.eq.${readerWpId}`);
    if (convoErr || !convos || convos.length === 0) return 0;

    const convoIds = convos.map((c) => c.id);

    // Get messages in those conversations not sent by this user
    const { data: messages, error: msgErr } = await sb
      .from('messages')
      .select('id')
      .in('conversation_id', convoIds)
      .neq('sender_wp_id', readerWpId);
    if (msgErr || !messages || messages.length === 0) return 0;

    const messageIds = messages.map((m) => m.id);

    // Subtract messages already marked read by this user
    const { data: reads, error: readErr } = await sb
      .from('message_reads')
      .select('message_id')
      .eq('reader_wp_id', readerWpId)
      .in('message_id', messageIds);
    if (readErr) return 0;

    const readIds = new Set((reads ?? []).map((r) => r.message_id));
    return messageIds.filter((id) => !readIds.has(id)).length;
  } catch {
    return 0;
  }
}

// ─────────────────────────────────────────────
// Unread counts for a list of conversation IDs
// ─────────────────────────────────────────────

export async function getUnreadCountsAction(
  conversationIds: string[],
  readerWpId: number
): Promise<Record<string, number>> {
  if (!conversationIds.length || !Number.isFinite(readerWpId) || readerWpId <= 0) return {};
  try {
    const entries = await Promise.all(
      conversationIds.map(async (id) => [id, await getUnreadCount(id, readerWpId)] as const)
    );
    return Object.fromEntries(entries);
  } catch {
    return {};
  }
}

// ─────────────────────────────────────────────
// Mark messages as read
// ─────────────────────────────────────────────

export async function markMessagesReadAction(
  conversationId: string,
  readerWpId: number
): Promise<void> {
  if (!conversationId || !Number.isFinite(readerWpId) || readerWpId <= 0) return;
  try {
    await markMessagesRead(conversationId, readerWpId);
  } catch {
    // Non-fatal — silently ignore read receipt failures
  }
}

// ─────────────────────────────────────────────
// Hydrate a contact list with latest message + unread count from Supabase.
// Used by both the mock and real backend paths.
// ─────────────────────────────────────────────

async function hydrateContactsFromSupabase(
  contacts: MessageContact[],
  readerWpId: number,
  getStudentWpId: (c: MessageContact) => number,
  getTutorWpId: (c: MessageContact) => number,
): Promise<MessageContact[]> {
  return Promise.all(
    contacts.map(async (contact) => {
      try {
        const convo = await getConversation(getStudentWpId(contact), getTutorWpId(contact));
        if (!convo) return contact;
        const [unreadCount, latest] = await Promise.all([
          getUnreadCount(convo.id, readerWpId),
          getLatestMessage(convo.id),
        ]);
        return {
          ...contact,
          conversation_id: convo.id,
          unreadCount,
          lastMessage: latest
            ? (latest.attachment_name ? `[File] ${latest.attachment_name}` : latest.body)
            : '',
          lastMessageTime: latest
            ? new Date(latest.created_at).toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              })
            : '',
        };
      } catch {
        return contact;
      }
    })
  );
}

// ─────────────────────────────────────────────
// Contact list: tutors the student has sessions with
// ─────────────────────────────────────────────

export type GetMessageContactsResult =
  | { success: true; contacts: MessageContact[] }
  | { success: false; error: string };

export async function getMessageContactsAction(
  studentWpId: number
): Promise<GetMessageContactsResult> {
  if (!Number.isFinite(studentWpId) || studentWpId <= 0) {
    return { success: false, error: 'Invalid student wp_id' };
  }

  // Fall back to mock contacts when the WP backend isn't configured yet.
  // This mirrors the existing mock fallback pattern used by getProfessors().
  if (isBackendUnconfigured()) {
    const mockContacts = getMockContactsForStudent(studentWpId);
    const hydrated = await hydrateContactsFromSupabase(
      mockContacts,
      studentWpId,
      () => studentWpId,
      (c) => c.wp_id,
    );
    return { success: true, contacts: hydrated };
  }

  try {
    // 1. Resolve student's Amelia customer ID
    const student = await fetchCotStudentByWpId(studentWpId);
    if (!student?.amelia_id) {
      return { success: true, contacts: [] };
    }
    const ameliaId = student.amelia_id;

    // 2. Fetch all historical appointments (broad date range)
    const today = new Date().toISOString().slice(0, 10);
    const appointments = await fetchAppointmentsByDateRange({
      startDate: '2020-01-01',
      endDate: today,
      asArray: true,
      skipProviders: false,
      skipServices: false,
      page: 1,
    });

    // 3. Collect unique Amelia provider IDs from this student's bookings
    const seenProviderIds = new Set<number>();
    for (const appt of appointments) {
      const bookings = Array.isArray(appt.bookings) ? appt.bookings : [];
      for (const b of bookings) {
        const rawCustomerId = (b as { customerId?: unknown }).customerId;
        const customerId =
          typeof rawCustomerId === 'number'
            ? rawCustomerId
            : typeof rawCustomerId === 'string'
            ? parseInt(rawCustomerId, 10)
            : undefined;
        if (customerId === ameliaId && appt.provider?.id) {
          seenProviderIds.add(appt.provider.id);
        }
      }
    }

    if (seenProviderIds.size === 0) {
      return { success: true, contacts: [] };
    }

    // 4. Resolve each provider to a tutor profile (parallel)
    const tutorResults = await Promise.allSettled(
      Array.from(seenProviderIds).map((id) => fetchCotProfessorByAmeliaProviderId(id))
    );

    const contacts: MessageContact[] = [];

    for (const result of tutorResults) {
      if (result.status !== 'fulfilled' || !result.value) continue;
      const tutor = result.value;
      if (!tutor.wp_id) continue;

      // 5. Get conversation state from Supabase (unread count + latest message)
      let unreadCount = 0;
      let lastMessage = '';
      let lastMessageTime = '';

      try {
        // Try to get existing conversation
        const { getConversation } = await import('@/lib/persistence/supabase-messages');
        const convo = await getConversation(studentWpId, tutor.wp_id);

        if (convo) {
          const [unread, latest] = await Promise.all([
            getUnreadCount(convo.id, studentWpId),
            getLatestMessage(convo.id),
          ]);
          unreadCount = unread;
          if (latest) {
            lastMessage = latest.attachment_name
              ? `[File] ${latest.attachment_name}`
              : latest.body;
            lastMessageTime = new Date(latest.created_at).toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            });
          }
        }
      } catch {
        // Non-fatal — contact still shows without message preview
      }

      const firstName = tutor.first_name ?? '';
      const lastName = tutor.last_name ?? '';
      const fullName = `${firstName} ${lastName}`.trim() || 'Tutor';
      const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || 'T';

      // Cycle through a set of avatar colors based on wp_id
      const COLORS = [
        'bg-secondary',
        'bg-primary',
        'bg-orange-400',
        'bg-yellow-400',
        'bg-teal-500',
        'bg-purple-500',
        'bg-pink-500',
        'bg-amber-700',
      ];
      const avatarColor = COLORS[tutor.wp_id % COLORS.length];

      contacts.push({
        id: String(tutor.wp_id),
        wp_id: tutor.wp_id,
        name: fullName,
        avatarColor,
        avatarInitials: initials,
        lastMessage,
        lastMessageTime,
        unreadCount,
        isOnline: false, // Presence-driven — updated client-side
        role: 'tutor',
      });
    }

    // Sort by most recent message, then alphabetically
    contacts.sort((a, b) => {
      if (a.lastMessageTime && b.lastMessageTime) {
        return b.lastMessageTime.localeCompare(a.lastMessageTime);
      }
      if (a.lastMessageTime) return -1;
      if (b.lastMessageTime) return 1;
      return a.name.localeCompare(b.name);
    });

    return { success: true, contacts };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to load contacts',
    };
  }
}

// ─────────────────────────────────────────────
// Tutor contact list (professor view)
// ─────────────────────────────────────────────

export async function getMessageContactsForTutorAction(
  tutorWpId: number
): Promise<GetMessageContactsResult> {
  if (!Number.isFinite(tutorWpId) || tutorWpId <= 0) {
    return { success: false, error: 'Invalid tutor wp_id' };
  }

  if (isBackendUnconfigured()) {
    const mockContacts = getMockContactsForTutor(tutorWpId);
    const hydrated = await hydrateContactsFromSupabase(
      mockContacts,
      tutorWpId,
      (c) => c.wp_id,
      () => tutorWpId,
    );
    return { success: true, contacts: hydrated };
  }

  // When backend is configured, query Amelia for all appointments where this
  // provider ID appears, collect unique customer IDs, then resolve to students.
  try {
    const today = new Date().toISOString().slice(0, 10);
    const appointments = await fetchAppointmentsByDateRange({
      startDate: '2020-01-01',
      endDate: today,
      asArray: true,
      skipProviders: false,
      skipServices: false,
      page: 1,
    });

    const { fetchCotStudentByCustomerId } = await import('@/lib/persistence');
    const seenCustomerIds = new Set<number>();

    for (const appt of appointments) {
      if (appt.provider?.id !== tutorWpId) continue;
      const bookings = Array.isArray(appt.bookings) ? appt.bookings : [];
      for (const b of bookings) {
        const rawId = (b as { customerId?: unknown }).customerId;
        const id =
          typeof rawId === 'number' ? rawId :
          typeof rawId === 'string' ? parseInt(rawId, 10) : undefined;
        if (id && Number.isFinite(id)) seenCustomerIds.add(id);
      }
    }

    if (seenCustomerIds.size === 0) return { success: true, contacts: [] };

    const studentResults = await Promise.allSettled(
      Array.from(seenCustomerIds).map((id) => fetchCotStudentByCustomerId(id))
    );

    const COLORS = ['bg-secondary','bg-primary','bg-orange-400','bg-yellow-400',
                    'bg-teal-500','bg-purple-500','bg-pink-500','bg-amber-700'];
    const contacts: MessageContact[] = [];

    for (const result of studentResults) {
      if (result.status !== 'fulfilled' || !result.value) continue;
      const student = result.value;
      if (!student.wp_id) continue;
      const firstName = student.first_name ?? '';
      const lastName = student.last_name ?? '';
      contacts.push({
        id: String(student.wp_id),
        wp_id: student.wp_id,
        name: `${firstName} ${lastName}`.trim() || 'Student',
        avatarColor: COLORS[student.wp_id % COLORS.length],
        avatarInitials: `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || 'S',
        lastMessage: '',
        lastMessageTime: '',
        unreadCount: 0,
        isOnline: false,
        role: 'tutor',
      });
    }

    return { success: true, contacts };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to load contacts',
    };
  }
}

// ─────────────────────────────────────────────
// User presence — persisted last-seen timestamp
// ─────────────────────────────────────────────

/** Upserts the current user's last_seen_at to now. Call on page load and periodically. */
export async function upsertUserPresenceAction(wpId: number): Promise<void> {
  if (!Number.isFinite(wpId) || wpId <= 0) return;
  try {
    const { getSupabaseServiceClient } = await import('@/lib/supabase/server');
    const sb = getSupabaseServiceClient();
    if (!sb) return;
    await sb
      .from('user_presence')
      .upsert({ wp_id: wpId, last_seen_at: new Date().toISOString() }, { onConflict: 'wp_id' });
  } catch {
    // Non-fatal
  }
}

/** Returns the ISO last_seen_at timestamps for a list of wp_ids. */
export async function getUserPresenceAction(
  wpIds: number[]
): Promise<Record<number, string>> {
  if (!wpIds.length) return {};
  try {
    const { getSupabaseServiceClient } = await import('@/lib/supabase/server');
    const sb = getSupabaseServiceClient();
    if (!sb) return {};
    const { data } = await sb
      .from('user_presence')
      .select('wp_id, last_seen_at')
      .in('wp_id', wpIds);
    if (!data) return {};
    return Object.fromEntries(data.map((r) => [r.wp_id, r.last_seen_at]));
  } catch {
    return {};
  }
}
