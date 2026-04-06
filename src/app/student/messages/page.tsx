import { cookies } from 'next/headers';
import MessagesClient from './MessagesClient';

/**
 * Reads the WordPress user ID from the session cookie.
 * The cookie name `wordpress_logged_in_*` contains the username, not the ID —
 * so we fall back to a dedicated `wp_user_id` cookie if available,
 * or to the dev override value stored in the request.
 *
 * In production the wp_user_id cookie should be set by the WordPress login
 * integration. During development the DevIdentity system is used client-side.
 */
function getWpUserIdFromCookies(store: Awaited<ReturnType<typeof cookies>>): number | null {
  const raw = store.get('wp_user_id')?.value;
  if (!raw) return null;
  const id = parseInt(raw, 10);
  return Number.isFinite(id) && id > 0 ? id : null;
}

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const store = await cookies();
  const wpUserId = getWpUserIdFromCookies(store);
  const params = await searchParams;
  const initialContactWpId = params.from ? parseInt(params.from, 10) : null;

  return (
    <div className="h-[calc(100vh-5rem)] overflow-hidden">
      <MessagesClient
        initialWpUserId={wpUserId}
        initialContactWpId={Number.isFinite(initialContactWpId) && initialContactWpId! > 0 ? initialContactWpId : null}
      />
    </div>
  );
}
