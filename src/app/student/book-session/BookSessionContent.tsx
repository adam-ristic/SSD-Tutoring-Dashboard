'use client';

import Link from 'next/link';
import { useMyCourses } from '@/hooks/useMyCourses';
import { HiOutlineAcademicCap, HiOutlinePlusCircle } from 'react-icons/hi2';
import { cn } from '@/lib/utils';
import { useDevIdentity } from '@/lib/devIdentity';
import { useEffect, useState } from 'react';
import { getStudentPackageHoursAction } from './actions';

export default function BookSessionContent() {
  const { selectedCourses } = useMyCourses();
  const { customerIdOverride, isHydrated } = useDevIdentity();
  const [packageHours, setPackageHours] = useState<number | null>(null);
  const [packageHoursLoading, setPackageHoursLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!isHydrated) return;
      if (customerIdOverride == null) {
        setPackageHours(null);
        return;
      }
      setPackageHoursLoading(true);
      const res = await getStudentPackageHoursAction(customerIdOverride);
      if (cancelled) return;
      if (res.success) setPackageHours(res.total_remaining_hours);
      else setPackageHours(0);
      setPackageHoursLoading(false);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [customerIdOverride, isHydrated]);

  return (
    <main className="p-6">
      <h1 className="text-xl font-semibold text-letters">Book a session</h1>
      <p className="mt-2 text-letters/80 mb-6">
        Choose a course to find available professors, or add more courses.
      </p>

      <section className="mb-8">
        <div className="rounded-xl border border-secondary/20 bg-cards p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-letters">Available package hours</h2>
              <p className="mt-1 text-sm text-letters/70">
                When you opt in during booking, 1 hour will be consumed.
              </p>
            </div>
            <div className="rounded-lg bg-secondary/15 px-3 py-2 text-center">
              <div className="text-xs font-medium text-secondary/80">Balance</div>
              <div className="text-lg font-semibold text-secondary">
                {packageHoursLoading ? '—' : packageHours == null ? '—' : `${packageHours}h`}
              </div>
            </div>
          </div>

          {packageHours != null && packageHours === 0 && (
            <div className="mt-4">
              <Link
                href="/student/packages/purchase"
                className="inline-flex items-center gap-2 rounded-lg bg-secondary px-4 py-2 text-sm font-medium text-cards hover:bg-secondary/90"
              >
                Buy package hours
              </Link>
            </div>
          )}
        </div>
      </section>

      <section className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-medium text-letters">My courses</h2>
          <Link
            href="/student/book-session/select-courses"
            className="inline-flex items-center gap-2 rounded-lg border border-secondary/30 bg-cards px-4 py-2 text-sm font-medium text-secondary hover:bg-secondary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50"
          >
            <HiOutlinePlusCircle className="size-5" aria-hidden />
            Add or remove courses
          </Link>
        </div>
        {selectedCourses.length === 0 ? (
          <div className="rounded-xl border border-dashed border-secondary/30 bg-cards/50 p-8 text-center">
            <HiOutlineAcademicCap className="mx-auto size-12 text-letters/40" aria-hidden />
            <p className="mt-3 text-letters/80">You haven&apos;t added any courses yet.</p>
            <Link
              href="/student/book-session/select-courses"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-secondary px-4 py-2 text-sm font-medium text-cards hover:bg-secondary/90"
            >
              <HiOutlinePlusCircle className="size-5" aria-hidden />
              Select courses
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {selectedCourses.map((course) => (
              <Link
                key={`${course.subjectSlug}-${course.courseSlug}`}
                href={`/student/book-session/${course.subjectSlug}/${course.courseSlug}`}
                className={cn(
                  'block rounded-lg border border-secondary/20 bg-cards p-6 shadow-sm transition-all',
                  'hover:border-secondary/40 hover:shadow-md',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50'
                )}
                aria-label={`View professors for ${course.name ?? course.courseSlug}`}
              >
                <h3 className="text-lg font-semibold text-letters">
                  {course.name ?? course.courseSlug}
                </h3>
                {course.courseCode && (
                  <p className="mt-1 text-sm text-letters/70">{course.courseCode}</p>
                )}
                <p className="mt-2 text-sm text-letters/80">
                  Find a tutor for this course
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
