'use server';

import { getProfile, updateProfile, WP_SYNC_FAILED_MESSAGE } from '@/lib/persistence';
import type { Profile } from '@/lib/persistence';
import { fetchCotStudentByWpId } from '@/lib/persistence/cot';

export type GetStudentAccountResult =
  | { success: true; profile: Profile }
  | { success: false; error: string };

export type UpdateStudentAccountResult =
  | { success: true; profile: Profile; warning?: string }
  | { success: false; error: string };

async function resolveAmeliaCustomerIdFromWp(wpUserId: number | null | undefined) {
  if (wpUserId == null || !Number.isFinite(wpUserId) || wpUserId <= 0) {
    throw new Error('Student not selected');
  }
  const student = await fetchCotStudentByWpId(wpUserId);
  if (!student || student.amelia_id == null || !Number.isFinite(student.amelia_id)) {
    throw new Error('Student record not found for this WP user');
  }
  return student.amelia_id;
}

export async function getStudentAccountAction(
  wpUserId: number | null
): Promise<GetStudentAccountResult> {
  try {
    const customerId = await resolveAmeliaCustomerIdFromWp(wpUserId ?? null);
    const profile = await getProfile(customerId);
    return { success: true, profile };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load profile';
    return { success: false, error: message };
  }
}

export async function updateStudentAccountAction(
  wpUserId: number | null,
  data: Partial<Profile>
): Promise<UpdateStudentAccountResult> {
  try {
    const customerId = await resolveAmeliaCustomerIdFromWp(wpUserId ?? null);
    const profile = await updateProfile(data, customerId);
    return { success: true, profile };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update profile';
    if (message === WP_SYNC_FAILED_MESSAGE && wpUserId != null) {
      try {
        const customerId = await resolveAmeliaCustomerIdFromWp(wpUserId);
        const profile = await getProfile(customerId);
        return { success: true, profile, warning: WP_SYNC_FAILED_MESSAGE };
      } catch {
        return { success: false, error: message };
      }
    }
    return { success: false, error: message };
  }
}

