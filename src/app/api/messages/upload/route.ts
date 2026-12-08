import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import { getCurrentIdentity } from '@/lib/supabase/auth-server';
import { isParticipant } from '@/lib/supabase/messages';
import { isUuid } from '@/lib/security/validate';
import { ALLOWED_TYPES, detectMimeType, extensionOf } from '@/lib/security/file-signature';
import { securityLog } from '@/lib/security/log';

const MAX_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB, same as the storage bucket limit

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * POST /api/messages/upload
 * Body: FormData with fields: file (File), conversation_id (string)
 *
 * Stores the file in the private chat-attachments bucket and returns its
 * storage path. No download link is returned: links are issued on demand,
 * for one minute, by GET /api/messages/attachments/[id] to participants only.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const identity = await getCurrentIdentity();
  if (!identity) return json({ error: 'Unauthorized' }, 401);
  const userId = identity.userId;

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > MAX_SIZE_BYTES + 64 * 1024) {
    return json({ error: 'File exceeds the 25 MB limit.' }, 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return json({ error: 'Invalid upload.' }, 400);
  }

  const file = formData.get('file');
  const conversationId = formData.get('conversation_id');

  if (!file || !(file instanceof File)) return json({ error: 'No file provided.' }, 400);
  if (!isUuid(conversationId)) return json({ error: 'Invalid conversation.' }, 400);

  if (!(await isParticipant(conversationId, userId))) {
    await securityLog({
      event: 'access.denied',
      severity: 'warn',
      userId,
      details: { route: 'upload', conversationId },
    });
    return json({ error: 'Conversation not found.' }, 404);
  }

  const reject = async (reason: string, message: string, status: number) => {
    await securityLog({
      event: 'upload.rejected',
      severity: 'warn',
      userId,
      details: { reason, declaredType: file.type.slice(0, 100), size: file.size, name: file.name.slice(0, 100) },
    });
    return json({ error: message }, status);
  };

  if (file.size === 0) return reject('empty', 'The file is empty.', 400);
  if (file.size > MAX_SIZE_BYTES) return reject('too_large', 'File exceeds the 25 MB limit.', 413);

  const bytes = new Uint8Array(await file.arrayBuffer());

  // The real type comes from the file's contents. The declared type and the
  // extension must both agree with it, so script.jpg is refused.
  const detected = detectMimeType(bytes);
  if (!detected) return reject('unknown_signature', 'This file type is not allowed.', 415);
  if (file.type && file.type !== detected) {
    return reject('type_mismatch', 'The file contents do not match its type.', 415);
  }
  if (!ALLOWED_TYPES[detected].includes(extensionOf(file.name))) {
    return reject('extension_mismatch', 'The file extension does not match its contents.', 415);
  }

  const displayName = file.name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 255) || 'file';
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100);
  const storagePath = `${conversationId}/${randomUUID()}-${safeName}`;

  const sb = getSupabaseServiceClient();
  if (!sb) {
    await securityLog({ event: 'server.error', severity: 'alert', userId, details: { route: 'upload', reason: 'no_service_client' } });
    return json({ error: 'Upload is unavailable right now.' }, 500);
  }

  const { error: uploadError } = await sb.storage.from('chat-attachments').upload(storagePath, bytes, {
    contentType: detected,
    upsert: false,
  });
  if (uploadError) {
    await securityLog({
      event: 'server.error',
      severity: 'alert',
      userId,
      details: { route: 'upload', error: uploadError.message },
    });
    return json({ error: 'The file could not be uploaded. Please try again.' }, 500);
  }

  await securityLog({
    event: 'upload.accepted',
    userId,
    details: { conversationId, type: detected, size: file.size },
  });

  return json({ path: storagePath, name: displayName, mime: detected });
}
