/**
 * Core academic courses for middle and high school.
 * Mandatory subjects only; no theatre, music, dance.
 */
export interface Course {
  slug: string;
  label: string;
}

export const CORE_COURSES: Course[] = [
  { slug: 'mathematics', label: 'Mathematics' },
  { slug: 'physics', label: 'Physics' },
  { slug: 'chemistry', label: 'Chemistry' },
  { slug: 'biology', label: 'Biology' },
  { slug: 'english', label: 'English' },
  { slug: 'history', label: 'History' },
  { slug: 'geography', label: 'Geography' },
  { slug: 'french', label: 'French' },
  { slug: 'science', label: 'Science' },
];

export function getCourseBySlug(slug: string): Course | undefined {
  return CORE_COURSES.find((c) => c.slug === slug);
}
