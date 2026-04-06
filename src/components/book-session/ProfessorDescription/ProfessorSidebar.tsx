import Link from 'next/link';
import Image from 'next/image';
import { HiStar } from 'react-icons/hi2';
import Button from '@/components/Button';
import type { Professor } from '@/lib/book-session/types';

export interface ProfessorSidebarProps {
  professor: Professor;
  courseSlug: string;
  courseLabel: string;
  /** When set, use new URL pattern (subject/course). */
  subjectSlug?: string;
  className?: string;
}

export default function ProfessorSidebar({
  professor,
  courseSlug,
  subjectSlug,
  courseLabel,
  className
}: ProfessorSidebarProps) {
  const fullName = `${professor.firstName} ${professor.lastName}`;
  const bookHref =
    subjectSlug != null
      ? `/student/book-session/${subjectSlug}/${courseSlug}/${professor.id}/book`
      : `/student/book-session/courses/${courseSlug}/${professor.id}/book`;

  return (
    <aside className={`shrink-0 ${className}`}>
      <div className="rounded-xl border border-secondary/20 bg-cards p-6 shadow-md">
        <div className="flex flex-col items-center text-center">
          <div className="relative size-24 overflow-hidden rounded-full bg-secondary/10">
            {professor.avatar ? (
              <Image
                src={professor.avatar}
                alt={fullName}
                fill
                className="object-cover"
                sizes="96px"
              />
            ) : (
              <span className="flex size-full items-center justify-center text-2xl font-semibold text-secondary">
                {professor.firstName[0]}
                {professor.lastName[0]}
              </span>
            )}
          </div>
          <h2 className="mt-4 text-xl font-bold text-letters">{fullName}</h2>
          {professor.rating != null && (
            <div className="mt-2 flex items-center justify-center gap-1.5 text-letters/80">
              <HiStar className="size-5 shrink-0 text-quaternary" aria-hidden />
              <span>
                {professor.rating}
                {professor.reviewCount != null && professor.reviewCount > 0
                  ? ` (${professor.reviewCount} reviews)`
                  : ''}
              </span>
            </div>
          )}
          <div className="mt-4 w-full space-y-2 border-t border-secondary/20 pt-4">
            {professor.email && (
              <div className="flex justify-between text-sm">
                <span className="text-letters/80">Email</span>
                <a
                  href={`mailto:${professor.email}`}
                  className="font-medium text-secondary hover:underline truncate max-w-[180px]"
                >
                  {professor.email}
                </a>
              </div>
            )}
            {professor.price != null && (
              <div className="flex justify-between text-sm">
                <span className="text-letters/80">Rate</span>
                <span className="font-medium text-letters">{professor.price}</span>
              </div>
            )}
            {professor.studentCount != null && (
              <div className="flex justify-between text-sm">
                <span className="text-letters/80">Students</span>
                <span className="font-medium text-letters">
                  {professor.studentCount}
                </span>
              </div>
            )}
          </div>
          <Link href={bookHref} className="mt-6 block w-full">
            <Button variant="primary" size="lg" fullWidth>
              Schedule Appointment
            </Button>
          </Link>
        </div>
      </div>
    </aside>
  );
}
