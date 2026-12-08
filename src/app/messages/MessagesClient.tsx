'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import {
  HiOutlineMagnifyingGlass,
  HiOutlinePaperAirplane,
  HiOutlinePaperClip,
  HiOutlineCheckCircle,
  HiCheckCircle,
  HiEllipsisHorizontal,
  HiOutlineInformationCircle,
  HiOutlineXMark,
  HiOutlineDocument,
  HiOutlineChevronUp,
  HiOutlineChevronDown,
} from 'react-icons/hi2';
import { cn } from '@/lib/utils';
import type { MessageContact, ChatMessage, PendingAttachment } from './types';
import type { MessageRow } from '@/lib/supabase/types';
import {
  getMessageContactsAction,
  getOrCreateConversationAction,
  getInitialMessagesAction,
  markMessagesReadAction,
  getTotalUnreadCountAction,
  upsertUserPresenceAction,
  getUserPresenceAction,
  sendMessageAction,
} from './actions';
import { MAX_MESSAGE_LENGTH } from '@/lib/security/validate';
import { useRealtimeMessages } from '@/hooks/useRealtimeMessages';
import LinkifiedText from '@/components/messages/LinkifiedText';
import { useMessagesUnread } from '@/context/MessagesUnreadContext';
import { useRequiredAuth } from '@/lib/auth/AuthProvider';
import { ROLE_LABEL } from '@/lib/role';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function mimeLabel(mime: string): string {
  if (mime.startsWith('image/')) return 'Image';
  if (mime === 'application/pdf') return 'PDF Document';
  if (mime.includes('word')) return 'Word Document';
  if (mime.includes('sheet') || mime.includes('excel')) return 'Spreadsheet';
  if (mime === 'text/plain') return 'Text File';
  return 'File';
}

function rowToMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    conversation_id: row.conversation_id,
    sender_id: row.sender_id,
    text: row.body,
    timestamp: new Date(row.created_at).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
    created_at: row.created_at,
    status: 'delivered',
    attachment: row.attachment_url
      ? {
          title: row.attachment_name ?? 'File',
          subtitle: mimeLabel(row.attachment_mime ?? ''),
          // Never the stored value: a server route checks membership and
          // redirects to a link that expires after one minute.
          url: `/api/messages/attachments/${row.id}`,
          mime: row.attachment_mime ?? '',
        }
      : undefined,
  };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Avatar({
  contact,
  size = 'md',
  isOnline,
}: {
  contact: MessageContact;
  size?: 'sm' | 'md' | 'lg';
  isOnline?: boolean;
}) {
  const sizes = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-12 text-base' };
  return (
    <div className="relative shrink-0">
      <div
        className={cn(
          'rounded-full flex items-center justify-center font-semibold text-white select-none',
          contact.avatarColor,
          sizes[size]
        )}
      >
        {contact.avatarInitials}
      </div>
      {isOnline && (
        <span className="absolute bottom-0 right-0 size-2.5 rounded-full bg-green-500 ring-2 ring-cards" />
      )}
    </div>
  );
}

function StatusIcon({ status }: { status: ChatMessage['status'] }) {
  if (status === 'seen') return <HiCheckCircle className="size-3.5 text-green-400 shrink-0" />;
  return <HiOutlineCheckCircle className="size-3.5 opacity-50 shrink-0" />;
}

function TypingIndicator({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-2 px-1 py-0.5">
      <span className="text-xs text-letters/50 italic">{name} is typing</span>
      <span className="flex gap-0.5">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-1.5 rounded-full bg-letters/30 animate-bounce"
            style={{ animationDelay: `${i * 150}ms` }}
          />
        ))}
      </span>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface MessagesClientProps {
  /** Contact to open first, e.g. from a notification link (?with=<user id>). */
  initialContactId?: string | null;
}

function formatLastSeen(isoTs: string | undefined): string {
  if (!isoTs) return 'Last seen recently';
  const diffMs = Date.now() - new Date(isoTs).getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  const diffHrs = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (diffMin < 10) return 'Last seen recently';
  if (diffMin < 60) return `Last seen ${diffMin} minutes ago`;
  if (diffHrs < 24) return `Last seen ${diffHrs} hour${diffHrs === 1 ? '' : 's'} ago`;
  if (diffDays === 1) return 'Last seen yesterday';
  return `Last seen ${new Date(isoTs).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`;
}

export default function MessagesClient({ initialContactId = null }: MessagesClientProps) {
  const { setTotalUnread } = useMessagesUnread();
  const currentUserId = useRequiredAuth().userId;

  // Contacts & active conversation
  const [contacts, setContacts] = useState<MessageContact[]>([]);
  const [contactsLoading, setContactsLoading] = useState(true);
  // Persisted last-seen timestamps fetched from the DB (user ID → ISO string)
  const [dbLastSeenAt, setDbLastSeenAt] = useState<Record<string, string>>({});
  const [activeContactId, setActiveContactId] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);

  // Messages
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);

  // Input
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<PendingAttachment | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const msgSearchInputRef = useRef<HTMLInputElement>(null);


  // ── Conversation cache — keyed by contactId ────────────────────────────────
  const conversationCache = useRef<Map<string, { messages: ChatMessage[]; conversationId: string }>>(new Map());

  // ── Image lightbox ─────────────────────────────────────────────────────────
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // ── Message search ─────────────────────────────────────────────────────────
  const [msgSearchActive, setMsgSearchActive] = useState(false);
  const [msgSearchQuery, setMsgSearchQuery] = useState('');
  const [msgSearchMatchIndex, setMsgSearchMatchIndex] = useState(0);
  const matchRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Realtime: new messages, reads, typing, online
  const handleNewMessage = useCallback(
    (row: MessageRow) => {
      if (!currentUserId) return;
      const msg = rowToMessage(row);
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        let next: ChatMessage[];
        if (row.sender_id === currentUserId) {
          const tempIdx = prev.findIndex((m) => m.id.startsWith('temp-'));
          if (tempIdx !== -1) {
            next = [...prev];
            next[tempIdx] = { ...msg, status: 'delivered' };
          } else {
            next = [...prev, msg];
          }
        } else {
          next = [...prev, msg];
        }
        // Keep cache in sync
        if (activeContactId && conversationId) {
          conversationCache.current.set(activeContactId, { messages: next, conversationId });
        }
        return next;
      });

      // Update the active contact's last message preview only (never bump unread — you're reading it)
      const timeStr = new Date(row.created_at).toLocaleTimeString('en-US', {
        hour: '2-digit', minute: '2-digit', hour12: false,
      });
      setContacts((prev) => prev.map((c) => {
        if (c.id !== activeContactId) return c;
        return {
          ...c,
          lastMessage: row.attachment_name ? `[File] ${row.attachment_name}` : row.body,
          lastMessageTime: timeStr,
        };
      }));

      // If the message is from the other user, mark it read immediately
      if (row.sender_id !== currentUserId && conversationId) {
        markMessagesReadAction(conversationId);
      }
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentUserId, conversationId, activeContactId]
  );

  const handleMessageRead = useCallback((messageId: string) => {
    setMessages((prev) => {
      const next = prev.map((m) => (m.id === messageId ? { ...m, status: 'seen' as const } : m));
      if (activeContactId && conversationId) {
        conversationCache.current.set(activeContactId, { messages: next, conversationId });
      }
      return next;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeContactId, conversationId]);

  // IDs of all non-active conversations to watch for unread messages
  const watchConversationIds = contacts
    .filter((c) => c.id !== activeContactId && c.conversation_id)
    .map((c) => c.conversation_id!);

  const handleUnreadMessage = useCallback((incomingConvId: string, row: MessageRow) => {
    const timeStr = new Date(row.created_at).toLocaleTimeString('en-US', {
      hour: '2-digit', minute: '2-digit', hour12: false,
    });
    const preview = row.attachment_name ? `[File] ${row.attachment_name}` : row.body;
    setContacts((prev) => prev.map((c) =>
      c.conversation_id === incomingConvId
        ? { ...c, unreadCount: c.unreadCount + 1, lastMessage: preview, lastMessageTime: timeStr }
        : c
    ));
  }, []);

  const { onlineUserIds, typingUserIds, setTyping, lastSeenAt } = useRealtimeMessages({
    conversationId,
    currentUserId,
    onNewMessage: handleNewMessage,
    onMessageRead: handleMessageRead,
    onUnreadMessage: handleUnreadMessage,
    watchConversationIds,
  });


  // ── Upsert own presence on mount + every 2 minutes ───────────────────────
  useEffect(() => {
    if (!currentUserId) return;
    upsertUserPresenceAction();
    const interval = setInterval(() => upsertUserPresenceAction(), 2 * 60 * 1000);
    return () => clearInterval(interval);
  }, [currentUserId]);

  // ── Load contacts whenever the effective user ID changes ──────────────────
  useEffect(() => {
    // Reset all conversation state so the new identity starts fresh
    setContacts([]);
    setActiveContactId(null);
    setConversationId(null);
    setMessages([]);
    conversationCache.current.clear();

    if (!currentUserId) {
      setContactsLoading(false);
      return;
    }
    setContactsLoading(true);
    getMessageContactsAction().then(async (result) => {
      if (result.success) {
        setContacts(result.contacts);
        if (result.contacts.length > 0) {
          const target = initialContactId
            ? result.contacts.find((c) => c.id === initialContactId)
            : null;
          setActiveContactId(target ? target.id : result.contacts[0].id);
        }
        // Fetch persisted last-seen timestamps for all contacts from DB
        const userIds = result.contacts.map((c) => c.id);
        if (userIds.length > 0) {
          const presence = await getUserPresenceAction(userIds);
          setDbLastSeenAt(presence);
        }
      }
      setContactsLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId]);

  // ── Load conversation + messages when active contact changes ──────────────
  useEffect(() => {
    if (!activeContactId || !currentUserId) return;

    const contact = contacts.find((c) => c.id === activeContactId);
    if (!contact) return;

    setMsgSearchQuery('');
    setMsgSearchMatchIndex(0);

    // Immediately zero this contact's unread badge so the navbar reflects it at once
    setContacts((prev) =>
      prev.map((c) => (c.id === activeContactId ? { ...c, unreadCount: 0 } : c))
    );

    // Serve from cache immediately if available
    const cached = conversationCache.current.get(activeContactId);
    if (cached) {
      setMessages(cached.messages);
      setConversationId(cached.conversationId);
      setMessagesLoading(false);
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'instant' as ScrollBehavior }), 0);
    } else {
      setMessagesLoading(true);
      setMessages([]);
      setConversationId(null);
    }

    // Always fetch fresh in the background to pick up new messages
    getOrCreateConversationAction(contact.id).then(async (result) => {
      if (!result.success) {
        setMessagesLoading(false);
        return;
      }
      const convId = result.conversationId;
      setConversationId(convId);
      setContacts((prev) => prev.map((c) =>
        c.id === activeContactId ? { ...c, conversation_id: convId } : c
      ));

      const msgResult = await getInitialMessagesAction(convId);
      if (msgResult.success && currentUserId) {
        const seenIds = new Set(msgResult.readMessageIds);
        const freshMessages = msgResult.messages.map((r) => {
          const msg = rowToMessage(r);
          if (r.sender_id === currentUserId && seenIds.has(r.id)) {
            return { ...msg, status: 'seen' as const };
          }
          return msg;
        });
        setMessages(freshMessages);
        conversationCache.current.set(activeContactId, { messages: freshMessages, conversationId: convId });
        if (!cached) setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);

        const latest = msgResult.messages[msgResult.messages.length - 1];
        if (latest) {
          const timeStr = new Date(latest.created_at).toLocaleTimeString('en-US', {
            hour: '2-digit', minute: '2-digit', hour12: false,
          });
          setContacts((prev) => prev.map((c) =>
            c.id === activeContactId
              ? { ...c, lastMessage: latest.attachment_name ? `[File] ${latest.attachment_name}` : latest.body, lastMessageTime: timeStr }
              : c
          ));
        }
      }
      setMessagesLoading(false);

      await markMessagesReadAction(convId);
      // Re-fetch the true total from the DB and push it to the navbar badge.
      // We do this after marking read so the count is accurate, and we call it
      // directly rather than via refreshUnreadCounts to avoid the stale `contacts`
      // closure (contacts hasn't been updated with conversation_id yet at that point).
      getTotalUnreadCountAction().then(setTotalUnread);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeContactId, currentUserId]);


  // ── Send message ──────────────────────────────────────────────────────────
  async function handleSend() {
    const text = inputText.trim();
    const hasAttachment = pendingAttachment?.result != null;
    if (!text && !hasAttachment) return;
    if (!conversationId || !currentUserId) return;
    if (sending) return;

    setSending(true);
    setSendError(null);

    // Optimistic message
    const tempId = `temp-${Date.now()}`;
    const optimistic: ChatMessage = {
      id: tempId,
      conversation_id: conversationId,
      sender_id: currentUserId,
      text,
      timestamp: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
      created_at: new Date().toISOString(),
      status: 'sent',
      attachment: pendingAttachment?.result
        ? {
            title: pendingAttachment.result.name,
            subtitle: mimeLabel(pendingAttachment.result.mime),
            url: pendingAttachment.previewUrl ?? '#',
            mime: pendingAttachment.result.mime,
          }
        : undefined,
    };
    setMessages((prev) => [...prev, optimistic]);
    setInputText('');
    setPendingAttachment(null);
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);

    // Update contact preview immediately on send
    const sendTime = optimistic.timestamp;
    const sendPreview = pendingAttachment?.result
      ? `[File] ${pendingAttachment.result.name}`
      : text;
    setContacts((prev) => prev.map((c) =>
      c.id === activeContactId
        ? { ...c, lastMessage: sendPreview, lastMessageTime: sendTime }
        : c
    ));

    try {
      // Sent through a server action so the server validates it first.
      const result = await sendMessageAction({
        conversationId,
        body: text,
        attachment: pendingAttachment?.result ?? null,
      });
      if (!result.success) throw new Error(result.error);

      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, status: 'delivered' } : m))
      );
    } catch (err) {
      // Take the optimistic message back out and give the text back.
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setInputText(text);
      setSendError(err instanceof Error ? err.message : 'Message could not be sent');
    } finally {
      setSending(false);
      setTyping(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    setInputText(e.target.value);
    // Always signal typing=true on keystroke; the hook's timer auto-clears it
    setTyping(true);
  }

  // ── File attachment ────────────────────────────────────────────────────────
  const [isDragging, setIsDragging] = useState(false);

  async function processFile(file: File) {
    if (!conversationId || !currentUserId) return;

    const preview = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
    setPendingAttachment({ file, previewUrl: preview, uploading: true });

    const formData = new FormData();
    formData.append('file', file);
    formData.append('conversation_id', conversationId);

    try {
      const res = await fetch('/api/messages/upload', {
        method: 'POST',
        body: formData,
      });

      const body = await res.json() as { path?: string; name?: string; mime?: string; error?: string };

      if (!res.ok) throw new Error(body.error ?? 'Upload failed');

      setPendingAttachment((prev) =>
        prev ? { ...prev, uploading: false, result: { path: body.path!, name: body.name!, mime: body.mime! } } : null
      );
    } catch (err) {
      setPendingAttachment((prev) =>
        prev
          ? { ...prev, uploading: false, error: err instanceof Error ? err.message : 'Upload failed' }
          : null
      );
    }
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = '';
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    // Only clear when leaving the container itself, not a child
    if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  }

  // ─── Derived values ────────────────────────────────────────────────────────
  const activeContact = contacts.find((c) => c.id === activeContactId) ?? null;
  const filteredContacts = contacts.filter((c) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const activeMessages = messages;

  // Index of the last message sent by the current user that has been seen
  const lastSeenIdx = (() => {
    for (let i = activeMessages.length - 1; i >= 0; i--) {
      const m = activeMessages[i];
      if (m.sender_id === currentUserId && m.status === 'seen') return i;
    }
    return -1;
  })();

  const isContactTyping =
    activeContact ? typingUserIds.has(activeContact.id) : false;

  // Build a set of indices where a date separator should appear (first message of each new day)
  const dateSeparatorIndices = new Set<number>();
  activeMessages.forEach((msg, idx) => {
    if (idx === 0) { dateSeparatorIndices.add(0); return; }
    const prev = activeMessages[idx - 1];
    if (new Date(msg.created_at).toDateString() !== new Date(prev.created_at).toDateString()) {
      dateSeparatorIndices.add(idx);
    }
  });

  // ── Message search: indices of messages whose text contains the query ───────
  const msgSearchTerm = msgSearchQuery.trim().toLowerCase();
  const msgMatchIndices: number[] = msgSearchTerm
    ? activeMessages.reduce<number[]>((acc, msg, idx) => {
        if (msg.text.toLowerCase().includes(msgSearchTerm)) acc.push(idx);
        return acc;
      }, [])
    : [];
  const msgMatchCount = msgMatchIndices.length;
  // clamp active index whenever match count changes
  const safeMatchIndex = msgMatchCount > 0 ? Math.min(msgSearchMatchIndex, msgMatchCount - 1) : 0;

  function openMsgSearch() {
    setMsgSearchActive(true);
    setMsgSearchQuery('');
    setMsgSearchMatchIndex(0);
    setTimeout(() => msgSearchInputRef.current?.focus(), 0);
  }

  function closeMsgSearch() {
    setMsgSearchActive(false);
    setMsgSearchQuery('');
    setMsgSearchMatchIndex(0);
  }

  function stepMatch(dir: 1 | -1) {
    if (!msgMatchCount) return;
    const next = (safeMatchIndex + dir + msgMatchCount) % msgMatchCount;
    setMsgSearchMatchIndex(next);
    matchRefs.current[msgMatchIndices[next]]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function handleMsgSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') { e.preventDefault(); stepMatch(e.shiftKey ? -1 : 1); }
    if (e.key === 'Escape') closeMsgSearch();
  }

  return (
    <div className="flex h-full overflow-hidden">
      {/* ── Contact List ── */}
      <aside className="w-72 shrink-0 border-r border-secondary/20 bg-cards flex flex-col">
        <div className="px-5 pt-6 pb-4">
          <h1 className="text-xl font-semibold text-letters mb-4">Messages</h1>
          <div className="relative">
            <HiOutlineMagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-icons" />
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm rounded-full border border-secondary/20 bg-background text-letters placeholder:text-icons focus:outline-none"
            />
          </div>
        </div>

        <ul className="flex-1 overflow-y-auto">
          {contactsLoading && (
            <li className="px-4 py-6 text-sm text-letters/40 text-center">Loading contacts…</li>
          )}
          {!contactsLoading && filteredContacts.length === 0 && (
            <li className="px-4 py-6 text-sm text-letters/40 text-center">
              {contacts.length === 0
                ? 'No one else has an account yet.'
                : 'No results.'}
            </li>
          )}
          {filteredContacts.map((contact) => {
            const online = onlineUserIds.has(contact.id);
            return (
              <li key={contact.id}>
                <button
                  onClick={() => {
                    setActiveContactId(contact.id);
                    setContacts((prev) => prev.map((c) =>
                      c.id === contact.id ? { ...c, unreadCount: 0 } : c
                    ));
                  }}
                  className={cn(
                    'w-full flex items-center gap-3 px-5 py-4 text-left transition-colors border-l-2',
                    activeContactId === contact.id
                      ? 'bg-secondary/10 border-secondary'
                      : 'border-transparent hover:bg-secondary/5'
                  )}
                >
                  <Avatar contact={contact} isOnline={online} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-letters truncate">{contact.name}</span>
                      <span className="text-xs text-letters/50 shrink-0 ml-2">{contact.lastMessageTime}</span>
                    </div>
                    <div className="flex items-center justify-between mt-0.5">
                      <p className="text-xs text-letters/60 truncate pr-2">{contact.lastMessage || ROLE_LABEL[contact.role]}</p>
                      {contact.unreadCount > 0 && (
                        <span className="shrink-0 min-w-[1.25rem] h-5 px-1 rounded-full bg-secondary text-white text-[10px] font-semibold flex items-center justify-center">
                          {contact.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      {/* ── Chat Panel ── */}
      <main className="flex-1 flex flex-col min-w-0 bg-cards">
        {!activeContact ? (
          <div className="flex-1 flex items-center justify-center text-letters/40 text-sm">
            Select a conversation to start messaging.
          </div>
        ) : (
          <>
            {/* Chat header */}
            <div className="flex items-center gap-4 px-6 py-4 bg-background border-b border-secondary/20 shrink-0">
              {/* Contact info — always visible */}
              <Avatar contact={activeContact} isOnline={onlineUserIds.has(activeContact.id)} />
              <div className="min-w-0 shrink-0">
                <p className="text-sm font-semibold text-letters">{activeContact.name}</p>
                <p className="text-xs text-letters/50">
                  {ROLE_LABEL[activeContact.role]} · {onlineUserIds.has(activeContact.id)
                    ? 'Online now'
                    : formatLastSeen(lastSeenAt.get(activeContact.id) ?? dbLastSeenAt[activeContact.id])}
                </p>
              </div>

              {/* Search bar — fills remaining space when active */}
              {msgSearchActive && (
                <div className="flex-1 flex items-center gap-2 rounded-full border border-secondary/20 bg-background px-3 h-9 focus-within:outline-none focus-within:ring-0">
                  <HiOutlineMagnifyingGlass className="size-4 text-icons shrink-0" />
                  <input
                    ref={msgSearchInputRef}
                    type="text"
                    placeholder="Search messages…"
                    value={msgSearchQuery}
                    onChange={(e) => {
                      setMsgSearchQuery(e.target.value);
                      setMsgSearchMatchIndex(0);
                      setTimeout(() => {
                        const term = e.target.value.trim().toLowerCase();
                        if (!term) return;
                        const firstIdx = activeMessages.findIndex((m) => m.text.toLowerCase().includes(term));
                        if (firstIdx !== -1) matchRefs.current[firstIdx]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }, 0);
                    }}
                    onKeyDown={handleMsgSearchKeyDown}
                    className="flex-1 bg-transparent text-sm text-letters placeholder:text-icons border-none outline-none focus:outline-none focus:ring-0"
                  />
                  {msgSearchQuery && (
                    <span className="text-xs text-letters/40 shrink-0">
                      {msgMatchCount > 0 ? `${safeMatchIndex + 1}/${msgMatchCount}` : 'No results'}
                    </span>
                  )}
                </div>
              )}

              {/* Right-side controls */}
              <div className="flex items-center gap-2 shrink-0 ml-auto">
                {msgSearchActive ? (
                  <>
                    <button onClick={() => stepMatch(-1)} disabled={!msgMatchCount} className="size-8 flex items-center justify-center rounded-full border border-secondary/20 text-icons hover:bg-secondary/10 disabled:opacity-30 transition-colors">
                      <HiOutlineChevronUp className="size-4" />
                    </button>
                    <button onClick={() => stepMatch(1)} disabled={!msgMatchCount} className="size-8 flex items-center justify-center rounded-full border border-secondary/20 text-icons hover:bg-secondary/10 disabled:opacity-30 transition-colors">
                      <HiOutlineChevronDown className="size-4" />
                    </button>
                    <button onClick={closeMsgSearch} className="size-8 flex items-center justify-center rounded-full border border-secondary/20 text-icons hover:bg-secondary/10 transition-colors">
                      <HiOutlineXMark className="size-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <button onClick={openMsgSearch} className="size-8 flex items-center justify-center rounded-full border border-secondary/20 text-icons hover:bg-secondary/10 transition-colors">
                      <HiOutlineMagnifyingGlass className="size-4" />
                    </button>
                    <button className="size-8 flex items-center justify-center rounded-full border border-secondary/20 text-icons hover:bg-secondary/10 transition-colors">
                      <HiEllipsisHorizontal className="size-4" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Messages + typing indicator overlay */}
            <div className="flex-1 relative min-h-0">
            <div className="h-full overflow-y-auto px-5 py-4 space-y-1 pb-8">
              {messagesLoading && (
                <div className="text-center text-sm text-letters/40 py-8">Loading messages…</div>
              )}

              {!messagesLoading && activeMessages.map((msg, idx) => {
                const isOwn = msg.sender_id === currentUserId;
                const nextMsg = activeMessages[idx + 1];
                const isLastInGroup = !nextMsg || nextMsg.sender_id !== msg.sender_id;
                const isActiveMatch = msgMatchCount > 0 && msgMatchIndices[safeMatchIndex] === idx;
                const showDateSep = dateSeparatorIndices.has(idx);
                const dateLabel = showDateSep
                  ? new Date(msg.created_at).toLocaleDateString('en-US', { day: 'numeric', month: 'long' })
                  : null;
                return (
                  <div key={msg.id}>
                    {showDateSep && (
                      <div className="flex items-center gap-3 my-2">
                        <div className="flex-1 h-px bg-secondary/15" />
                        <span className="text-xs text-letters/40 shrink-0">{dateLabel}</span>
                        <div className="flex-1 h-px bg-secondary/15" />
                      </div>
                    )}
                  <div
                    ref={(el) => { matchRefs.current[idx] = el; }}
                    className={cn('flex items-end gap-2', isOwn ? 'justify-end' : 'justify-start')}
                  >
                    {!isOwn && (
                      isLastInGroup
                        ? <Avatar contact={activeContact} size="sm" />
                        : <div className="size-8 shrink-0" /> // placeholder to keep alignment
                    )}

                    <div className={cn('flex flex-col gap-1 max-w-[65%]', isOwn && 'items-end')}>
                      {/* Attachment */}
                      {msg.attachment && (
                        msg.attachment.mime.startsWith('image/') ? (
                          // Image — render inline thumbnail, click to lightbox
                          <button
                            onClick={() => setLightboxUrl(msg.attachment!.url)}
                            className={cn(
                              'rounded-xl overflow-hidden hover:opacity-90 transition-opacity ring-1',
                              isOwn ? 'rounded-br-sm ring-primary/40' : 'rounded-bl-sm ring-secondary/30'
                            )}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={msg.attachment.url}
                              alt={msg.attachment.title}
                              className="block max-w-[260px] max-h-[200px] object-cover"
                              onLoad={() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })}
                            />
                          </button>
                        ) : (
                          // Non-image — keep the file card
                          <a
                            href={msg.attachment.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn(
                              'rounded-xl px-4 py-3 text-sm hover:opacity-90 transition-opacity',
                              isOwn
                                ? 'bg-primary text-white'
                                : 'bg-background border border-secondary/20 text-letters'
                            )}
                          >
                            <div className="flex items-start gap-3">
                              <div className="flex-1 min-w-0">
                                <p className="font-semibold text-sm truncate">{msg.attachment.title}</p>
                                <p className="text-xs opacity-70 mt-0.5">{msg.attachment.subtitle}</p>
                              </div>
                              <HiOutlineDocument className="size-4 shrink-0 opacity-70 mt-0.5" />
                            </div>
                          </a>
                        )
                      )}

                      {/* Message bubble (only render if there's text) */}
                      {msg.text && (
                        <div
                          className={cn(
                            'rounded-2xl px-4 py-2.5 text-sm leading-relaxed transition-shadow',
                            isOwn
                              ? 'bg-primary text-white rounded-br-sm'
                              : 'bg-cards border border-secondary/20 text-letters rounded-bl-sm',
                            isActiveMatch && 'ring-2 ring-offset-1 ring-yellow-400'
                          )}
                        >
                          {/* Timestamp floats to bottom-right inside the bubble.
                              On single-line messages it sits beside the text;
                              on multi-line it anchors to the bottom-right corner. */}
                          <span className="float-right flex items-center gap-1 ml-3 mt-1 -mb-0.5 self-end">
                            <span className={cn('text-[10px]', isOwn ? 'text-white/60' : 'text-letters/40')}>
                              {msg.timestamp}
                            </span>
                            {isOwn && <StatusIcon status={msg.status} />}
                          </span>
                          {msgSearchTerm && msg.text.toLowerCase().includes(msgSearchTerm)
                            ? msg.text.split(new RegExp(`(${msgSearchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi')).map((part, i) =>
                                part.toLowerCase() === msgSearchTerm
                                  ? <mark key={i} className="bg-yellow-300 text-black rounded-sm px-0.5">{part}</mark>
                                  : part
                              )
                            : <LinkifiedText text={msg.text} />
                          }
                        </div>
                      )}
                    </div>
                  </div>
                  </div>
                );
              })}

              <div ref={messagesEndRef} />
            </div>

            {/* Typing indicator — absolutely positioned over the reserved bottom padding */}
            <div className="absolute bottom-0 left-0 right-0 px-6 py-1 pointer-events-none">
              {isContactTyping && <TypingIndicator name={activeContact.name} />}
            </div>
            </div>{/* end messages + typing wrapper */}

            {/* Input bar */}
            <div className="px-6 py-4 shrink-0 space-y-2">
              {sendError && (
                <p role="alert" className="px-3 text-xs text-red-600">{sendError}</p>
              )}

              {/* Pending attachment preview */}
              {pendingAttachment && (
                <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-secondary/10 border border-secondary/20">
                  {pendingAttachment.previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={pendingAttachment.previewUrl} alt="preview" className="size-10 rounded object-cover" />
                  ) : (
                    <HiOutlineDocument className="size-5 text-secondary shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-letters truncate">{pendingAttachment.file.name}</p>
                    <p className="text-xs text-letters/50">
                      {pendingAttachment.uploading
                        ? 'Uploading…'
                        : pendingAttachment.error
                        ? pendingAttachment.error
                        : 'Ready to send'}
                    </p>
                  </div>
                  <button
                    onClick={() => setPendingAttachment(null)}
                    className="size-7 flex items-center justify-center rounded-full border border-secondary/20 text-icons hover:bg-secondary/10 transition-colors shrink-0"
                  >
                    <HiOutlineXMark className="size-3.5" />
                  </button>
                </div>
              )}

              <div
                className={cn('flex items-center gap-3 rounded-full border bg-background px-4 py-2 focus-within:outline-none focus-within:ring-0 transition-colors', isDragging ? 'border-secondary bg-secondary/5' : 'border-secondary/20')}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.xlsx,.txt"
                  className="hidden"
                  onChange={handleFileSelect}
                />
                <button
                  className="size-8 flex items-center justify-center rounded-full border border-secondary/20 text-icons hover:bg-secondary/10 transition-colors shrink-0"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <HiOutlinePaperClip className="size-4" />
                </button>
                <input
                  type="text"
                  placeholder="Start typing..."
                  value={inputText}
                  maxLength={MAX_MESSAGE_LENGTH}
                  onChange={handleInputChange}
                  onKeyDown={handleKeyDown}
                  // Added border-none, focus:outline-none, and focus:ring-0 here:
                  className="flex-1 bg-transparent text-sm text-letters placeholder:text-icons border-none outline-none focus:outline-none focus:ring-0"
                />
                <button
                  onClick={handleSend}
                  disabled={(!inputText.trim() && !pendingAttachment?.result) || sending}
                  className="size-8 flex items-center justify-center rounded-full bg-primary text-white hover:opacity-90 disabled:opacity-40 transition-all shrink-0"
                >
                  <HiOutlinePaperAirplane className="size-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Image lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
          >
            <HiOutlineXMark className="size-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Full size preview"
            className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
