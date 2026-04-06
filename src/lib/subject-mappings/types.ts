/**
 * Course from subject-mapping CSVs. Used for catalog and selected-course display.
 * `id` is unique per row (same course code may appear in multiple rows, e.g. different provinces).
 */
export interface Course {
  id: string;
  subjectSlug: string;
  courseSlug: string;
  name: string;
  courseCode: string;
  province: string;
  level: string;
  stream: string;
  prerequisites?: string;
  notes?: string;
}

/**
 * Minimal shape for "my courses" selection (persisted in localStorage).
 * Optional `id` matches Course.id for unique rows when the same course code appears multiple times.
 */
export interface SelectedCourse {
  subjectSlug: string;
  courseSlug: string;
  name?: string;
  courseCode?: string;
  /** Unique row id from catalog; used for React keys and toggling when duplicates exist. */
  id?: string;
}

export const SUBJECT_SLUGS = [
  'mathematics',
  'english',
  'french',
  'science',
  'social-science',
] as const;
export type SubjectSlug = (typeof SUBJECT_SLUGS)[number];
