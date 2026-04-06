'use client';

import { useCallback, useEffect, useState } from 'react';
import type { SelectedCourse } from '@/lib/subject-mappings';

const STORAGE_KEY = 'student_dashboard_my_courses';

function loadFromStorage(): SelectedCourse[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SelectedCourse =>
        typeof item === 'object' &&
        item != null &&
        typeof (item as SelectedCourse).subjectSlug === 'string' &&
        typeof (item as SelectedCourse).courseSlug === 'string'
    );
  } catch {
    return [];
  }
}

function saveToStorage(courses: SelectedCourse[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(courses));
  } catch {
    // ignore
  }
}

function isSameCourse(a: SelectedCourse, b: SelectedCourse): boolean {
  return a.subjectSlug === b.subjectSlug && a.courseSlug === b.courseSlug;
}

export interface UseMyCoursesReturn {
  selectedCourses: SelectedCourse[];
  addCourse: (course: SelectedCourse) => void;
  removeCourse: (course: SelectedCourse) => void;
  setSelectedCourses: (courses: SelectedCourse[]) => void;
  saveSelection: (courses: SelectedCourse[]) => void;
  isSelected: (course: SelectedCourse) => boolean;
}

export function useMyCourses(): UseMyCoursesReturn {
  const [selectedCourses, setSelectedCoursesState] = useState<SelectedCourse[]>([]);

  useEffect(() => {
    setSelectedCoursesState(loadFromStorage());
  }, []);

  const addCourse = useCallback((course: SelectedCourse) => {
    setSelectedCoursesState((prev) => {
      if (prev.some((c) => isSameCourse(c, course))) return prev;
      return [...prev, course];
    });
  }, []);

  const removeCourse = useCallback((course: SelectedCourse) => {
    setSelectedCoursesState((prev) =>
      prev.filter((c) => !isSameCourse(c, course))
    );
  }, []);

  const setSelectedCourses = useCallback((courses: SelectedCourse[]) => {
    setSelectedCoursesState(courses);
  }, []);

  const saveSelection = useCallback((courses: SelectedCourse[]) => {
    setSelectedCoursesState(courses);
    saveToStorage(courses);
  }, []);

  const isSelected = useCallback(
    (course: SelectedCourse) =>
      selectedCourses.some((c) => isSameCourse(c, course)),
    [selectedCourses]
  );

  return {
    selectedCourses,
    addCourse,
    removeCourse,
    setSelectedCourses,
    saveSelection,
    isSelected,
  };
}
