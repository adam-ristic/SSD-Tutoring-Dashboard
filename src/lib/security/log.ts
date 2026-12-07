import 'server-only';
import { headers } from 'next/headers';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

/**
 * Server-side security event log.
 *
 * Every event is written twice:
 *  1. as one JSON line on stdout/stderr, which Vercel keeps in its Runtime Logs;
 *  2. as a row in public.security_events (service role only), so events survive
 *     log rotation and can be queried, e.g. "failed logins in the last hour".
 *
 * Never log passwords, tokens, message bodies or file contents.
 */
export type SecurityEvent =
  | 'auth.login.success'
  | 'auth.login.failure'
  | 'auth.login.locked'
  | 'auth.logout'
  | 'auth.password.changed'
  | 'auth.password.change_failed'
  | 'auth.profile.updated'
  | 'access.denied'
  | 'input.rejected'
  | 'upload.accepted'
  | 'upload.rejected'
  | 'message.rejected'
  | 'server.error';

export type SecuritySeverity = 'info' | 'warn' | 'alert';

export interface SecurityLogEntry {
  event: SecurityEvent;
  severity?: SecuritySeverity;
  userId?: string | null;
  details?: Record<string, unknown>;
}

/** Best-effort client IP from Vercel's proxy headers. */
export async function clientIp(): Promise<string | null> {
  try {
    const h = await headers();
    const forwarded = h.get('x-forwarded-for');
    const ip = forwarded?.split(',')[0]?.trim() || h.get('x-real-ip');
    return ip ? ip.slice(0, 64) : null;
  } catch {
    return null;
  }
}

/** Masks an email so logs show which account without storing the full address. */
export function maskEmail(email: string): string {
  const [local, domain] = email.toLowerCase().split('@');
  if (!domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

export async function securityLog({
  event,
  severity = 'info',
  userId = null,
  details = {},
}: SecurityLogEntry): Promise<void> {
  const ip = await clientIp();
  const line = JSON.stringify({
    type: 'security',
    at: new Date().toISOString(),
    event,
    severity,
    userId,
    ip,
    ...details,
  });
  if (severity === 'info') console.info(line);
  else console.warn(line);

  try {
    const sb = getSupabaseServiceClient();
    if (!sb) return;
    const { error } = await sb.from('security_events').insert({
      event,
      severity,
      user_id: userId,
      ip,
      details,
    });
    if (error) console.error(JSON.stringify({ type: 'security', event: 'log.write_failed', error: error.message }));
  } catch (err) {
    console.error(JSON.stringify({ type: 'security', event: 'log.write_failed', error: String(err) }));
  }
}
