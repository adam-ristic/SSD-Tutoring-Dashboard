import type { User } from '@supabase/supabase-js';
import { isUserRole, type UserRole } from '@/lib/role';

/**
 * The signed-in user as the rest of the app sees them.
 *
 * The role lives in Supabase `app_metadata`, which only the service role can
 * write, so users cannot promote themselves. app_metadata: { role }
 */
export interface AuthIdentity {
  /** Supabase auth user ID; also the user's ID in profiles and messaging. */
  userId: string;
  email: string;
  displayName: string;
  role: UserRole;
}

/** Returns null when the account has no valid role assigned. */
export function identityFromUser(user: User | null): AuthIdentity | null {
  if (!user) return null;
  const role = user.app_metadata?.role;
  if (!isUserRole(role)) return null;

  const email = user.email ?? '';
  const fullName = user.user_metadata?.full_name;

  return {
    userId: user.id,
    email,
    displayName: typeof fullName === 'string' && fullName.trim() ? fullName : email,
    role,
  };
}
