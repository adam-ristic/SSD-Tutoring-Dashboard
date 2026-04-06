'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useDevIdentity } from '@/lib/devIdentity';
import {
  getMyPackagePurchasesAction,
  type GetMyPackagePurchasesResult,
} from './actions';
import type { CotPackagePurchaseRow } from '@/lib/persistence/cot';
import { HiOutlineShoppingBag } from 'react-icons/hi2';

function formatDate(value: string): string {
  if (!value) return '—';
  try {
    const d = new Date(value);
    return Number.isFinite(d.getTime())
      ? d.toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : value;
  } catch {
    return value;
  }
}

export default function PackagesContent() {
  const { customerIdOverride, isHydrated } = useDevIdentity();
  const [result, setResult] = useState<GetMyPackagePurchasesResult | null>(null);
  const [loading, setLoading] = useState(true);

  const customerId = customerIdOverride ?? undefined;

  useEffect(() => {
    if (!isHydrated) return;
    let cancelled = false;
    setLoading(true);
    getMyPackagePurchasesAction(customerId).then((res) => {
      if (!cancelled) {
        setResult(res);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [customerId, isHydrated]);

  const purchases: CotPackagePurchaseRow[] =
    result?.success === true ? result.purchases : [];
  const error = result?.success === false ? result.error : null;

  return (
    <main className="p-6">
      <h1 className="text-xl font-semibold text-letters">My packages</h1>
      <p className="mt-2 text-letters/80">
        View your purchased packages and buy more below.
      </p>

      {!customerId && isHydrated && (
        <p className="mt-4 text-sm text-letters/70">
          Select a customer in the header (dev) or sign in to see your
          packages.
        </p>
      )}

      {loading && (
        <p className="mt-4 text-sm text-letters/70">Loading…</p>
      )}

      {error && (
        <p className="mt-4 text-sm text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && purchases.length === 0 && customerId && (
        <p className="mt-4 text-sm text-letters/70">
          You have no packages yet. Purchase one below.
        </p>
      )}

      {!loading && !error && purchases.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-medium text-letters mb-3">
            Purchased packages
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {purchases.map((p) => (
              <li
                key={`${p.amelia_package_id}-${p.student_id}`}
                className="rounded-lg border border-secondary/20 bg-cards p-4 text-letters"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="font-medium">
                      {p.level ? `${p.level} package` : `Package #${p.amelia_package_id}`}
                    </div>
                    <div className="mt-1 text-xs text-letters/60">
                      Purchased {formatDate(p.purchased)}
                    </div>
                  </div>
                  <div className="rounded bg-secondary/10 px-2 py-1 text-right text-xs font-medium text-letters/80">
                    {p.remaining_hours}h left
                  </div>
                </div>

                <div className="mt-3 text-sm text-letters/70">
                  {p.package_hours != null ? `Includes ${p.package_hours} hours` : 'Hours package'}
                </div>

                {p.price != null && p.price >= 0 && (
                  <div className="mt-1 text-sm text-letters/70">
                    ${Number(p.price).toFixed(2)}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-8">
        <Link
          href="/student/packages/purchase"
          className="inline-flex items-center gap-2 rounded-lg bg-secondary px-4 py-2 font-medium text-cards hover:bg-secondary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50"
        >
          <HiOutlineShoppingBag className="h-5 w-5" aria-hidden />
          Purchase a package
        </Link>
      </div>
    </main>
  );
}
