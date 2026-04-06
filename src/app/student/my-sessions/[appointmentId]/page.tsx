import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fetchCotBookingByAmeliaBookingId } from '@/lib/persistence';
import { getAllCourses } from '@/lib/subject-mappings';

function safeParseProfessorNotes(raw: string | null): {
  summary?: string;
  topics?: string[];
  improvements?: string[];
  strengths?: string[];
} | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as Record<string, unknown>;
    const toStringArray = (v: unknown): string[] | undefined =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0) : undefined;
    return {
      summary: typeof obj.summary === 'string' && obj.summary.trim() ? obj.summary.trim() : undefined,
      topics: toStringArray(obj.topics),
      improvements: toStringArray(obj.improvements),
      strengths: toStringArray(obj.strengths),
    };
  } catch {
    return null;
  }
}

export default async function SessionNotesPage({
  params,
}: {
  params: Promise<{ appointmentId: string }>;
}) {
  const { appointmentId } = await params;
  const apptId = parseInt(String(appointmentId ?? '').trim(), 10);
  if (!Number.isFinite(apptId) || apptId <= 0) {
    notFound();
  }

  // This route param is effectively the Amelia booking id we stored in `cot_bookings.amelia_booking`.
  const booking = await fetchCotBookingByAmeliaBookingId(apptId);
  if (!booking) {
    notFound();
  }

  const professorNotes = safeParseProfessorNotes(booking.professor_notes ?? null);

  // Map stored `course_code` back to the human-friendly course name/code from CSV.
  const courses = await getAllCourses();
  const bookingCourseCodeRaw = booking.course_code ?? '';
  const bookingCourseCode = bookingCourseCodeRaw.trim();
  const bookingCourseCodeNormalized = bookingCourseCode.toLowerCase();
  const matchedCourse =
    courses.find((c) => c.courseSlug === bookingCourseCode) ??
    courses.find(
      (c) =>
        typeof c.courseCode === 'string' &&
        c.courseCode.trim().toLowerCase() === bookingCourseCodeNormalized
    );
  const courseNameForUi = matchedCourse?.name ?? (bookingCourseCode ? bookingCourseCode : '—');
  const courseCodeForUi = matchedCourse?.courseCode ?? undefined;

  return (
    <main className="p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/student/my-sessions"
          className="text-sm text-secondary hover:underline"
        >
          ← Back to My Sessions
        </Link>
        <div className="text-xs text-letters/60">
          Appointment #{apptId} · Booking #{booking.amelia_booking}
        </div>
      </div>

      <div className="rounded-xl border border-secondary/20 bg-cards p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-letters">Session notes</h1>
        <p className="mt-1 text-sm text-letters/70">
          This includes your notes and the professor’s notes for this session.
        </p>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <section className="rounded-lg border border-secondary/20 bg-background p-4">
            <h2 className="text-sm font-semibold text-letters">Student notes</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm text-letters/80">
              {booking.notes?.trim() ? booking.notes : 'No notes yet.'}
            </p>
          </section>

          <section className="rounded-lg border border-secondary/20 bg-background p-4">
            <h2 className="text-sm font-semibold text-letters">Professor notes</h2>
            {professorNotes?.summary || professorNotes?.topics?.length || professorNotes?.improvements?.length || professorNotes?.strengths?.length ? (
              <div className="mt-3 space-y-4 text-sm text-letters/80">
                {professorNotes.summary && (
                  <div>
                    <div className="text-xs font-medium uppercase tracking-wide text-letters/60">
                      Summary
                    </div>
                    <p className="mt-1 whitespace-pre-wrap">{professorNotes.summary}</p>
                  </div>
                )}
                {professorNotes.topics && professorNotes.topics.length > 0 && (
                  <div>
                    <div className="text-xs font-medium uppercase tracking-wide text-letters/60">
                      Topics
                    </div>
                    <ul className="mt-1 list-disc pl-5">
                      {professorNotes.topics.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {professorNotes.strengths && professorNotes.strengths.length > 0 && (
                  <div>
                    <div className="text-xs font-medium uppercase tracking-wide text-letters/60">
                      Strengths
                    </div>
                    <ul className="mt-1 list-disc pl-5">
                      {professorNotes.strengths.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {professorNotes.improvements && professorNotes.improvements.length > 0 && (
                  <div>
                    <div className="text-xs font-medium uppercase tracking-wide text-letters/60">
                      Improvements
                    </div>
                    <ul className="mt-1 list-disc pl-5">
                      {professorNotes.improvements.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-2 whitespace-pre-wrap text-sm text-letters/80">
                {booking.professor_notes?.trim()
                  ? booking.professor_notes
                  : 'No professor notes yet.'}
              </p>
            )}
          </section>
        </div>

        <div className="mt-6 grid gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-secondary/20 bg-background p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-letters/60">
              Course
            </div>
            <div className="mt-1 text-sm text-letters">{courseNameForUi}</div>
            {courseCodeForUi && (
              <div className="mt-1 text-sm text-letters/70">{courseCodeForUi}</div>
            )}
          </div>
          <div className="rounded-lg border border-secondary/20 bg-background p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-letters/60">
              Professor (wp_id)
            </div>
            <div className="mt-1 text-sm text-letters">
              {booking.professor_id ?? '—'}
            </div>
          </div>
          <div className="rounded-lg border border-secondary/20 bg-background p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-letters/60">
              Paid with tokens
            </div>
            <div className="mt-1 text-sm text-letters">
              {booking.is_paid_with_tokens === 1
                ? 'Yes'
                : booking.is_paid_with_tokens === 0
                  ? 'No'
                  : '—'}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

