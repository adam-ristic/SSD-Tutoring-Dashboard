/**
 * Returns `raw` only when it is a same-origin, in-app path that is safe to
 * redirect to after sign-in; otherwise null.
 *
 * Browsers treat a backslash like a forward slash, so `/\evil.com` becomes
 * `//evil.com` (a protocol-relative URL to another site). Rather than trying
 * to list every trick, resolve the value against a fixed dummy origin and
 * only accept it if it is still on that origin.
 */
const DUMMY_ORIGIN = 'https://app.invalid';

export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 512) return null;

  // Must be a plain absolute path: no backslashes, control characters or
  // whitespace anywhere, and not protocol-relative.
  if (!raw.startsWith('/') || raw.startsWith('//')) return null;
  if (/[\\\s\u0000-\u001f\u007f]/.test(raw)) return null;

  let url: URL;
  try {
    url = new URL(raw, DUMMY_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== DUMMY_ORIGIN) return null;
  if (url.pathname === '/login' || url.pathname.startsWith('/login/')) return null;
  if (url.pathname.startsWith('/api/')) return null;

  return url.pathname + url.search + url.hash;
}
