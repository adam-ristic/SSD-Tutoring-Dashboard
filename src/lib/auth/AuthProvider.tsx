'use client';

import { createContext, useContext, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { getSupabaseAuthBrowserClient } from '@/lib/supabase/auth-browser';
import type { AuthIdentity } from './identity';

const AuthContext = createContext<AuthIdentity | null>(null);

/**
 * Exposes the server-verified identity to client components. The root layout
 * resolves it once per request; this provider only keeps the UI in sync when
 * the session changes in another tab (sign-out, expiry).
 */
export function AuthProvider({
  identity,
  children,
}: {
  identity: AuthIdentity | null;
  children: React.ReactNode;
}) {
  const router = useRouter();

  useEffect(() => {
    const supabase = getSupabaseAuthBrowserClient();
    const { data } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      const changedUser = (session?.user.id ?? null) !== (identity?.userId ?? null);
      if (event === 'SIGNED_OUT' || (event === 'SIGNED_IN' && changedUser)) {
        router.refresh();
      }
    });
    return () => data.subscription.unsubscribe();
  }, [identity?.userId, router]);

  return <AuthContext.Provider value={identity}>{children}</AuthContext.Provider>;
}

/** The signed-in user, or null on public pages such as /login. */
export function useAuth(): AuthIdentity | null {
  return useContext(AuthContext);
}

/**
 * The signed-in user on pages behind the proxy's auth gate, where a session is
 * guaranteed.
 */
export function useRequiredAuth(): AuthIdentity {
  const identity = useContext(AuthContext);
  if (!identity) throw new Error('useRequiredAuth used outside an authenticated route');
  return identity;
}
