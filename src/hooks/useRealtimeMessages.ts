'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import type { MessageRow } from '@/lib/supabase/types';
import type { RealtimeChannel } from '@supabase/supabase-js';

export type TypingUser = { wp_id: number };

export interface UseRealtimeMessagesOptions {
  conversationId: string | null;
  currentWpId: number;
  onNewMessage: (msg: MessageRow) => void;
  onMessageRead: (messageId: string) => void;
  // Called when a message arrives in a conversation OTHER than the active one
  onUnreadMessage?: (conversationId: string, row: MessageRow) => void;
  // All conversation IDs to watch for unread notifications (excluding the active one)
  watchConversationIds?: string[];
}

export interface UseRealtimeMessagesReturn {
  onlineWpIds: Set<number>;
  typingWpIds: Set<number>;
  setTyping: (typing: boolean) => void;
  /** Maps wp_id → ISO timestamp of when they were last seen online */
  lastSeenAt: Map<number, string>;
}

const TYPING_CLEAR_DELAY_MS = 2500;

export function useRealtimeMessages({
  conversationId,
  currentWpId,
  onNewMessage,
  onMessageRead,
  onUnreadMessage,
  watchConversationIds = [],
}: UseRealtimeMessagesOptions): UseRealtimeMessagesReturn {
  const [onlineWpIds, setOnlineWpIds] = useState<Set<number>>(new Set());
  const [typingWpIds, setTypingWpIds] = useState<Set<number>>(new Set());
  const [lastSeenAt, setLastSeenAt] = useState<Map<number, string>>(new Map());

  const channelRef = useRef<RealtimeChannel | null>(null);
  const onlineChannelRef = useRef<RealtimeChannel | null>(null);
  const watchChannelsRef = useRef<RealtimeChannel[]>([]);

  const sendTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recvTypingTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  // ── Active conversation channel (messages + reads + typing) ───────────────
  useEffect(() => {
    if (!conversationId || conversationId.startsWith('mock-')) return;

    const sb = getSupabaseBrowserClient();

    if (channelRef.current) {
      sb.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    recvTypingTimersRef.current.forEach((t) => clearTimeout(t));
    recvTypingTimersRef.current.clear();
    setTypingWpIds(new Set());

    const channel = sb.channel(`conversation:${conversationId}`);

    channel.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
      (payload) => { onNewMessage(payload.new as MessageRow); }
    );

    channel.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'message_reads' },
      (payload) => {
        const read = payload.new as { message_id: string; reader_wp_id: number };
        if (read.reader_wp_id !== currentWpId) onMessageRead(read.message_id);
      }
    );

    channel.on(
      'broadcast',
      { event: 'typing' },
      (payload: { payload?: { wp_id: number; typing: boolean } }) => {
        const { wp_id, typing } = payload.payload ?? {};
        if (!wp_id || wp_id === currentWpId) return;

        const existing = recvTypingTimersRef.current.get(wp_id);
        if (existing) clearTimeout(existing);

        if (typing) {
          setTypingWpIds((prev) => new Set([...prev, wp_id]));
          const timer = setTimeout(() => {
            recvTypingTimersRef.current.delete(wp_id);
            setTypingWpIds((prev) => { const n = new Set(prev); n.delete(wp_id); return n; });
          }, TYPING_CLEAR_DELAY_MS + 500);
          recvTypingTimersRef.current.set(wp_id, timer);
        } else {
          recvTypingTimersRef.current.delete(wp_id);
          setTypingWpIds((prev) => { const n = new Set(prev); n.delete(wp_id); return n; });
        }
      }
    );

    channel.subscribe();
    channelRef.current = channel;

    return () => {
      channelRef.current?.send({
        type: 'broadcast', event: 'typing',
        payload: { wp_id: currentWpId, typing: false },
      });
      if (sendTypingTimerRef.current) { clearTimeout(sendTypingTimerRef.current); sendTypingTimerRef.current = null; }
      recvTypingTimersRef.current.forEach((t) => clearTimeout(t));
      recvTypingTimersRef.current.clear();
      setTypingWpIds(new Set());
      sb.removeChannel(channel);
      channelRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, currentWpId]);

  // ── Background unread watchers (one channel per non-active conversation) ───
  useEffect(() => {
    const sb = getSupabaseBrowserClient();

    // Tear down previous watch channels
    watchChannelsRef.current.forEach((ch) => sb.removeChannel(ch));
    watchChannelsRef.current = [];

    const toWatch = watchConversationIds.filter(
      (id) => id && !id.startsWith('mock-') && id !== conversationId
    );

    for (const watchId of toWatch) {
      const ch = sb.channel(`watch:${watchId}`);
      ch.on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${watchId}` },
        (payload) => {
          const row = payload.new as MessageRow;
          // Only count messages from the other user
          if (row.sender_wp_id !== currentWpId) {
            onUnreadMessage?.(watchId, row);
          }
        }
      );
      ch.subscribe();
      watchChannelsRef.current.push(ch);
    }

    return () => {
      watchChannelsRef.current.forEach((ch) => sb.removeChannel(ch));
      watchChannelsRef.current = [];
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, currentWpId, watchConversationIds.join(',')]);

  // ── Global online presence channel ────────────────────────────────────────
  useEffect(() => {
    const sb = getSupabaseBrowserClient();

    if (onlineChannelRef.current) {
      sb.removeChannel(onlineChannelRef.current);
      onlineChannelRef.current = null;
    }

    const onlineChannel = sb.channel('online-users', {
      config: { presence: { key: String(currentWpId) } },
    });

    const syncOnline = () => {
      const state = onlineChannel.presenceState();
      setOnlineWpIds(new Set(Object.keys(state).map(Number).filter((id) => id !== currentWpId)));
    };

    onlineChannel.on('presence', { event: 'sync' }, syncOnline);
    onlineChannel.on('presence', { event: 'join' }, syncOnline);
    onlineChannel.on('presence', { event: 'leave' }, (payload: { leftPresences?: Array<{ wp_id?: unknown; last_seen_at?: unknown }> }) => {
      syncOnline();
      const left = payload.leftPresences ?? [];
      for (const p of left) {
        const id = typeof p.wp_id === 'number' ? p.wp_id : typeof p.wp_id === 'string' ? Number(p.wp_id) : NaN;
        if (!Number.isFinite(id) || id === currentWpId) continue;
        const ts = typeof p.last_seen_at === 'string' ? p.last_seen_at : new Date().toISOString();
        setLastSeenAt((prev) => new Map(prev).set(id, ts));
      }
    });

    onlineChannel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        onlineChannel.track({ wp_id: currentWpId, online: true, last_seen_at: new Date().toISOString() });
        syncOnline();
      }
    });

    onlineChannelRef.current = onlineChannel;

    return () => {
      sb.removeChannel(onlineChannel);
      onlineChannelRef.current = null;
    };
  }, [currentWpId]);

  // ── Typing control ─────────────────────────────────────────────────────────
  const setTyping = useCallback(
    (typing: boolean) => {
      if (sendTypingTimerRef.current) { clearTimeout(sendTypingTimerRef.current); sendTypingTimerRef.current = null; }

      channelRef.current?.send({
        type: 'broadcast', event: 'typing',
        payload: { wp_id: currentWpId, typing },
      });

      if (typing) {
        sendTypingTimerRef.current = setTimeout(() => {
          sendTypingTimerRef.current = null;
          channelRef.current?.send({
            type: 'broadcast', event: 'typing',
            payload: { wp_id: currentWpId, typing: false },
          });
        }, TYPING_CLEAR_DELAY_MS);
      }
    },
    [currentWpId]
  );

  return { onlineWpIds, typingWpIds, setTyping, lastSeenAt };
}
