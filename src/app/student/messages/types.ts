export interface MessageContact {
  id: string;                      // String of other user's wp_id, used as React key
  wp_id: number;                   // Other user's WordPress user ID
  conversation_id?: string;        // Supabase conversation UUID (set after first open)
  name: string;
  avatarColor: string;
  avatarInitials: string;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
  isOnline: boolean;               // Driven by Supabase Presence
  role: 'tutor';
}

export interface ChatMessage {
  id: string;               // UUID from Supabase
  conversation_id: string;
  senderId: 'student' | 'tutor';
  sender_wp_id: number;
  text: string;
  timestamp: string;        // Display time string (HH:MM)
  created_at: string;       // ISO timestamp from Supabase
  status: 'sent' | 'delivered' | 'seen';
  attachment?: {
    title: string;    // Filename
    subtitle: string; // Friendly MIME label
    url: string;      // Signed URL
    mime: string;
  };
}

export interface PendingAttachment {
  file: File;
  previewUrl?: string; // For images
  uploading: boolean;
  error?: string;
  result?: {
    url: string;
    name: string;
    mime: string;
  };
}
