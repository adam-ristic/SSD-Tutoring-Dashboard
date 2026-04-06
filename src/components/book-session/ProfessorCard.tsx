import Link from 'next/link';
import Image from 'next/image';
import { HiStar } from 'react-icons/hi2';
import { cn } from '@/lib/utils';
import type { Professor } from '@/lib/book-session/types';

export interface ProfessorCardProps {
  professor: Professor;
  /** Subject slug for URL (e.g. mathematics). When absent, uses courseSlug for legacy routes. */
  subjectSlug?: string;
  /** Course slug for URL (e.g. MHF4U or mathematics for legacy). */
  courseSlug: string;
  className?: string;
}

const PLACEHOLDER_AVATAR =
  'https://api.dicebear.com/7.x/avataaars/svg?seed=placeholder';

export default function ProfessorCard({
  professor,
  subjectSlug,
  courseSlug,
  className,
}: ProfessorCardProps) {
  const href =
    subjectSlug != null
      ? `/student/book-session/${subjectSlug}/${courseSlug}/${professor.id}`
      : `/student/book-session/courses/${courseSlug}/${professor.id}`;
  const fullName = `${professor.firstName} ${professor.lastName}`;
  const avatarSrc = professor.avatar ?? PLACEHOLDER_AVATAR;

  return (
    <Link
      href={href}
      className={cn(
        'group block overflow-hidden rounded-xl border border-secondary/20 bg-cards shadow-sm transition-all hover:shadow-md hover:border-secondary/40',
        className
      )}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-secondary/5">
        <Image
          src={avatarSrc}
          alt={fullName}
          fill
          className="object-cover transition-transform group-hover:scale-105"
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
        />
        <div
          className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent"
          aria-hidden
        />
        <div className="absolute bottom-0 left-0 right-0 p-3">
          <div className="font-bold text-white text-lg leading-tight">
            {fullName}
          </div>
        </div>
      </div>
      <div className="p-4">
        <div className="mb-2 flex items-center gap-2 text-sm text-letters/70">
          <HiStar className="h-4 w-4 shrink-0 fill-quaternary text-quaternary" aria-hidden />
          <span>
            {professor.rating ?? '—'}
            {professor.reviewCount != null && professor.reviewCount > 0 && (
              <> ({professor.reviewCount} reviews)</>
            )}
          </span>
        </div>
        <p className="line-clamp-2 text-sm text-letters/80 leading-relaxed">
          {professor.description || 'No description'}
        </p>
        <div className="mt-3 font-semibold text-letters">
          {professor.price ?? '—'}
        </div>
      </div>
    </Link>
  );
}
