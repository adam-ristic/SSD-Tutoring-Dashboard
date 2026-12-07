import { cache } from 'react';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { identityFromUser, type AuthIdentity } from '@/lib/auth/identity';
import type { UserRole } from '@/lib/role';
import { SUPABASE_COOKIE_OPTIONS } from './cookie-options';

/**
 * Cookie-backed Supabase client for Server Components, Server Actions and
 * Route Handlers. Uses the publishable key, so it acts as the signed-in user.
 */
export async function createSupabaseAuthClient() {
  const store = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: SUPABASE_COOKIE_OPTIONS,
      cookies: {
        getAll() {
          return store.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              store.set(name, value, options)
            );
          } catch {
            // Called from a Server Component, where cookies are read-only.
            // The proxy refreshes the session, so this is safe to ignore.
          }
        },
      },
    }
  );
}

/**
 * The verified identity of the current request, or null when signed out.
 * Memoized per request so layouts, pages and actions share one lookup.
 */
export const getCurrentIdentity = cache(async (): Promise<AuthIdentity | null> => {
  const supabase = await createSupabaseAuthClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return identityFromUser(user);
});

/** Throws unless the current request is signed in with the given role. */
export async function requireRole(role: UserRole): Promise<AuthIdentity> {
  const identity = await getCurrentIdentity();
  if (!identity) throw new Error('Unauthorized: please sign in');
  if (identity.role !== role) throw new Error(`Unauthorized: ${role} role required`);
  return identity;
}
