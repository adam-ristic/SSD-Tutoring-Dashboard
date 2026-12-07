/**
 * Options for the Supabase session cookies, shared by the browser client, the
 * server client and the proxy so every writer sets the same flags.
 *
 * - Secure: never sent over plain HTTP (localhost is exempt in browsers, so
 *   local development still works).
 * - SameSite=Lax: not sent on cross-site subrequests, which blocks CSRF.
 * - HttpOnly is NOT set: the browser Supabase client must read the session to
 *   authorise its Realtime connection. The risk (token theft via XSS) is
 *   reduced by React output escaping and the nonce-based Content Security
 *   Policy in src/proxy.ts. See the hardening report, "Status".
 */
export const SUPABASE_COOKIE_OPTIONS = {
  path: '/',
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
};
