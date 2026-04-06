export interface Course {
  slug: string;
  label: string;
}

export interface Professor {
  /** Amelia provider id (unique identifier from GET /users/providers) */
  id: string;
  firstName: string;
  lastName: string;
  avatar: string | null;
  description: string | null;
  /** From Amelia */
  email?: string;
  /** From Amelia (phone or countryPhoneIso) */
  phone?: string;
  /** Star rating 1–5 */
  rating?: number;
  /** Number of reviews */
  reviewCount?: number;
  /** Hourly rate, e.g. "$50/h" */
  price?: string;
  /** Number of students taught */
  studentCount?: number;
  /** Professor's teaching methodology / description for all their lessons */
  lessonDescription?: string;
  /** Rich HTML from COT (wp-cot professors.about) */
  cotAboutHtml?: string | null;
  /** Rich HTML from COT (wp-cot professors.about_session) */
  cotAboutSessionHtml?: string | null;
  /** Rich HTML from COT (wp-cot professors.background) */
  cotBackgroundHtml?: string | null;
}

export interface Review {
  id: string;
  authorName: string;
  authorInitial: string;
  content: string;
}

export interface TimeSlot {
  id: string;
  start: string;
  end: string;
  label: string;
}

export interface PersonalData {
  firstName: string;
  lastName: string;
  email: string;
  studentFirstName?: string;
  studentLastName?: string;
  courseCode?: string;
  courseName?: string;
  coachNotes?: string;
  uploadFiles?: File[];
  /** When true, booking will be marked as paid with package hours (consumes 1 hour). */
  payWithPackageHours?: boolean;
}

export interface RecurrenceData {
  repeatEvery: number;
  repeatUnit: 'day' | 'week' | 'month';
  ends: 'on' | 'after';
  endOnDate?: string;
  endAfterOccurrences?: number;
}

export interface BookingPayload {
  courseSlug: string;
  professorId: string;
  date: string;
  timeSlot: TimeSlot;
  personalInfo: PersonalData;
  recurrence?: RecurrenceData;
}
