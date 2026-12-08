import { createBrowserClient } from '@supabase/ssr';
import type { Database } from './types';
import { SUPABASE_COOKIE_OPTIONS } from './cookie-options';

let _client: ReturnType<typeof createBrowserClient<Database>> | null = null;

/**
 * Browser-side Supabase client that shares the auth session cookies set by the
 * server. Queries and Realtime subscriptions run as the signed-in user, so RLS
 * policies apply.
 */
export function getSupabaseAuthBrowserClient() {
  if (_client) return _client;
  _client = createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { cookieOptions: SUPABASE_COOKIE_OPTIONS, realtime: { params: { eventsPerSecond: 10 } } }
  );
  return _client;
}
