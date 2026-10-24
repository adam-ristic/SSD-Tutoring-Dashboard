import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { identityFromUser } from '@/lib/auth/identity';
import { HOME_PATH } from '@/lib/role';

const LOGIN_PATH = '/login';

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  // Refresh the Supabase session cookie on every request so Server Components
  // always see a valid token.
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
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

  // Redirects must carry over any refreshed session cookies.
  const redirectTo = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith('/api')) return response;

  if (pathname === LOGIN_PATH) {
    return identity ? redirectTo(HOME_PATH) : response;
  }

  if (!identity) {
    if (pathname === '/') return redirectTo(LOGIN_PATH);
    const next = encodeURIComponent(pathname + search);
    return redirectTo(`${LOGIN_PATH}?next=${next}`);
  }

  if (pathname === '/') return redirectTo(HOME_PATH);

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
