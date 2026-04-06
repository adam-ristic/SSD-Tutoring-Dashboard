export type UserRole = 'student' | 'professor';

export const USER_ROLE_COOKIE_NAME = 'user_role';

export type CookieStore = {
  get(name: string): { value: string } | undefined;
};

/**
 * Reads the user role from the request cookie store.
 * Use in Server Components: getRoleFromCookie(await cookies())
 * Use in middleware: getRoleFromCookie(request.cookies)
 */
export function getRoleFromCookie(store: CookieStore): UserRole | null {
  const value = store.get(USER_ROLE_COOKIE_NAME)?.value;
  if (value === 'student' || value === 'professor') return value;
  return null;
}
