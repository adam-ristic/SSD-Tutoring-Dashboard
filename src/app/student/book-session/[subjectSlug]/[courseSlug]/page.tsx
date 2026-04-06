import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProfessors } from '@/lib/persistence';
import { getCourseBySubjectAndSlugAsync } from '@/lib/subject-mappings';
import ProfessorCard from '@/components/book-session/ProfessorCard';
import { HiOutlineArrowLeft } from 'react-icons/hi2';

export default async function ProfessorListPage({
  params,
}: {
  params: Promise<{ subjectSlug: string; courseSlug: string }>;
}) {
  const { subjectSlug, courseSlug } = await params;
  const course = await getCourseBySubjectAndSlugAsync(subjectSlug, courseSlug);
  if (!course) notFound();

  const professors = await getProfessors(subjectSlug);

  return (
    <main className="p-6">
      <Link
        href="/student/book-session"
        className="mb-6 inline-flex items-center gap-2 text-secondary hover:text-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50 rounded-md"
      >
        <HiOutlineArrowLeft className="h-5 w-5" aria-hidden />
        Back to my courses
      </Link>
      <h1 className="text-xl font-semibold text-letters mb-2">
        {course.name} – Choose a professor
      </h1>
      <p className="text-letters/80 mb-6">
        Select a professor to view their profile and book a session.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {professors.map((professor) => (
          <ProfessorCard
            key={professor.id}
            professor={professor}
            subjectSlug={subjectSlug}
            courseSlug={courseSlug}
          />
        ))}
      </div>
    </main>
  );
}
