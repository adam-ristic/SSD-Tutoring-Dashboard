export type UserRole = 'student' | 'professor';

export const ROLE_LABEL: Record<UserRole, string> = {
  student: 'Student',
  professor: 'Professor',
};

/** Where signed-in users land. */
export const HOME_PATH = '/messages';

export function isUserRole(value: unknown): value is UserRole {
  return value === 'student' || value === 'professor';
}
