import type { getSupabaseAuthBrowserClient } from './auth-browser';

/**
 * Every Realtime channel the app opens is private (SCA-15). Supabase only lets
 * a client join a private channel when the policies on realtime.messages
 * allow its topic (see supabase/migrations/002_security_hardening.sql):
 *   conversation:<id>, watch:<id>     participants of that conversation only
 *   unread-badge-*-<user id>          that user only
 *   online-users                      any signed-in user
 */
export const PRIVATE_CHANNEL = { config: { private: true } } as const;

/** Gives Realtime the signed-in user's token before joining a private channel. */
export async function authorizeRealtime(
  sb: ReturnType<typeof getSupabaseAuthBrowserClient>
): Promise<void> {
  const { data } = await sb.auth.getSession();
  await sb.realtime.setAuth(data.session?.access_token ?? null);
}
