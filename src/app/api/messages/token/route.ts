import { NextRequest, NextResponse } from 'next/server';
import { SignJWT } from 'jose';

/**
 * GET /api/messages/token?wp_id=123
 *
 * Issues a short-lived Supabase-compatible JWT carrying the caller's wp_id.
 * The wp_id is passed as a query param because this app does not store it in
 * a cookie — it is resolved at page-load time via the COT API.
 *
 * The token is used by the browser-side Supabase client for Realtime and
 * direct DB access (RLS policies enforce row-level access via the wp_id claim).
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const secret = process.env.SUPABASE_JWT_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 });
  }

  const wpIdParam = request.nextUrl.searchParams.get('wp_id');
  const wpId = wpIdParam ? parseInt(wpIdParam, 10) : NaN;

  if (!Number.isFinite(wpId) || wpId <= 0) {
    return NextResponse.json({ error: 'Invalid wp_id' }, { status: 400 });
  }

  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + 3600; // 1 hour

  const token = await new SignJWT({
    sub: String(wpId),       // required by Supabase Realtime
    wp_id: wpId,
    role: 'authenticated',
    iss: 'supabase',
    iat: now,
    exp: expiresAt,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .sign(new TextEncoder().encode(secret));

  return NextResponse.json({ token, expiresAt });
}
