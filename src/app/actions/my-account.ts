'use server';

import {
  getProfile,
  updateProfile,
  getNotificationPrefs,
  updateNotificationPrefs,
  changePassword,
  WP_SYNC_FAILED_MESSAGE,
} from '@/lib/persistence';
import type { Profile, NotificationPrefs } from '@/lib/persistence';

export type GetProfileResult = { success: true; profile: Profile } | { success: false; error: string };
export type GetNotificationPrefsResult =
  | { success: true; prefs: NotificationPrefs }
  | { success: false; error: string };
export type UpdateProfileResult =
  | { success: true; profile: Profile; warning?: string }
  | { success: false; error: string };
export type UpdateNotificationPrefsResult =
  | { success: true; prefs: NotificationPrefs }
  | { success: false; error: string };
export type ChangePasswordResult = { success: true } | { success: false; error: string };

export async function getProfileAction(
  customerId?: number
): Promise<GetProfileResult> {
  try {
    const profile = await getProfile(customerId);
    return { success: true, profile };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load profile';
    return { success: false, error: message };
  }
}

export async function updateProfileAction(
  data: Partial<Profile>,
  customerId?: number
): Promise<UpdateProfileResult> {
  try {
    const profile = await updateProfile(data, customerId);
    return { success: true, profile };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update profile';
    if (message === WP_SYNC_FAILED_MESSAGE && customerId != null) {
      try {
        const profile = await getProfile(customerId);
        return { success: true, profile, warning: WP_SYNC_FAILED_MESSAGE };
      } catch {
        return { success: false, error: message };
      }
    }
    return { success: false, error: message };
  }
}

export async function getNotificationPrefsAction(): Promise<GetNotificationPrefsResult> {
  try {
    const prefs = await getNotificationPrefs();
    return { success: true, prefs };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load notifications';
    return { success: false, error: message };
  }
}

export async function updateNotificationPrefsAction(
  data: Partial<NotificationPrefs>
): Promise<UpdateNotificationPrefsResult> {
  try {
    const prefs = await updateNotificationPrefs(data);
    return { success: true, prefs };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update notification';
    return { success: false, error: message };
  }
}

export async function changePasswordAction(
  currentPassword: string,
  newPassword: string
): Promise<ChangePasswordResult> {
  try {
    await changePassword(currentPassword, newPassword);
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to change password';
    return { success: false, error: message };
  }
}
