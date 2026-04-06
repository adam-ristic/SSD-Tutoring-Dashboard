'use client';

import { useMemo, useState, useCallback, useEffect, memo, startTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMyCourses } from '@/hooks/useMyCourses';
import type { Course } from '@/lib/subject-mappings';
import { HiOutlineArrowLeft, HiOutlineCheck } from 'react-icons/hi2';
import { cn } from '@/lib/utils';

const FILTERS_STORAGE_KEY = 'student_dashboard_select_courses_filters';

type FilterState = {
  courseCode: string;
  province: string;
  level: string;
  name: string;
};

function loadFilterPrefs(): FilterState {
  if (typeof window === 'undefined')
    return { courseCode: '', province: '', level: '', name: '' };
  try {
    const raw = window.localStorage.getItem(FILTERS_STORAGE_KEY);
    if (!raw) return { courseCode: '', province: '', level: '', name: '' };
    const parsed = JSON.parse(raw) as Partial<FilterState>;
    return {
      courseCode: parsed.courseCode ?? '',
      province: parsed.province ?? '',
      level: parsed.level ?? '',
      name: parsed.name ?? '',
    };
  } catch {
    return { courseCode: '', province: '', level: '', name: '' };
  }
}

function saveFilterPrefs(f: FilterState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(f));
  } catch {
    // ignore
  }
}

/** Memoized row so only the toggled item re-renders when selection changes. */
const CourseRow = memo(function CourseRow({
  course,
  isSelected,
  onToggle,
}: {
  course: Course;
  isSelected: boolean;
  onToggle: (course: Course) => void;
}) {
  return (
    <li style={{ contentVisibility: 'auto' as const, containIntrinsicSize: '0 80px' }}>
      <button
        type="button"
        onClick={() => onToggle(course)}
        className={cn(
          'w-full rounded-lg border p-4 text-left transition-all',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50',
          isSelected
            ? 'border-secondary bg-secondary/15 text-letters'
            : 'border-secondary/20 bg-cards hover:border-secondary/40 text-letters'
        )}
        aria-pressed={isSelected}
      >
        <span className="font-medium">{course.name}</span>
        {course.courseCode && (
          <span className="ml-2 text-sm text-letters/70">{course.courseCode}</span>
        )}
        <div className="mt-1 text-xs text-letters/60">
          {course.province} · {course.level}
        </div>
      </button>
    </li>
  );
});

export default function SelectCoursesClient({
  allCourses,
}: {
  allCourses: Course[];
}) {
  const router = useRouter();
  const { selectedCourses, saveSelection } = useMyCourses();

  const [filterState, setFilterState] = useState<FilterState>(loadFilterPrefs);
  const [pendingSelection, setPendingSelection] = useState<typeof selectedCourses>(selectedCourses);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setPendingSelection(selectedCourses);
  }, [selectedCourses]);

  /** O(1) lookup for selection state instead of O(m) .some() per row. */
  const selectedIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of pendingSelection) {
      set.add(s.id ?? `${s.subjectSlug}-${s.courseSlug}`);
    }
    return set;
  }, [pendingSelection]);

  const isPendingSelected = useCallback(
    (c: Course) =>
      selectedIdSet.has(c.id) || selectedIdSet.has(`${c.subjectSlug}-${c.courseSlug}`),
    [selectedIdSet]
  );

  const toggleCourse = useCallback((course: Course) => {
    startTransition(() => {
      setPendingSelection((prev) => {
        const match = (s: { id?: string; subjectSlug: string; courseSlug: string }) =>
          s.id != null ? s.id === course.id : s.subjectSlug === course.subjectSlug && s.courseSlug === course.courseSlug;
        const exists = prev.some(match);
        if (exists) {
          return prev.filter((s) => !match(s));
        }
        return [
          ...prev,
          {
            subjectSlug: course.subjectSlug,
            courseSlug: course.courseSlug,
            name: course.name,
            courseCode: course.courseCode,
            id: course.id,
          },
        ];
      });
    });
    setSaved(false);
  }, []);

  const handleSave = useCallback(() => {
    saveSelection(pendingSelection);
    setSaved(true);
    router.push('/student/book-session');
  }, [pendingSelection, saveSelection, router]);

  const updateFilter = useCallback(
    (key: keyof FilterState, value: string) => {
      setFilterState((prev) => {
        const next = { ...prev, [key]: value };
        saveFilterPrefs(next);
        return next;
      });
    },
    []
  );

  const provinces = useMemo(
    () => Array.from(new Set(allCourses.map((c) => c.province).filter(Boolean))).sort(),
    [allCourses]
  );
  const levels = useMemo(
    () => Array.from(new Set(allCourses.map((c) => c.level).filter(Boolean))).sort(),
    [allCourses]
  );

  const filteredCourses = useMemo(() => {
    const code = filterState.courseCode.trim();
    const province = filterState.province.trim();
    const level = filterState.level.trim();
    const name = filterState.name.trim();

    let list = allCourses;
    if (code) {
      const q = code.toLowerCase();
      list = list.filter(
        (c) =>
          c.courseSlug.toLowerCase().includes(q) ||
          (c.courseCode && c.courseCode.toLowerCase().includes(q))
      );
    }
    if (province) {
      list = list.filter((c) => c.province === province);
    }
    if (level) {
      list = list.filter((c) => c.level === level);
    }
    if (name) {
      const q = name.toLowerCase();
      list = list.filter((c) => c.name.toLowerCase().includes(q));
    }
    return list;
  }, [allCourses, filterState]);

  return (
    <main className="p-6">
      <Link
        href="/student/book-session"
        className="mb-6 inline-flex items-center gap-2 text-secondary hover:text-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50 rounded-md"
      >
        <HiOutlineArrowLeft className="h-5 w-5" aria-hidden />
        Back to book session
      </Link>
      <h1 className="text-xl font-semibold text-letters">Add or remove courses</h1>
      <p className="mt-2 text-letters/80 mb-6">
        Select courses to show on your book-session page. Selected courses appear at the top and are highlighted below.
      </p>

      {/* Filters */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-letters">Course code / slug</span>
          <input
            type="text"
            value={filterState.courseCode}
            onChange={(e) => updateFilter('courseCode', e.target.value)}
            placeholder="e.g. MHF4U"
            className="w-full rounded border border-secondary/20 bg-white py-2 px-3 text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-letters">Province</span>
          <select
            value={filterState.province}
            onChange={(e) => updateFilter('province', e.target.value)}
            className="w-full rounded border border-secondary/20 bg-white py-2 px-3 text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
          >
            <option value="">All</option>
            {provinces.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-letters">Level</span>
          <select
            value={filterState.level}
            onChange={(e) => updateFilter('level', e.target.value)}
            className="w-full rounded border border-secondary/20 bg-white py-2 px-3 text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
          >
            <option value="">All</option>
            {levels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-letters">Search by name</span>
          <input
            type="text"
            value={filterState.name}
            onChange={(e) => updateFilter('name', e.target.value)}
            placeholder="Course name"
            className="w-full rounded border border-secondary/20 bg-white py-2 px-3 text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
          />
        </label>
      </div>

      {/* My selected (at top) */}
      <section className="mb-8">
        <h2 className="text-lg font-medium text-letters mb-3">My selected courses</h2>
        {pendingSelection.length === 0 ? (
          <p className="text-sm text-letters/70">None selected. Click a course below to add it.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {pendingSelection.map((s) => (
              <li key={s.id ?? `${s.subjectSlug}-${s.courseSlug}`}>
                <button
                  type="button"
                  onClick={() => {
                    const c =
                      s.id != null
                        ? allCourses.find((x) => x.id === s.id)
                        : allCourses.find(
                            (x) => x.subjectSlug === s.subjectSlug && x.courseSlug === s.courseSlug
                          );
                    if (c) toggleCourse(c);
                  }}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-lg border-2 border-secondary bg-secondary/15 px-4 py-2 text-sm font-medium text-letters',
                    'hover:bg-secondary/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50'
                  )}
                  aria-pressed="true"
                >
                  <HiOutlineCheck className="size-4 text-secondary" aria-hidden />
                  {s.name ?? s.courseSlug}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Save button: use form so submit is handled here and does not navigate (e.g. Enter in a filter). */}
      <div className="mb-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
          className="inline-block"
        >
          <button
            type="submit"
            className="rounded-lg bg-secondary px-6 py-2 font-medium text-cards hover:bg-secondary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50"
          >
            Save selection
          </button>
          {saved && (
            <span className="ml-3 text-sm text-green-600 dark:text-green-400">Saved.</span>
          )}
        </form>
      </div>

      {/* All courses list: memoized rows + content-visibility so only toggled row re-renders. */}
      <section>
        <h2 className="text-lg font-medium text-letters mb-3">All courses ({filteredCourses.length})</h2>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCourses.map((course) => (
            <CourseRow
              key={course.id}
              course={course}
              isSelected={
                selectedIdSet.has(course.id) ||
                selectedIdSet.has(`${course.subjectSlug}-${course.courseSlug}`)
              }
              onToggle={toggleCourse}
            />
          ))}
        </ul>
      </section>
    </main>
  );
}
