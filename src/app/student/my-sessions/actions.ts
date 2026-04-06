'use server';

import {
  fetchCotStudentByWpId,
  type CotStudentEnriched,
} from '@/lib/persistence/cot';
import { fetchAppointmentsByDateRange, type AmeliaAppointment } from '@/lib/persistence/amelia';
import type { SessionItem } from '@/lib/my-sessions/types';

export type GetMySessionsResult =
  | { success: true; sessions: SessionItem[] }
  | { success: false; error: string };

export type CancelSessionResult = { success: true } | { success: false; error: string };

export type RescheduleSessionResult = { success: true } | { success: false; error: string };

function minutesFromStart(start: string | undefined): { date: string; minutes: number } {
  const s = String(start ?? '').trim();
  const date = s.length >= 10 ? s.slice(0, 10) : '';
  const timePart = s.length >= 16 ? s.slice(11, 16) : '';
  const [hStr, mStr] = timePart.split(':');
  const h = Number.parseInt(hStr ?? '0', 10);
  const m = Number.parseInt(mStr ?? '0', 10);
  const minutes = (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  return { date, minutes };
}

function toTutorName(appt: AmeliaAppointment): string {
  const provider = appt.provider;
  if (provider && typeof provider === 'object') {
    const fn = typeof provider.firstName === 'string' ? provider.firstName : '';
    const ln = typeof provider.lastName === 'string' ? provider.lastName : '';
    const name = `${fn} ${ln}`.trim();
    if (name) return name;
  }
  return 'Tutor';
}

function toSessionTitle(appt: AmeliaAppointment): string {
  const serviceName =
    appt.service && typeof appt.service === 'object' && typeof appt.service.name === 'string'
      ? appt.service.name
      : 'Session';
  const tutor = toTutorName(appt);
  return tutor ? `${serviceName} with ${tutor}` : serviceName;
}

function mapAppointmentToSessionItem(appt: AmeliaAppointment, booking: { id: number; customerId?: number; status?: string; price?: number; duration?: number }): SessionItem {
  const { date, minutes } = minutesFromStart(appt.bookingStart);
  const status = (booking.status ?? appt.status ?? '').toLowerCase();
  const normalizedStatus =
    status === 'approved' ? 'approved' : status === 'pending' ? 'pending' : 'canceled';
  const durationMinutes =
    typeof booking.duration === 'number' && booking.duration > 0
      ? Math.max(Math.round(booking.duration / 60), 1)
      : 60;
  return {
    id: String(booking.id),
    appointmentId: appt.id,
    overview: {
      date,
      time: minutes,
      sessionTitle: toSessionTitle(appt),
      status: normalizedStatus,
      paylink: '',
    },
    expandable: {
      tutorName: toTutorName(appt),
      sessionValue: typeof booking.price === 'number' ? booking.price : 0,
      sessionTime: durationMinutes,
      lessonSpaceLink: typeof appt.lessonSpace === 'string' ? appt.lessonSpace : '',
      location:
        appt.location && typeof appt.location === 'object' && typeof appt.location.name === 'string'
          ? appt.location.name
          : '',
      extrasCount: undefined,
    },
  };
}

export type ResolveStudentIdentityResult =
  | { success: true; student: Pick<CotStudentEnriched, 'wp_id' | 'amelia_id' | 'first_name' | 'last_name' | 'email'> }
  | { success: false; error: string };

/**
 * Resolve wordpress wp_id -> amelia_id using the COT API:
 * GET /wp-json/wp-cot/v1/students/{wp_id}
 */
export async function resolveStudentIdentityAction(
  wpUserId: number
): Promise<ResolveStudentIdentityResult> {
  if (!Number.isFinite(wpUserId) || wpUserId <= 0) {
    return { success: false, error: 'Invalid WordPress user id' };
  }
  try {
    const student = await fetchCotStudentByWpId(wpUserId);
    if (!student) return { success: false, error: 'Student not found' };
    return {
      success: true,
      student: {
        wp_id: student.wp_id,
        amelia_id: student.amelia_id,
        first_name: student.first_name,
        last_name: student.last_name,
        email: student.email,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to resolve student identity';
    return { success: false, error: message };
  }
}

/**
 * Get appointments from Amelia API using `amelia_id` (customer id).
 * - First resolve `amelia_id` from WP user id via COT API.
 * - Then GET /appointments?dates=start,end and filter bookings by customerId.
 */
export async function getMySessionsAction(
  wpUserId: number,
  startDate: string,
  endDate: string
): Promise<GetMySessionsResult> {
  try {
    const start = String(startDate ?? '').slice(0, 10);
    const end = String(endDate ?? '').slice(0, 10);
    if (!start || !end) return { success: true, sessions: [] };

    const identity = await resolveStudentIdentityAction(wpUserId);
    if (!identity.success) return { success: false, error: identity.error };
    const ameliaId = identity.student.amelia_id;
    const studentEmail =
      typeof identity.student.email === 'string' ? identity.student.email.trim().toLowerCase() : '';
    if (ameliaId == null || !Number.isFinite(ameliaId) || ameliaId <= 0) {
      return { success: true, sessions: [] };
    }

    const appointments = await fetchAppointmentsByDateRange({
      startDate: start,
      endDate: end,
      asArray: true,
      skipProviders: false,
      skipServices: false,
      page: 1,
    });

    const sessions: SessionItem[] = [];
    let bookingsTotal = 0;
    let bookingsMatchedCustomerId = 0;
    let bookingsMatchedEmail = 0;
    let bookingsCustomerIdTypeNumber = 0;
    let bookingsCustomerIdTypeString = 0;
    const unmatchedCustomerIds = new Set<number>();
    for (const appt of appointments) {
      const bookings = Array.isArray(appt.bookings) ? appt.bookings : [];
      bookingsTotal += bookings.length;
      for (const b of bookings) {
        const bookingId = (b && typeof b.id === 'number' ? b.id : 0) || 0;
        const rawCustomerId = (b as { customerId?: unknown }).customerId;
        if (typeof rawCustomerId === 'number') bookingsCustomerIdTypeNumber += 1;
        if (typeof rawCustomerId === 'string') bookingsCustomerIdTypeString += 1;
        const customerId =
          typeof rawCustomerId === 'number'
            ? rawCustomerId
            : typeof rawCustomerId === 'string'
              ? Number.parseInt(rawCustomerId, 10)
              : undefined;
        const bookingEmailRaw =
          (b as { customer?: { email?: unknown } | null }).customer &&
          typeof (b as { customer?: { email?: unknown } | null }).customer === 'object'
            ? (b as { customer?: { email?: unknown } | null }).customer?.email
            : undefined;
        const bookingEmail =
          typeof bookingEmailRaw === 'string'
            ? bookingEmailRaw.trim().toLowerCase()
            : '';

        const matchesCustomerId = customerId === ameliaId;
        const matchesEmail = Boolean(studentEmail && bookingEmail && bookingEmail === studentEmail);

        if (!bookingId) continue;
        if (!matchesCustomerId && !matchesEmail) {
          if (typeof customerId === 'number' && Number.isFinite(customerId) && customerId > 0) {
            unmatchedCustomerIds.add(customerId);
          }
          continue;
        }
        if (matchesCustomerId) bookingsMatchedCustomerId += 1;
        if (matchesEmail) bookingsMatchedEmail += 1;
        sessions.push(
          mapAppointmentToSessionItem(appt, {
            id: bookingId,
            customerId,
            status: typeof b.status === 'string' ? b.status : undefined,
            price: typeof b.price === 'number' ? b.price : undefined,
            duration: typeof b.duration === 'number' ? b.duration : undefined,
          })
        );
      }
    }

    return { success: true, sessions };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load sessions';
    return { success: false, error: message };
  }
}

export async function cancelSessionAction(
  bookingId: number
): Promise<CancelSessionResult> {
  if (!Number.isFinite(bookingId) || bookingId <= 0) {
    return { success: false, error: 'Invalid booking' };
  }
  return { success: false, error: 'Cancel is not wired yet for live data.' };
}

export async function rescheduleSessionAction(
  bookingId: number,
  appointmentId: number,
  newDate: string,
  newTime: string
): Promise<RescheduleSessionResult> {
  if (!Number.isFinite(appointmentId) || appointmentId <= 0) {
    return { success: false, error: 'Invalid appointment' };
  }
  const bookingStart = `${newDate.trim()} ${newTime.trim()}`;
  if (!/^\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}/.test(bookingStart)) {
    return { success: false, error: 'Invalid date or time' };
  }
  void bookingId;
  return { success: false, error: 'Reschedule is not wired yet for live data.' };
}
