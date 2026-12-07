import type { UserRole } from '@/lib/role';

export interface MessageContact {
  id: string;                      // Other user's Supabase user ID
  conversation_id?: string;        // Supabase conversation UUID (set once a conversation exists)
  name: string;
  role: UserRole;
  avatarColor: string;
  avatarInitials: string;
  lastMessage: string;
  lastMessageTime: string;
  /** ISO timestamp of the latest message; used to sort contacts. */
  lastMessageAt?: string;
  unreadCount: number;
}

export interface ChatMessage {
  id: string;               // UUID from Supabase
  conversation_id: string;
  sender_id: string;
  text: string;
  timestamp: string;        // Display time string (HH:MM)
  created_at: string;       // ISO timestamp from Supabase
  status: 'sent' | 'delivered' | 'seen';
  attachment?: {
    title: string;    // Filename
    subtitle: string; // Friendly MIME label
    url: string;      // /api/messages/attachments/<message id> (or a local preview)
    mime: string;
  };
}

export interface PendingAttachment {
  file: File;
  previewUrl?: string; // For images
  uploading: boolean;
  error?: string;
  result?: {
    path: string;     // Storage path returned by the upload route
    name: string;
    mime: string;
  };
}
