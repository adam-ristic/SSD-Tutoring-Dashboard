'use server';

import { cookies } from 'next/headers';
import { getRoleFromCookie } from '@/lib/role';
import { getProfessorAccountProfile } from '@/lib/persistence';
import type { AmeliaWorkingHours } from '@/lib/persistence/amelia';
import { fetchProviderWorkingHours, updateProviderWorkingHours } from '@/lib/persistence/amelia';

async function ensureProfessorRole(): Promise<void> {
  const store = await cookies();
  const role = getRoleFromCookie(store);
  if (role !== 'professor') {
    throw new Error('Unauthorized: professor role required');
  }
}

export type GetWorkingHoursResult =
  | { success: true; providerId: number; workingHours: AmeliaWorkingHours }
  | { success: false; error: string };

export type UpdateWorkingHoursResult =
  | { success: true; providerId: number; workingHours: AmeliaWorkingHours }
  | { success: false; error: string };

async function resolveProviderId(cotProfessorId: number): Promise<number> {
  const profile = await getProfessorAccountProfile(cotProfessorId, undefined);
  const providerId = (profile as { amelia_id?: number | null }).amelia_id;
  if (providerId == null || !Number.isInteger(providerId) || providerId <= 0) {
    throw new Error('Missing amelia_id for this professor.');
  }
  return providerId;
}

export async function getWorkingHoursAction(
  cotProfessorId: number | null
): Promise<GetWorkingHoursResult> {
  try {
    await ensureProfessorRole();
    if (cotProfessorId == null || !Number.isInteger(cotProfessorId) || cotProfessorId <= 0) {
      return { success: false, error: 'Select a professor to manage working hours.' };
    }
    const providerId = await resolveProviderId(cotProfessorId);
    const workingHours = await fetchProviderWorkingHours(providerId);
    if (!workingHours) {
      return { success: false, error: 'Failed to load working hours from Amelia.' };
    }
    return { success: true, providerId, workingHours };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load working hours';
    return { success: false, error: message };
  }
}

export async function updateWorkingHoursAction(
  cotProfessorId: number,
  workingHours: AmeliaWorkingHours
): Promise<UpdateWorkingHoursResult> {
  try {
    await ensureProfessorRole();
    if (!Number.isInteger(cotProfessorId) || cotProfessorId <= 0) {
      return { success: false, error: 'Invalid professor id.' };
    }
    const providerId = await resolveProviderId(cotProfessorId);
    const updated = await updateProviderWorkingHours(providerId, workingHours);
    if (!updated) {
      return { success: false, error: 'Failed to update working hours in Amelia.' };
    }
    return { success: true, providerId, workingHours: updated };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update working hours';
    return { success: false, error: message };
  }
}

