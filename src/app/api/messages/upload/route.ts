import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import { randomUUID } from 'crypto';

const MAX_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

/**
 * POST /api/messages/upload
 * Body: FormData with fields: file (File), conversation_id (string)
 *
 * Uploads a file to Supabase Storage and returns a signed URL.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const wpIdHeader = request.headers.get('x-wp-id');
  const wpId = wpIdHeader ? parseInt(wpIdHeader, 10) : NaN;
  if (!Number.isFinite(wpId) || wpId <= 0) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 });
  }

  const file = formData.get('file');
  const conversationId = formData.get('conversation_id');

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }
  if (!conversationId || typeof conversationId !== 'string') {
    return NextResponse.json({ error: 'conversation_id is required' }, { status: 400 });
  }

  if (file.size > MAX_SIZE_BYTES) {
    return NextResponse.json({ error: 'File exceeds 25 MB limit' }, { status: 413 });
  }

  const mime = file.type;
  if (!ALLOWED_MIMES.has(mime)) {
    return NextResponse.json({ error: `File type not allowed: ${mime}` }, { status: 415 });
  }

  // Sanitize filename
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
  const storagePath = `${conversationId}/${randomUUID()}-${safeName}`;

  const sb = getSupabaseServiceClient();
  const arrayBuffer = await file.arrayBuffer();

  const { error: uploadError } = await sb.storage
    .from('chat-attachments')
    .upload(storagePath, arrayBuffer, {
      contentType: mime,
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json({ error: `Upload failed: ${uploadError.message}` }, { status: 500 });
  }

  const { data: signedData, error: signError } = await sb.storage
    .from('chat-attachments')
    .createSignedUrl(storagePath, 7 * 24 * 3600); // 7-day TTL

  if (signError || !signedData?.signedUrl) {
    return NextResponse.json({ error: 'Failed to generate download URL' }, { status: 500 });
  }

  return NextResponse.json({
    url: signedData.signedUrl,
    name: file.name,
    mime,
  });
}
