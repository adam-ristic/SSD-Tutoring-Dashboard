import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import { getCurrentIdentity } from '@/lib/supabase/auth-server';
import { isParticipant } from '@/lib/supabase/messages';
import { isUuid } from '@/lib/security/validate';
import { securityLog } from '@/lib/security/log';

/** How long a download link stays valid. Was 7 days (SCA-7). */
const SIGNED_URL_TTL_SECONDS = 60;

/** Types the browser may show inline; anything else is forced to download. */
const INLINE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf']);

const NO_STORE = { 'Cache-Control': 'private, no-store' };

/**
 * GET /api/messages/attachments/<message id>
 *
 * Checks that the signed-in user takes part in the message's conversation,
 * then redirects to a signed Storage URL that expires after one minute.
 * Messages only ever store the storage path, never a URL, so links cannot be
 * shared long-term or pointed at another website.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const identity = await getCurrentIdentity();
  if (!identity) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });
  if (!isUuid(id)) return NextResponse.json({ error: 'Not found' }, { status: 404, headers: NO_STORE });

  const sb = getSupabaseServiceClient();
  if (!sb) return NextResponse.json({ error: 'Unavailable' }, { status: 500, headers: NO_STORE });

  const { data: message } = await sb
    .from('messages')
    .select('conversation_id, attachment_url, attachment_name, attachment_mime')
    .eq('id', id)
    .maybeSingle();

  if (!message?.attachment_url || !(await isParticipant(message.conversation_id, identity.userId))) {
    if (message) {
      await securityLog({
        event: 'access.denied',
        severity: 'warn',
        userId: identity.userId,
        details: { route: 'attachment', messageId: id },
      });
    }
    return NextResponse.json({ error: 'Not found' }, { status: 404, headers: NO_STORE });
  }

  const inline = INLINE_TYPES.has(message.attachment_mime ?? '');
  const { data, error } = await sb.storage
    .from('chat-attachments')
    .createSignedUrl(message.attachment_url, SIGNED_URL_TTL_SECONDS, {
      download: inline ? false : message.attachment_name ?? true,
    });

  if (error || !data?.signedUrl) {
    await securityLog({
      event: 'server.error',
      severity: 'warn',
      userId: identity.userId,
      details: { route: 'attachment', messageId: id, error: error?.message ?? 'no_url' },
    });
    return NextResponse.json({ error: 'Not found' }, { status: 404, headers: NO_STORE });
  }

  return NextResponse.redirect(data.signedUrl, { status: 302, headers: NO_STORE });
}
