'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDevIdentity } from '@/lib/devIdentity';
import {
  getPackagesAction,
  createPackagePurchaseAction,
} from '../actions';
import { HiOutlineArrowLeft, HiOutlineCalendar } from 'react-icons/hi2';
import { cn } from '@/lib/utils';
import type { CotPackageRow } from '@/lib/persistence/cot';

export default function PurchasePackagePage() {
  const router = useRouter();
  const { customerIdOverride, isHydrated } = useDevIdentity();
  const [packages, setPackages] = useState<CotPackageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPackageId, setSelectedPackageId] = useState<number | ''>('');
  const [notify, setNotify] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getPackagesAction().then((res) => {
      if (cancelled) return;
      if (res.success) {
        setPackages(res.packages);
        if (res.packages.length > 0 && selectedPackageId === '') {
          setSelectedPackageId(res.packages[0].amelia_package_id);
        }
      } else {
        setError(res.error);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const customerId = customerIdOverride ?? undefined;
  const canSubmit =
    isHydrated &&
    Number.isFinite(customerId) &&
    (customerId ?? 0) > 0 &&
    selectedPackageId !== '' &&
    Number.isFinite(selectedPackageId) &&
    selectedPackageId > 0 &&
    !submitting;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    if (!canSubmit) {
      if (!customerId) {
        setSubmitError('Please sign in or select a customer to purchase.');
      }
      return;
    }
    setSubmitting(true);
    const result = await createPackagePurchaseAction(
      selectedPackageId as number,
      customerId!,
      notify
    );
    if (result.success) {
      router.push('/student/packages');
      return;
    }
    setSubmitError(result.error);
    setSubmitting(false);
  }

  const visiblePackages = packages;

  return (
    <main className="p-6">
      <Link
        href="/student/packages"
        className="mb-6 inline-flex items-center gap-2 rounded-md text-secondary hover:text-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50"
      >
        <HiOutlineArrowLeft className="h-5 w-5" aria-hidden />
        Back to packages
      </Link>
      <h1 className="text-xl font-semibold text-letters">Purchase a package</h1>
      <p className="mt-2 text-letters/80">
        Choose a package and confirm to add it to your account.
      </p>

      {!customerId && isHydrated && (
        <p className="mt-4 text-sm text-amber-600 dark:text-amber-400">
          Select a customer in the header (dev) or sign in to purchase.
        </p>
      )}

      {loading && <p className="mt-4 text-sm text-letters/70">Loading packages…</p>}

      {error && (
        <p className="mt-4 text-sm text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && visiblePackages.length === 0 && (
        <p className="mt-4 text-sm text-letters/70">No packages available.</p>
      )}

      {!loading && !error && visiblePackages.length > 0 && (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <span className="mb-2 block text-sm font-medium text-letters">
              Choose a package
            </span>
            <ul
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              role="list"
            >
              {visiblePackages.map((pkg) => {
                const selected = selectedPackageId === pkg.amelia_package_id;
                return (
                  <li key={pkg.amelia_package_id}>
                    <button
                      type="button"
                      onClick={() => setSelectedPackageId(pkg.amelia_package_id)}
                      className={cn(
                        'w-full rounded-lg border p-4 text-left transition-all',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50',
                        selected
                          ? 'border-secondary bg-secondary/15 text-letters ring-2 ring-secondary/40'
                          : 'border-secondary/20 bg-cards hover:border-secondary/40 text-letters'
                      )}
                      aria-pressed={selected}
                    >
                      <span className="block font-medium text-letters">
                        {pkg.level} package
                      </span>
                      <span className="mt-1 flex items-center gap-1.5 text-sm text-letters/70">
                        <HiOutlineCalendar className="h-4 w-4 shrink-0" aria-hidden />
                        Includes {pkg.hours} hours
                      </span>
                      <span className="mt-2 block text-lg font-semibold text-secondary">
                        ${Number(pkg.price).toFixed(2)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="notify"
              type="checkbox"
              checked={notify}
              onChange={(e) => setNotify(e.target.checked)}
              className="h-4 w-4 rounded border-secondary/30 text-secondary focus:ring-secondary/50"
            />
            <label htmlFor="notify" className="text-sm text-letters">
              Send me a confirmation email
            </label>
          </div>
          {submitError && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              {submitError}
            </p>
          )}
          <button
            type="submit"
            disabled={!canSubmit}
            className="rounded-lg bg-secondary px-4 py-2 font-medium text-cards hover:bg-secondary/90 disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50"
          >
            {submitting ? 'Purchasing…' : 'Purchase package'}
          </button>
        </form>
      )}
    </main>
  );
}
