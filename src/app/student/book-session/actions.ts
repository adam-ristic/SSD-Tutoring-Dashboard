'use server';

import { fetchCotStudentPackageHours } from '@/lib/persistence';

export type GetStudentPackageHoursResult =
  | { success: true; total_remaining_hours: number }
  | { success: false; error: string };

export async function getStudentPackageHoursAction(
  wpUserId: number | undefined
): Promise<GetStudentPackageHoursResult> {
  if (!Number.isFinite(wpUserId) || (wpUserId ?? 0) <= 0) {
    return { success: true, total_remaining_hours: 0 };
  }

  try {
    const total_remaining_hours = await fetchCotStudentPackageHours(wpUserId as number);
    return { success: true, total_remaining_hours };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load package hours';
    return { success: false, error: message };
  }
}

