const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for a canonical UUID string. Use on every ID that comes from the browser. */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** Longest message body accepted, in characters. Mirrors the database CHECK constraint. */
export const MAX_MESSAGE_LENGTH = 4000;

/** Most messages returned by one history request. */
export const MAX_MESSAGE_PAGE = 100;

/**
 * Storage path of a chat attachment: `<conversation id>/<uuid>-<safe name>`.
 * Mirrors the database CHECK constraint on messages.attachment_url.
 */
export function isAttachmentPathFor(conversationId: string, path: unknown): path is string {
  if (typeof path !== 'string') return false;
  const prefix = `${conversationId}/`;
  if (!path.startsWith(prefix)) return false;
  return /^[0-9a-f-]{36}-[A-Za-z0-9._-]{1,100}$/.test(path.slice(prefix.length));
}
