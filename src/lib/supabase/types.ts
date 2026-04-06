export interface Database {
  public: {
    Tables: {
      conversations: {
        Row: {
          id: string;
          student_wp_id: number;
          tutor_wp_id: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          student_wp_id: number;
          tutor_wp_id: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          student_wp_id?: number;
          tutor_wp_id?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          conversation_id: string;
          sender_wp_id: number;
          sender_role: 'student' | 'tutor';
          body: string;
          attachment_url: string | null;
          attachment_name: string | null;
          attachment_mime: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          sender_wp_id: number;
          sender_role: 'student' | 'tutor';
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
          reader_wp_id: number;
          read_at: string;
        };
        Insert: {
          message_id: string;
          reader_wp_id: number;
          read_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
    };
      user_presence: {
        Row: {
          wp_id: number;
          last_seen_at: string;
        };
        Insert: {
          wp_id: number;
          last_seen_at?: string;
        };
        Update: {
          last_seen_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
}

export type ConversationRow = Database['public']['Tables']['conversations']['Row'];
export type MessageRow = Database['public']['Tables']['messages']['Row'];
export type MessageReadRow = Database['public']['Tables']['message_reads']['Row'];
