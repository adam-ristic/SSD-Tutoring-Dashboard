/**
 * WordPress REST API client for the persistence layer.
 * Server-side only. Uses WP_ENDPOINT, WP_API_USER, WP_API_PASSWORD from env.
 * Auth: Application Passwords with Basic auth (Base64(WP_API_USER:WP_API_PASSWORD)).
 */

const WP_REST_PATH = '/wp-json/wp/v2';

function unwrapEnv(value: string): string {
  const s = String(value ?? '').trim();
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    return s.slice(1, -1).trim();
  }
  return s;
}

export function getWpRestConfig(): {
  baseUrl: string;
  authHeader: string;
} {
  const wpEndpoint = unwrapEnv(process.env.WP_ENDPOINT ?? '').replace(
    /\/$/,
    ''
  );
  const user = unwrapEnv(process.env.WP_API_USER ?? '');
  const password = unwrapEnv(process.env.WP_API_PASSWORD ?? '');
  const baseUrl =
    wpEndpoint && user && password
      ? `${wpEndpoint}${WP_REST_PATH}`
      : '';
  const credentials = user && password ? `${user}:${password}` : '';
  const authHeader =
    credentials ? `Basic ${Buffer.from(credentials, 'utf8').toString('base64')}` : '';
  return { baseUrl, authHeader };
}

export interface WpUser {
  id: number;
  name?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  avatar_urls?: Record<string, string>;
  [key: string]: unknown;
}

function isAbsoluteUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/**
 * Fetch a WordPress user by ID (GET /wp/v2/users/:id).
 * Uses context=edit so first_name, last_name, email are present.
 * Returns null if config missing, fetch fails, or user not found.
 */
export async function getWpUser(userId: number): Promise<WpUser | null> {
  const { baseUrl, authHeader } = getWpRestConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;

  const url = `${baseUrl}/users/${userId}?context=edit`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });

  if (res.status === 401) {
    throw new Error('WordPress API: unauthorized (check WP_API_USER / WP_API_PASSWORD)');
  }
  if (res.status === 403) {
    throw new Error('WordPress API: forbidden');
  }
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `WordPress API user fetch failed (${res.status}): ${text.slice(0, 200)}`
    );
  }

  const text = await res.text();
  try {
    const data = text ? (JSON.parse(text) as WpUser) : null;
    return data && typeof data.id === 'number' ? data : null;
  } catch {
    throw new Error(`WordPress API returned invalid JSON: ${text.slice(0, 100)}`);
  }
}

export interface WpUserUpdate {
  first_name?: string;
  last_name?: string;
  email?: string;
}

/**
 * Update a WordPress user (POST /wp/v2/users/:id).
 * Sends only the provided fields. Returns updated user or null on failure.
 */
export async function updateWpUser(
  userId: number,
  data: WpUserUpdate
): Promise<WpUser | null> {
  const { baseUrl, authHeader } = getWpRestConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;

  const body: Record<string, string> = {};
  if (data.first_name !== undefined) body.first_name = data.first_name;
  if (data.last_name !== undefined) body.last_name = data.last_name;
  if (data.email !== undefined) body.email = data.email;
  if (Object.keys(body).length === 0) {
    return getWpUser(userId);
  }

  const url = `${baseUrl}/users/${userId}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  if (res.status === 401) {
    throw new Error('WordPress API: unauthorized (check WP_API_USER / WP_API_PASSWORD)');
  }
  if (res.status === 403) {
    throw new Error('WordPress API: forbidden');
  }
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `WordPress API user update failed (${res.status}): ${text.slice(0, 200)}`
    );
  }

  const text = await res.text();
  try {
    const responseData = text ? (JSON.parse(text) as WpUser) : null;
    return responseData && typeof responseData.id === 'number' ? responseData : null;
  } catch {
    throw new Error(`WordPress API returned invalid JSON: ${text.slice(0, 100)}`);
  }
}
