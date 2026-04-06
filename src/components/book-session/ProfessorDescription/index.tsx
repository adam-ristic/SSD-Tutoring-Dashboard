import Link from 'next/link';
import { getCourseBySlug } from '@/config/courses';
import ProfessorSidebar from './ProfessorSidebar';
import AboutSection from './AboutSection';
import LessonSection from './LessonSection';
import HtmlBioSection from './HtmlBioSection';
import RecommendationsSection from './RecommendationsSection';
import type { Professor, Review } from '@/lib/book-session/types';

export interface ProfessorDescriptionProps {
  professor: Professor;
  courseSlug: string;
  reviews: Review[];
  /** When set, use new URL pattern (subject/course). */
  subjectSlug?: string;
  /** Override course label (e.g. from catalog). */
  courseLabel?: string;
}

export default function ProfessorDescription({
  professor,
  courseSlug,
  reviews,
  subjectSlug,
  courseLabel: courseLabelProp,
}: ProfessorDescriptionProps) {
  const course = subjectSlug == null ? getCourseBySlug(courseSlug) : null;
  const courseLabel =
    courseLabelProp ?? course?.label ?? courseSlug;
  const fullName = `${professor.firstName} ${professor.lastName}`;
  const backHref =
    subjectSlug != null
      ? `/student/book-session/${subjectSlug}/${courseSlug}`
      : `/student/book-session/courses/${courseSlug}`;

  return (
    <div className="flex flex-col gap-8 lg:flex-row lg:gap-12">
      <div className="min-w-0 flex-5">
        <div className="flex justify-between w-full"> 
          <Link
            href={backHref}
            className="mb-4 inline-block text-sm text-secondary hover:underline"
          >
            ← Back to professors
          </Link>
          <span className="mb-4 inline-block rounded-full bg-secondary px-3 py-1 text-sm font-medium text-cards">
            {courseLabel}
          </span>
        </div>
        
        <h1 className="mb-6 text-2xl font-bold text-letters lg:text-3xl">
          {fullName}
        </h1>
        {professor.cotAboutHtml ? (
          <HtmlBioSection title={`About ${fullName}`} html={professor.cotAboutHtml} />
        ) : (
          professor.description && (
            <AboutSection professorName={fullName} content={professor.description} />
          )
        )}
        {professor.cotAboutSessionHtml ? (
          <HtmlBioSection title="About the session" html={professor.cotAboutSessionHtml} />
        ) : (
          professor.lessonDescription && (
            <LessonSection content={professor.lessonDescription} />
          )
        )}
        {professor.cotBackgroundHtml && (
          <HtmlBioSection title="Background" html={professor.cotBackgroundHtml} />
        )}
        <RecommendationsSection reviews={reviews} />
      </div>
      <ProfessorSidebar
        professor={professor}
        courseSlug={courseSlug}
        subjectSlug={subjectSlug}
        courseLabel={courseLabel}
        className="min-w-0 flex-2"
      />
    </div>
  );
}
