'use server';

import { cookies } from 'next/headers';
import type { UserRole } from '@/lib/role';
import { USER_ROLE_COOKIE_NAME } from '@/lib/role';

const COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

/**
 * Server Action: sets the user_role cookie.
 * Only runs in development; no-op in production (server will set role from auth/JWT).
 */
export async function setRoleCookie(role: UserRole): Promise<void> {
  if (process.env.NODE_ENV !== 'development') {
    return;
  }
  const store = await cookies();
  store.set(USER_ROLE_COOKIE_NAME, role, {
    path: '/',
    sameSite: 'lax',
    maxAge: COOKIE_MAX_AGE_SEC,
  });
}
