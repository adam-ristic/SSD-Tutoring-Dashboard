import Link from 'next/link';
import type { Course } from '@/config/courses';
import { cn } from '@/lib/utils';

export interface CourseCardProps {
  course: Course;
  className?: string;
}

export default function CourseCard({ course, className }: CourseCardProps) {
  const href = `/student/book-session/courses/${course.slug}`;

  return (
    <Link
      href={href}
      className={cn(
        'block rounded-lg border border-secondary/20 bg-cards p-6 shadow-sm transition-all hover:border-secondary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50',
        className
      )}
      aria-label={`View professors for ${course.label}`}
    >
      <h3 className="text-lg font-semibold text-letters">{course.label}</h3>
      <p className="mt-2 text-sm text-letters/80">
        Find a tutor for {course.label.toLowerCase()}
      </p>
    </Link>
  );
}
