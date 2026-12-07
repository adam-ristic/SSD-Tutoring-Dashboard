// Mirrors supabase/migrations/001_schema.sql and 002_security_hardening.sql.
export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          role: 'student' | 'professor' | null;
          created_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name?: string;
          role?: 'student' | 'professor' | null;
          created_at?: string;
        };
        Update: {
          email?: string;
          full_name?: string;
          role?: 'student' | 'professor' | null;
        };
        Relationships: [];
      };
      conversations: {
        Row: {
          id: string;
          user_a: string;
          user_b: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_a: string;
          user_b: string;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          conversation_id: string;
          sender_id: string;
          body: string;
          attachment_url: string | null;
          attachment_name: string | null;
          attachment_mime: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          sender_id: string;
          body?: string;
          attachment_url?: string | null;
          attachment_name?: string | null;
          attachment_mime?: string | null;
          created_at?: string;
        };
        Update: {
          body?: string;
        };
        Relationships: [];
      };
      message_reads: {
        Row: {
          message_id: string;
          reader_id: string;
          read_at: string;
        };
        Insert: {
          message_id: string;
          reader_id: string;
          read_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      user_presence: {
        Row: {
          user_id: string;
          last_seen_at: string;
        };
        Insert: {
          user_id: string;
          last_seen_at?: string;
        };
        Update: {
          last_seen_at?: string;
        };
        Relationships: [];
      };
      // Added by 002_security_hardening.sql. Service role only.
      security_events: {
        Row: {
          id: number;
          occurred_at: string;
          event: string;
          severity: 'info' | 'warn' | 'alert';
          user_id: string | null;
          ip: string | null;
          details: Record<string, unknown>;
        };
        Insert: {
          event: string;
          severity: 'info' | 'warn' | 'alert';
          user_id?: string | null;
          ip?: string | null;
          details?: Record<string, unknown>;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      login_lockout_seconds: {
        Args: { p_email: string; p_ip: string | null };
        Returns: number;
      };
      record_login_attempt: {
        Args: { p_email: string; p_ip: string | null; p_succeeded: boolean };
        Returns: undefined;
      };
    };
  };
}

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type ConversationRow = Database['public']['Tables']['conversations']['Row'];
export type MessageRow = Database['public']['Tables']['messages']['Row'];
export type MessageReadRow = Database['public']['Tables']['message_reads']['Row'];
