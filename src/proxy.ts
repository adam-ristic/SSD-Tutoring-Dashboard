import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getRoleFromCookie } from '@/lib/role';

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (!pathname.startsWith('/student') && !pathname.startsWith('/professor')) {
    return NextResponse.next();
  }

  const role = getRoleFromCookie(request.cookies);

  if (pathname.startsWith('/student') && role === 'professor') {
    return NextResponse.redirect(new URL('/professor', request.url));
  }

  if (pathname.startsWith('/professor') && role === 'student') {
    return NextResponse.redirect(new URL('/student', request.url));
  }

  if (pathname === '/student') {
    return NextResponse.redirect(new URL('/student/book-session', request.url));
  }
  if (pathname === '/professor') {
    return NextResponse.redirect(
      new URL('/professor/working-hours', request.url)
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/student/:path*', '/professor/:path*'],
};
