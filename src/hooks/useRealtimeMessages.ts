'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabaseAuthBrowserClient } from '@/lib/supabase/auth-browser';
import { PRIVATE_CHANNEL as PRIVATE, authorizeRealtime } from '@/lib/supabase/realtime';
import type { MessageRow } from '@/lib/supabase/types';
import type { RealtimeChannel } from '@supabase/supabase-js';

export type TypingUser = { user_id: string };

export interface UseRealtimeMessagesOptions {
  conversationId: string | null;
  currentUserId: string;
  onNewMessage: (msg: MessageRow) => void;
  onMessageRead: (messageId: string) => void;
  // Called when a message arrives in a conversation OTHER than the active one
  onUnreadMessage?: (conversationId: string, row: MessageRow) => void;
  // All conversation IDs to watch for unread notifications (excluding the active one)
  watchConversationIds?: string[];
}

export interface UseRealtimeMessagesReturn {
  onlineUserIds: Set<string>;
  typingUserIds: Set<string>;
  setTyping: (typing: boolean) => void;
  /** Maps user ID → ISO timestamp of when they were last seen online */
  lastSeenAt: Map<string, string>;
}

const TYPING_CLEAR_DELAY_MS = 2500;

export function useRealtimeMessages({
  conversationId,
  currentUserId,
  onNewMessage,
  onMessageRead,
  onUnreadMessage,
  watchConversationIds = [],
}: UseRealtimeMessagesOptions): UseRealtimeMessagesReturn {
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [typingUserIds, setTypingUserIds] = useState<Set<string>>(new Set());
  const [lastSeenAt, setLastSeenAt] = useState<Map<string, string>>(new Map());

  const channelRef = useRef<RealtimeChannel | null>(null);
  const onlineChannelRef = useRef<RealtimeChannel | null>(null);
  const watchChannelsRef = useRef<RealtimeChannel[]>([]);

  const sendTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recvTypingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // ── Active conversation channel (messages + reads + typing) ───────────────
  useEffect(() => {
    if (!conversationId || !currentUserId) return;

    const sb = getSupabaseAuthBrowserClient();

    if (channelRef.current) {
      sb.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    const channel = sb.channel(`conversation:${conversationId}`, PRIVATE);

    channel.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
      (payload) => { onNewMessage(payload.new as MessageRow); }
    );

    channel.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'message_reads' },
      (payload) => {
        const read = payload.new as { message_id: string; reader_id: string };
        if (read.reader_id !== currentUserId) onMessageRead(read.message_id);
      }
    );

    channel.on(
      'broadcast',
      { event: 'typing' },
      (payload) => {
        const { user_id: senderId, typing } = (payload.payload ?? {}) as { user_id?: string; typing?: boolean };
        if (!senderId || senderId === currentUserId) return;

        const existing = recvTypingTimersRef.current.get(senderId);
        if (existing) clearTimeout(existing);

        if (typing) {
          setTypingUserIds((prev) => new Set([...prev, senderId]));
          const timer = setTimeout(() => {
            recvTypingTimersRef.current.delete(senderId);
            setTypingUserIds((prev) => { const n = new Set(prev); n.delete(senderId); return n; });
          }, TYPING_CLEAR_DELAY_MS + 500);
          recvTypingTimersRef.current.set(senderId, timer);
        } else {
          recvTypingTimersRef.current.delete(senderId);
          setTypingUserIds((prev) => { const n = new Set(prev); n.delete(senderId); return n; });
        }
      }
    );

    let cancelled = false;
    authorizeRealtime(sb).then(() => {
      if (!cancelled) channel.subscribe();
    });
    channelRef.current = channel;

    return () => {
      cancelled = true;
      channelRef.current?.send({
        type: 'broadcast', event: 'typing',
        payload: { user_id: currentUserId, typing: false },
      });
      if (sendTypingTimerRef.current) { clearTimeout(sendTypingTimerRef.current); sendTypingTimerRef.current = null; }
      recvTypingTimersRef.current.forEach((t) => clearTimeout(t));
      recvTypingTimersRef.current.clear();
      setTypingUserIds(new Set());
      sb.removeChannel(channel);
      channelRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, currentUserId]);

  // ── Background unread watchers (one channel per non-active conversation) ───
  useEffect(() => {
    const sb = getSupabaseAuthBrowserClient();

    // Tear down previous watch channels
    watchChannelsRef.current.forEach((ch) => sb.removeChannel(ch));
    watchChannelsRef.current = [];

    const toWatch = watchConversationIds.filter(
      (id) => id && id !== conversationId
    );

    for (const watchId of toWatch) {
      const ch = sb.channel(`watch:${watchId}`, PRIVATE);
      ch.on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${watchId}` },
        (payload) => {
          const row = payload.new as MessageRow;
          // Only count messages from the other user
          if (row.sender_id !== currentUserId) {
            onUnreadMessage?.(watchId, row);
          }
        }
      );
      watchChannelsRef.current.push(ch);
    }
    let cancelled = false;
    const toSubscribe = [...watchChannelsRef.current];
    authorizeRealtime(sb).then(() => {
      if (!cancelled) toSubscribe.forEach((ch) => ch.subscribe());
    });

    return () => {
      cancelled = true;
      watchChannelsRef.current.forEach((ch) => sb.removeChannel(ch));
      watchChannelsRef.current = [];
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, currentUserId, watchConversationIds.join(',')]);

  // ── Global online presence channel ────────────────────────────────────────
  useEffect(() => {
    const sb = getSupabaseAuthBrowserClient();

    if (onlineChannelRef.current) {
      sb.removeChannel(onlineChannelRef.current);
      onlineChannelRef.current = null;
    }

    const onlineChannel = sb.channel('online-users', {
      config: { private: true, presence: { key: currentUserId } },
    });

    const syncOnline = () => {
      const state = onlineChannel.presenceState();
      setOnlineUserIds(new Set(Object.keys(state).filter((id) => id !== currentUserId)));
    };

    onlineChannel.on('presence', { event: 'sync' }, syncOnline);
    onlineChannel.on('presence', { event: 'join' }, syncOnline);
    onlineChannel.on('presence', { event: 'leave' }, (payload: { leftPresences?: Array<{ user_id?: unknown; last_seen_at?: unknown }> }) => {
      syncOnline();
      const left = payload.leftPresences ?? [];
      for (const p of left) {
        const id = typeof p.user_id === 'string' ? p.user_id : '';
        if (!id || id === currentUserId) continue;
        const ts = typeof p.last_seen_at === 'string' ? p.last_seen_at : new Date().toISOString();
        setLastSeenAt((prev) => new Map(prev).set(id, ts));
      }
    });

    let cancelled = false;
    authorizeRealtime(sb).then(() => {
      if (cancelled) return;
      onlineChannel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          onlineChannel.track({ user_id: currentUserId, online: true, last_seen_at: new Date().toISOString() });
          syncOnline();
        }
      });
    });

    onlineChannelRef.current = onlineChannel;

    return () => {
      cancelled = true;
      sb.removeChannel(onlineChannel);
      onlineChannelRef.current = null;
    };
  }, [currentUserId]);

  // ── Typing control ─────────────────────────────────────────────────────────
  const setTyping = useCallback(
    (typing: boolean) => {
      if (sendTypingTimerRef.current) { clearTimeout(sendTypingTimerRef.current); sendTypingTimerRef.current = null; }

      channelRef.current?.send({
        type: 'broadcast', event: 'typing',
        payload: { user_id: currentUserId, typing },
      });

      if (typing) {
        sendTypingTimerRef.current = setTimeout(() => {
          sendTypingTimerRef.current = null;
          channelRef.current?.send({
            type: 'broadcast', event: 'typing',
            payload: { user_id: currentUserId, typing: false },
          });
        }, TYPING_CLEAR_DELAY_MS);
      }
    },
    [currentUserId]
  );

  return { onlineUserIds, typingUserIds, setTyping, lastSeenAt };
}
