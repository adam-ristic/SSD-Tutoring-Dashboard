'use server';

import {
  fetchCotPackages,
  fetchCotStudentPackagesPurchased,
  purchaseCotPackage,
} from '@/lib/persistence';
import type {
  CotPackagePurchaseRow,
  CotPackageRow,
} from '@/lib/persistence/cot';

export type GetPackagesResult =
  | { success: true; packages: CotPackageRow[] }
  | { success: false; error: string };

export type GetMyPackagePurchasesResult =
  | { success: true; purchases: CotPackagePurchaseRow[] }
  | { success: false; error: string };

export type CreatePackagePurchaseResult =
  | { success: true }
  | { success: false; error: string };

export async function getPackagesAction(): Promise<GetPackagesResult> {
  try {
    const packages = await fetchCotPackages();
    return { success: true, packages };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load packages';
    return { success: false, error: message };
  }
}

export async function getMyPackagePurchasesAction(
  customerId?: number
): Promise<GetMyPackagePurchasesResult> {
  if (customerId == null || !Number.isFinite(customerId) || customerId <= 0) {
    return { success: true, purchases: [] };
  }
  try {
    const purchases = await fetchCotStudentPackagesPurchased(customerId);
    return { success: true, purchases };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to load your packages';
    return { success: false, error: message };
  }
}

export async function createPackagePurchaseAction(
  packageId: number,
  customerId: number,
  _notify: boolean
): Promise<CreatePackagePurchaseResult> {
  if (!Number.isFinite(packageId) || packageId <= 0) {
    return { success: false, error: 'Invalid package' };
  }
  if (!Number.isFinite(customerId) || customerId <= 0) {
    return { success: false, error: 'Please sign in to purchase a package' };
  }
  try {
    const purchased = await purchaseCotPackage(customerId, packageId);
    if (!purchased) throw new Error('Failed to purchase package');
    return { success: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to purchase package';
    return { success: false, error: message };
  }
}
