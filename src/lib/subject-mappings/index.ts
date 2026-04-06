import { loadAllCoursesCached } from './loader';
import type { Course, SelectedCourse } from './types';

export type { Course, SelectedCourse, SubjectSlug } from './types';
export { SUBJECT_SLUGS } from './types';
export { CSV_FILE_TO_SUBJECT } from './constants';

/**
 * All courses from all subject CSVs. Cached (React cache).
 */
export async function getAllCourses(): Promise<Course[]> {
  return loadAllCoursesCached();
}

/**
 * Courses for one subject.
 */
export async function getCoursesBySubject(subjectSlug: string): Promise<Course[]> {
  const all = await loadAllCoursesCached();
  return all.filter((c) => c.subjectSlug === subjectSlug);
}

/**
 * Single course by subject + course slug. Sync version for use with preloaded list.
 */
export function getCourseBySubjectAndSlug(
  courses: Course[],
  subjectSlug: string,
  courseSlug: string
): Course | undefined {
  return courses.find(
    (c) => c.subjectSlug === subjectSlug && c.courseSlug === courseSlug
  );
}

/**
 * Async version: resolve course from full catalog.
 */
export async function getCourseBySubjectAndSlugAsync(
  subjectSlug: string,
  courseSlug: string
): Promise<Course | undefined> {
  const all = await loadAllCoursesCached();
  return getCourseBySubjectAndSlug(all, subjectSlug, courseSlug);
}
