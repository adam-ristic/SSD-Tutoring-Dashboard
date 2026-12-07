'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseAuthBrowserClient } from '@/lib/supabase/auth-browser';
import { PRIVATE_CHANNEL, authorizeRealtime } from '@/lib/supabase/realtime';
import { useRequiredAuth } from '@/lib/auth/AuthProvider';
import { getTotalUnreadCountAction, getSenderNameAction } from '@/app/messages/actions';

// ─── Context ──────────────────────────────────────────────────────────────────

interface MessagesUnreadContextValue {
  totalUnread: number;
  setTotalUnread: (count: number) => void;
}

const MessagesUnreadContext = createContext<MessagesUnreadContextValue>({
  totalUnread: 0,
  setTotalUnread: () => {},
});

export function useMessagesUnread() {
  return useContext(MessagesUnreadContext);
}

// ─── Toast types ──────────────────────────────────────────────────────────────

interface MessageToast {
  id: string;
  senderId: string;
  senderName: string;
  preview: string;
  href: string;
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function MessagesUnreadProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const userId = useRequiredAuth().userId;
  const channelsRef = useRef<RealtimeChannel[]>([]);

  const onMessagesPage = pathname === '/messages';

  const [totalUnread, setTotalUnread] = useState(0);
  const [toasts, setToasts] = useState<MessageToast[]>([]);

  // Keep a ref so realtime callbacks always read the current route without stale closures
  const onMessagesPageRef = useRef(onMessagesPage);
  useEffect(() => {
    onMessagesPageRef.current = onMessagesPage;
  }, [onMessagesPage]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Subscribe to Supabase realtime for badge + toasts
  useEffect(() => {
    if (!userId) return;

    // Initial count
    getTotalUnreadCountAction().then(setTotalUnread);

    let sb: ReturnType<typeof getSupabaseAuthBrowserClient>;
    try {
      sb = getSupabaseAuthBrowserClient();
    } catch {
      // Supabase not configured — badge and toasts won't update in real time
      return;
    }

    // New incoming messages → update badge + maybe show toast
    const msgChannel = sb
      .channel(`unread-badge-messages-${userId}`, PRIVATE_CHANNEL)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        async (payload) => {
          const row = payload.new as {
            sender_id: string;
            body: string;
            attachment_name: string | null;
          };
          if (row.sender_id === userId) return; // own message

          getTotalUnreadCountAction().then(setTotalUnread);

          // Toast only when the user is NOT on the messages page
          if (!onMessagesPageRef.current) {
            const senderName = await getSenderNameAction(row.sender_id);
            const rawPreview = row.attachment_name
              ? `📎 ${row.attachment_name}`
              : row.body;
            const preview =
              rawPreview.length > 60 ? rawPreview.slice(0, 57) + '…' : rawPreview;
            const toastId = `${row.sender_id}-${Date.now()}`;
            const href = `/messages?with=${row.sender_id}`;
            setToasts((prev) => [
              ...prev,
              { id: toastId, senderId: row.sender_id, senderName, preview, href },
            ]);
            setTimeout(() => dismissToast(toastId), 5000);
          }
        }
      );

    // Read receipts → decrement badge
    const readsChannel = sb
      .channel(`unread-badge-reads-${userId}`, PRIVATE_CHANNEL)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'message_reads' },
        (payload) => {
          const row = payload.new as { reader_id: string };
          if (row.reader_id === userId) {
            getTotalUnreadCountAction().then(setTotalUnread);
          }
        }
      );

    channelsRef.current = [msgChannel, readsChannel];
    let cancelled = false;
    authorizeRealtime(sb).then(() => {
      if (!cancelled) [msgChannel, readsChannel].forEach((ch) => ch.subscribe());
    });

    return () => {
      cancelled = true;
      channelsRef.current.forEach((ch) => sb.removeChannel(ch));
      channelsRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  return (
    <MessagesUnreadContext.Provider value={{ totalUnread, setTotalUnread }}>
      {children}

      {/* Message notification toasts — bottom-right, only outside messages page */}
      {toasts.length > 0 && !onMessagesPage && (
        <div
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2"
          aria-live="polite"
          aria-label="Message notifications"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="flex w-80 items-start gap-3 rounded-xl border border-secondary/20 bg-cards shadow-lg overflow-hidden"
            >
              <Link
                href={toast.href}
                onClick={() => dismissToast(toast.id)}
                className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3 no-underline hover:bg-secondary/5 transition-colors"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-white select-none">
                  {toast.senderName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-letters leading-tight">
                    {toast.senderName}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-letters/60">{toast.preview}</p>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="shrink-0 self-start mt-3 mr-3 rounded p-0.5 text-letters/40 hover:text-letters/80 transition-colors"
                aria-label="Dismiss notification"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path d="M1 1l10 10M11 1L1 11" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}
    </MessagesUnreadContext.Provider>
  );
}
