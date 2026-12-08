import 'server-only';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

/**
 * Account lockout and IP throttling for password checks.
 *
 * State lives in public.login_attempts (service role only) because Vercel runs
 * many short-lived server instances, so an in-memory counter would not work.
 * The rules themselves are in the SQL function public.login_lockout_seconds:
 *   - 5 failed attempts for one email within 15 minutes -> that email is locked
 *     for 15 minutes (a successful login resets the count);
 *   - 20 failed attempts from one IP within 15 minutes -> that IP is locked.
 *
 * If the database cannot be reached the check fails open (the login still goes
 * to Supabase Auth, which has its own per-IP rate limit) and the error is logged.
 */
export async function lockoutSecondsRemaining(email: string, ip: string | null): Promise<number> {
  const sb = getSupabaseServiceClient();
  if (!sb) return 0;
  const { data, error } = await sb.rpc('login_lockout_seconds', {
    p_email: email.toLowerCase(),
    p_ip: ip,
  });
  if (error) {
    console.error(JSON.stringify({ type: 'security', event: 'throttle.check_failed', error: error.message }));
    return 0;
  }
  return typeof data === 'number' ? data : 0;
}

export async function recordLoginAttempt(
  email: string,
  ip: string | null,
  succeeded: boolean
): Promise<void> {
  const sb = getSupabaseServiceClient();
  if (!sb) return;
  const { error } = await sb.rpc('record_login_attempt', {
    p_email: email.toLowerCase(),
    p_ip: ip,
    p_succeeded: succeeded,
  });
  if (error) {
    console.error(JSON.stringify({ type: 'security', event: 'throttle.record_failed', error: error.message }));
  }
}

export function lockoutMessage(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Too many failed sign-in attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}
