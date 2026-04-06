'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface TokenState {
  token: string | null;
  loading: boolean;
  error: string | null;
}

/**
 * Fetches a Supabase JWT for the current user from /api/messages/token.
 * Auto-refreshes the token 5 minutes before it expires.
 */
export function useSupabaseToken(wpId: number | null) {
  const [state, setState] = useState<TokenState>({
    token: null,
    loading: true,
    error: null,
  });

  const expiresAtRef = useRef<number | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchToken = useCallback(async () => {
    if (!wpId || wpId <= 0) {
      setState({ token: null, loading: false, error: 'No user ID' });
      return;
    }

    setState((prev) => ({ ...prev, loading: true, error: null }));

    try {
      const res = await fetch(`/api/messages/token?wp_id=${wpId}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
      }

      const { token, expiresAt } = (await res.json()) as {
        token: string;
        expiresAt: number;
      };

      expiresAtRef.current = expiresAt;
      setState({ token, loading: false, error: null });

      // Schedule refresh 5 minutes before expiry
      const nowSec = Math.floor(Date.now() / 1000);
      const refreshInMs = Math.max((expiresAt - nowSec - 300) * 1000, 5000);

      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        fetchToken();
      }, refreshInMs);
    } catch (err) {
      setState({
        token: null,
        loading: false,
        error: err instanceof Error ? err.message : 'Token fetch failed',
      });
    }
  }, [wpId]);

  useEffect(() => {
    fetchToken();
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, [fetchToken]);

  return state;
}
