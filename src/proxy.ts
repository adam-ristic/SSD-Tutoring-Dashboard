import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { identityFromUser } from '@/lib/auth/identity';
import { HOME_PATH } from '@/lib/role';
import { SUPABASE_COOKIE_OPTIONS } from '@/lib/supabase/cookie-options';

const LOGIN_PATH = '/login';

const isDev = process.env.NODE_ENV === 'development';

/** Origin of the Supabase project, e.g. https://xxxx.supabase.co */
function supabaseOrigins(): { https: string; wss: string } {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
    const ws = url.protocol === 'http:' ? 'ws:' : 'wss:';
    return { https: url.origin, wss: `${ws}//${url.host}` };
  } catch {
    return { https: '', wss: '' };
  }
}

/**
 * Content Security Policy with a fresh nonce per request. Next.js reads the
 * nonce from this header and adds it to its own <script> tags, so only
 * scripts we serve can run: an injected <script> or inline event handler is
 * blocked even if some output escaping were ever missed.
 */
function buildCsp(nonce: string): string {
  const sb = supabaseOrigins();
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' 'unsafe-inline' https://use.typekit.net https://p.typekit.net`,
    `img-src 'self' blob: data: https://cdn.shopify.com https://p.typekit.net ${sb.https}`,
    `font-src 'self' data: https://use.typekit.net`,
    `connect-src 'self' ${sb.https} ${sb.wss}${isDev ? ' ws:' : ''}`,
    `media-src 'self' ${sb.https}`,
    `frame-src 'none'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    // Only when the backend is HTTPS too (always in production); a local
    // staging stack on http://127.0.0.1 would otherwise be blocked.
    ...(!isDev && sb.https.startsWith('https:') ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

export async function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce);

  // Rebuilt whenever Supabase refreshes the session cookies, so the request
  // headers always carry both the current cookies and the CSP nonce.
  const nextResponse = () => {
    const headers = new Headers(request.headers);
    headers.set('x-nonce', nonce);
    headers.set('Content-Security-Policy', csp);
    return NextResponse.next({ request: { headers } });
  };

  let response = nextResponse();

  // Refresh the Supabase session cookie on every request so Server Components
  // always see a valid token.
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: SUPABASE_COOKIE_OPTIONS,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = nextResponse();
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const identity = identityFromUser(user);

  const withSecurityHeaders = <T extends NextResponse>(res: T): T => {
    res.headers.set('Content-Security-Policy', csp);
    return res;
  };

  // Redirects must carry over any refreshed session cookies.
  const redirectTo = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return withSecurityHeaders(redirect);
  };

  const { pathname, search } = request.nextUrl;

  // One shared gate for every API route (SCA-10): a route added later cannot
  // forget the authentication check. Routes still check participation etc.
  if (pathname.startsWith('/api')) {
    if (!identity) {
      return withSecurityHeaders(
        NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
      );
    }
    return withSecurityHeaders(response);
  }

  if (pathname === LOGIN_PATH) {
    return identity ? redirectTo(HOME_PATH) : withSecurityHeaders(response);
  }

  if (!identity) {
    if (pathname === '/') return redirectTo(LOGIN_PATH);
    const next = encodeURIComponent(pathname + search);
    return redirectTo(`${LOGIN_PATH}?next=${next}`);
  }

  if (pathname === '/') return redirectTo(HOME_PATH);

  return withSecurityHeaders(response);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
