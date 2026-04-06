import { notFound } from 'next/navigation';
import { getProfessorById } from '@/lib/persistence';
import { getCourseBySubjectAndSlugAsync } from '@/lib/subject-mappings';
import BookPageClient from './BookPageClient';

export default async function BookPage({
  params,
}: {
  params: Promise<{
    subjectSlug: string;
    courseSlug: string;
    professorId: string;
  }>;
}) {
  const { subjectSlug, courseSlug, professorId } = await params;
  const professor = await getProfessorById(professorId);
  const course = await getCourseBySubjectAndSlugAsync(subjectSlug, courseSlug);

  if (!professor || !course) notFound();

  return (
    <BookPageClient
      professor={professor}
      courseName={course.name}
      subjectSlug={subjectSlug}
      courseSlug={courseSlug}
      professorId={professorId}
    />
  );
}
