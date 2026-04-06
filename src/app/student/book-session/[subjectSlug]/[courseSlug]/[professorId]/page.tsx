import { notFound } from 'next/navigation';
import ProfessorDescription from '@/components/book-session/ProfessorDescription';
import {
  fetchCotProfessorByAmeliaProviderId,
  getProfessorById,
} from '@/lib/persistence';
import { getCourseBySubjectAndSlugAsync } from '@/lib/subject-mappings';
import { mergeCotProfessorIntoProfessor } from '@/lib/book-session/mergeCotProfessorIntoProfessor';
import { getReviews } from '@/lib/book-session/mockData';

export default async function ProfessorPage({
  params,
  searchParams,
}: {
  params: Promise<{ subjectSlug: string; courseSlug: string; professorId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { subjectSlug, courseSlug, professorId } = await params;
  const search = await searchParams;
  const booked = search?.booked === 'true';

  const [professorBase, cotProfessor] = await Promise.all([
    getProfessorById(professorId),
    fetchCotProfessorByAmeliaProviderId(professorId),
  ]);
  if (!professorBase) notFound();
  const professor = mergeCotProfessorIntoProfessor(professorBase, cotProfessor);

  const course = await getCourseBySubjectAndSlugAsync(subjectSlug, courseSlug);
  if (!course) notFound();

  const reviews = getReviews(professorId);

  return (
    <main className="p-6">
      {booked && (
        <div className="mb-6 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-green-800 dark:text-green-200">
          Booking submitted successfully. We will confirm your session shortly.
        </div>
      )}
      <ProfessorDescription
        professor={professor}
        subjectSlug={subjectSlug}
        courseSlug={courseSlug}
        courseLabel={course.name}
        reviews={reviews}
      />
    </main>
  );
}
