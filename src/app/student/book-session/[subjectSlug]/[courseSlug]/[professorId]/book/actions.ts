'use server';

import { createBooking, getBookingAvailability } from '@/lib/persistence';
import type { PersonalData, RecurrenceData, TimeSlot } from '@/lib/book-session/types';
import { getCourseBySubjectAndSlugAsync } from '@/lib/subject-mappings';
import {
  createCotBooking,
  fetchCotProfessorByAmeliaProviderId,
  fetchCotStudentByCustomerId,
  fetchCotStudentByWpId,
  fetchCotStudentLastAppointment,
} from '@/lib/persistence';

export type CreateBookingActionResult =
  | { success: true; warning?: string }
  | { success: false; error: string };

export type AvailabilityActionResult =
  | {
      success: true;
      availableDates: string[];
      slotsByDate: Record<string, TimeSlot[]>;
    }
  | { success: false; error: string };

/**
 * Server action: create an appointment via Amelia.
 * Uses subjectSlug for Amelia service; courseSlug for internal notes.
 */
export async function createBookingAction(
  subjectSlug: string,
  courseSlug: string,
  professorId: string,
  bookingStart: string,
  personalData: PersonalData,
  recurrence?: RecurrenceData,
  options?: {
    customerIdOverride?: number;
    professorIdOverride?: number;
    wpUserIdOverride?: number;
  }
): Promise<CreateBookingActionResult> {
  try {
    // Prefer the human-friendly "course code" from CSV, falling back to the URL slug.
    const catalogCourse = await getCourseBySubjectAndSlugAsync(subjectSlug, courseSlug);
    const personalCourseCode =
      typeof personalData.courseCode === 'string'
        ? personalData.courseCode.trim()
        : undefined;
    const resolvedCourseCode =
      personalCourseCode &&
      personalCourseCode.length > 0 &&
      personalCourseCode.toLowerCase() !== 'n/a'
        ? personalCourseCode
        : catalogCourse?.courseCode &&
            catalogCourse.courseCode.trim().length > 0 &&
            catalogCourse.courseCode.toLowerCase() !== 'n/a'
          ? catalogCourse.courseCode.trim()
          : courseSlug;

    const booking = await createBooking(
      subjectSlug,
      professorId,
      bookingStart,
      personalData,
      recurrence,
      undefined,
      { ...options, courseSlug }
    );

    const studentWpId =
      (typeof options?.wpUserIdOverride === 'number' &&
      options.wpUserIdOverride > 0
        ? options.wpUserIdOverride
        : null) ??
      (typeof options?.customerIdOverride === 'number' &&
      options.customerIdOverride > 0
        ? (await fetchCotStudentByCustomerId(options.customerIdOverride))?.wp_id ??
          null
        : null);

    if (!studentWpId) {
      return { success: true, warning: 'Booking created, but COT student mapping was not found.' };
    }

    const bookingIdFromAmelia =
      typeof booking.bookingId === 'number' && booking.bookingId > 0
        ? booking.bookingId
        : null;
    let cotBookingId = bookingIdFromAmelia;
    if (!cotBookingId) {
      // Hook writes this asynchronously; allow a short polling window.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const last = await fetchCotStudentLastAppointment(studentWpId);
        if (last?.last_appointment_id && last.last_appointment_id > 0) {
          cotBookingId = last.last_appointment_id;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
    if (!cotBookingId) {
      return {
        success: true,
        warning: 'Booking created, but the hook did not expose a booking id yet.',
      };
    }

    const cotProfessor = await fetchCotProfessorByAmeliaProviderId(
      options?.professorIdOverride ?? professorId
    );

    await createCotBooking({
      amelia_booking: cotBookingId,
      student_id: studentWpId,
      student_first: personalData.studentFirstName ?? null,
      student_last: personalData.studentLastName ?? null,
      course_code: resolvedCourseCode,
      professor_id: cotProfessor?.wp_id ?? null,
      notes: personalData.coachNotes ?? null,
      is_paid_with_tokens: personalData.payWithPackageHours ? 1 : undefined,
    });
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Booking failed';
    return { success: false, error: message };
  }
}

export async function getAvailabilityAction(
  subjectSlug: string,
  professorId: string,
  monthStartDate: string
): Promise<AvailabilityActionResult> {
  try {
    const data = await getBookingAvailability(
      subjectSlug,
      professorId,
      monthStartDate
    );
    return { success: true, ...data };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to fetch availability';
    return { success: false, error: message };
  }
}

export type StudentIdentityActionResult =
  | {
      success: true;
      wp_id: number;
      amelia_id: number | null;
      first_name: string | null;
      last_name: string | null;
      email: string | null;
    }
  | { success: false; error: string };

/**
 * Server action: resolve student identity by WordPress user id via COT API.
 * GET /wp-json/wp-cot/v1/students/{wp_id}
 */
export async function getStudentIdentityAction(
  wpUserId: number
): Promise<StudentIdentityActionResult> {
  if (!Number.isFinite(wpUserId) || wpUserId <= 0) {
    return { success: false, error: 'Invalid WordPress user id' };
  }
  try {
    const student = await fetchCotStudentByWpId(wpUserId);
    if (!student) return { success: false, error: 'Student not found' };
    return { success: true, ...student };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to fetch student profile';
    return { success: false, error: message };
  }
}
