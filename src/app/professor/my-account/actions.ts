'use server';

import { cookies } from 'next/headers';
import { getRoleFromCookie } from '@/lib/role';
import {
  getProfessorAccountProfile,
  updateProfessorAccountProfile,
  type ProfessorAccountProfile,
} from '@/lib/persistence';

export type GetProfessorAccountResult =
  | { success: true; profile: ProfessorAccountProfile }
  | { success: false; error: string };

export type UpdateProfessorAccountResult =
  | { success: true; profile: ProfessorAccountProfile }
  | { success: false; error: string };

async function ensureProfessorRole(): Promise<void> {
  const store = await cookies();
  const role = getRoleFromCookie(store);
  if (role !== 'professor') {
    throw new Error('Unauthorized: professor role required');
  }
}

export async function getProfessorAccountAction(
  cotProfessorId: number | null,
  customerId?: number
): Promise<GetProfessorAccountResult> {
  try {
    await ensureProfessorRole();
    const profile = await getProfessorAccountProfile(cotProfessorId, customerId);
    return { success: true, profile };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to load professor account';
    return { success: false, error: message };
  }
}

export async function updateProfessorAccountAction(
  cotProfessorId: number,
  data: {
    price?: number | null;
    about?: string | null;
    about_session?: string | null;
    background?: string | null;
  },
  customerId?: number
): Promise<UpdateProfessorAccountResult> {
  try {
    await ensureProfessorRole();
    const sanitized: typeof data = {};
    if (data.price !== undefined) {
      const value =
        data.price === null
          ? null
          : Number.isFinite(data.price)
          ? Math.max(0, Math.round(data.price))
          : null;
      sanitized.price = value;
    }
    if (data.about !== undefined) sanitized.about = data.about ?? null;
    if (data.about_session !== undefined)
      sanitized.about_session = data.about_session ?? null;
    if (data.background !== undefined)
      sanitized.background = data.background ?? null;

    const profile = await updateProfessorAccountProfile(
      cotProfessorId,
      sanitized,
      customerId
    );
    return { success: true, profile };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to update professor account';
    return { success: false, error: message };
  }
}

