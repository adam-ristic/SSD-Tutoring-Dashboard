'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import BookingFlow from '@/components/book-session/BookingFlow';
import type { Professor } from '@/lib/book-session/types';

interface BookPageClientProps {
  professor: Professor;
  courseName: string;
  subjectSlug: string;
  courseSlug: string;
  professorId: string;
}

export default function BookPageClient({
  professor,
  courseName,
  subjectSlug,
  courseSlug,
  professorId,
}: BookPageClientProps) {
  const router = useRouter();
  const professorName = `${professor.firstName} ${professor.lastName}`;

  const handleSuccess = () => {
    router.push('/student/my-sessions');
  };

  return (
    <main className="p-6">
      <Link
        href={`/student/book-session/${subjectSlug}/${courseSlug}/${professorId}`}
        className="mb-6 inline-block text-sm text-secondary hover:underline"
      >
        ← Back to {professorName}
      </Link>
      <h1 className="mb-2 text-xl font-semibold text-letters">
        Book a session with {professorName}
      </h1>
      <p className="mb-8 text-letters/80">
        {courseName} — Select date, time, and complete your information
      </p>
      <BookingFlow
        subjectSlug={subjectSlug}
        courseSlug={courseSlug}
        professorId={professorId}
        onSuccess={handleSuccess}
      />
    </main>
  );
}
