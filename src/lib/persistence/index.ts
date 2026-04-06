/**
 * App-wide persistence layer. Single source for all external data:
 * professors, students, bookings, stats, etc.
 */
import { cache } from 'react';
import type { Professor } from '@/lib/book-session/types';
import {
  getAmeliaConfig,
  fetchProviders,
  fetchProviderById,
  fetchProvidersByService,
  fetchServices,
  fetchCustomerById,
  updateCustomer as ameliaUpdateCustomer,
  fetchAvailabilityByProviderAndService,
  createBooking as ameliaCreateBooking,
  fetchPackages,
  fetchPackagePurchasesByCustomer,
  createPackagePurchase as ameliaCreatePackagePurchase,
  type CreateBookingPayload,
  type CreateBookingResult,
  type AmeliaCustomer,
  type AmeliaCustomerUpdate,
  type AmeliaPackage,
  type AmeliaPackagePurchase,
} from './amelia';
import { getWpUser, updateWpUser } from './wordpress';
import type { PersonalData, RecurrenceData, TimeSlot } from '@/lib/book-session/types';
import {
  getProfessorsByCourse,
  getProfessorByIdFromMock,
} from '@/lib/book-session/mockData';
import type { Profile, NotificationPrefs } from './types';
import {
  fetchCotProfessorById,
  updateCotProfessorById,
} from './cot';

export type { Profile, NotificationPrefs } from './types';
export {
  createCotBooking,
  fetchCotBookingByAppointmentId,
  fetchCotBookingByAmeliaBookingId,
  fetchCotProfessorByAmeliaProviderId,
  fetchCotPackages,
  fetchCotStudentPackageHours,
  fetchCotStudentPackagesPurchased,
  purchaseCotPackage,
  fetchCotStudentByCustomerId,
  fetchCotStudentByWpId,
  fetchCotStudentLastAppointment,
  fetchCotSubjects,
  fetchCotCoursesBySubjectSlug,
  fetchCotCourseBySubjectAndSlug,
  fetchCotCourseByCode,
} from './cot';

export {
  getConversation,
  upsertConversation,
  getMessages,
  getUnreadCount,
  getLatestMessage,
  markMessagesRead,
} from './supabase-messages';

const getServicesCached = cache(fetchServices);

/** Mock profile/notification state for My Account (in-memory, dev). */
const mockProfileInitial: Profile = {
  profile_photo: undefined,
  first_name: 'Alex',
  last_name: 'Smith',
  DOB: '1995-03-15',
  email: 'alex.smith@example.com',
  phone_num: '+1 613 555 0123',
};
const mockNotificationsInitial: NotificationPrefs = {
  lesson_requests: true,
  account_activity: true,
  offers: false,
  newsletter: true,
};
let mockProfileState: Profile = { ...mockProfileInitial };
let mockNotificationsState: NotificationPrefs = { ...mockNotificationsInitial };

/**
 * Resolve Amelia service id from course slug by matching service name.
 * E.g. "mathematics" matches "Mathematics".
 */
export async function getServiceIdByCourseSlug(
  courseSlug: string
): Promise<number | null> {
  const slug = courseSlug.toLowerCase().replace(/\s/g, '');
  if (!slug) return null;
  try {
    const services = await getServicesCached();
    const found = services.find(
      (s) =>
        s.name &&
        s.name.toLowerCase().replace(/\s/g, '') === slug
    );
    return found ? found.id : null;
  } catch {
    return null;
  }
}

/**
 * Fetch professors from Amelia API. When courseSlug is provided, filters by
 * Amelia service (Mathematics -> service 1, Physics -> service 3, etc.).
 * Falls back to mock data if Amelia is unavailable.
 */
export async function getProfessors(courseSlug?: string): Promise<Professor[]> {
  if (courseSlug) {
    try {
      const serviceId = await getServiceIdByCourseSlug(courseSlug);
      if (serviceId != null) {
        const professors = await fetchProvidersByService(serviceId);
        if (professors.length > 0) return professors;
      }
    } catch {
      // Fall through to mock
    }
  } else {
    try {
      const professors = await fetchProviders();
      if (professors.length > 0) return professors;
    } catch {
      // Fall through to mock
    }
  }
  return getProfessorsByCourse(courseSlug ?? '_fallback');
}

const getProfessorsCached = cache(
  (courseSlug?: string) => getProfessors(courseSlug)
);

/** Mock professor ids we always resolve from mock data when Amelia fails. */
const MOCK_IDS = new Set(['1', '2', '3', 'default-1']);

/**
 * Fetch a single professor by Amelia provider id (GET /users/providers/:id).
 * Uses Amelia's unique identifier. Falls back to list+find, then mock when needed.
 * For mock ids (1, 2, 3, default-1), tries mock early to avoid 404 when Amelia
 * returns 400 or different provider ids.
 */
export async function getProfessorById(
  professorId: string
): Promise<Professor | null> {
  const id = String(professorId ?? '').trim();
  if (!id) return null;

  try {
    const fromAmelia = await fetchProviderById(id);
    if (fromAmelia) return fromAmelia;
  } catch {
    // Amelia single-provider failed (e.g. 400 if provider doesn't exist)
  }

  // For known mock ids, try mock immediately to avoid 404 when Amelia list has different ids
  if (MOCK_IDS.has(id)) {
    const fromMock = getProfessorByIdFromMock(id);
    if (fromMock) return fromMock;
  }

  try {
    const professors = await getProfessorsCached();
    const found = professors.find((p) => p.id === id);
    if (found) return found;
  } catch {
    // List fetch failed
  }
  return getProfessorByIdFromMock(id) ?? null;
}

function unwrapEnv(value: string): string {
  const s = String(value ?? '').trim();
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    return s.slice(1, -1).trim();
  }
  return s;
}

function resolveProfilePhoto(
  path: string | null | undefined,
  wpOrigin: string
): string | undefined {
  if (!path || typeof path !== 'string' || !path.trim()) return undefined;
  const trimmed = path.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (!wpOrigin) return trimmed;
  try {
    return new URL(trimmed, wpOrigin + '/').href;
  } catch {
    return trimmed;
  }
}

function ameliaCustomerToProfile(customer: AmeliaCustomer, wpOrigin: string): Profile {
  const profilePhoto =
    resolveProfilePhoto(customer.pictureFullPath, wpOrigin) ??
    resolveProfilePhoto(customer.pictureThumbPath, wpOrigin) ??
    undefined;
  return {
    first_name: customer.firstName ?? '',
    last_name: customer.lastName ?? '',
    email: customer.email ?? '',
    phone_num: customer.phone ?? '',
    DOB: customer.birthday ?? null,
    profile_photo: profilePhoto,
  };
}

function parseBooleanEnv(value: string | undefined, fallback: boolean): boolean {
  const normalized = unwrapEnv(value ?? '').toLowerCase();
  if (!normalized) return fallback;
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return fallback;
}

function formatInternalNotes(input: {
  courseSlug: string;
  bookingStart: string;
  personalData: PersonalData;
  recurrence?: RecurrenceData;
}): string {
  const lines: string[] = [
    `Booking source: student_dashboard_next`,
    `Course slug: ${input.courseSlug}`,
    `Booking start: ${input.bookingStart}`,
  ];
  if (input.personalData.studentFirstName || input.personalData.studentLastName) {
    lines.push(
      `Student name: ${input.personalData.studentFirstName ?? ''} ${input.personalData.studentLastName ?? ''}`.trim()
    );
  }
  if (input.personalData.courseCode) lines.push(`Course code: ${input.personalData.courseCode}`);
  if (input.personalData.courseName) lines.push(`Course name: ${input.personalData.courseName}`);
  if (input.personalData.coachNotes) lines.push(`Coach notes: ${input.personalData.coachNotes}`);
  if (input.recurrence) {
    lines.push(
      `Recurrence: every ${input.recurrence.repeatEvery} ${input.recurrence.repeatUnit}, ends ${input.recurrence.ends}`
    );
  }
  return lines.join('\n');
}

/**
 * Create an appointment booking via Amelia POST /bookings.
 * Resolves serviceId from courseSlug and always uses an inline Amelia customer
 * built from the booking form (firstName, lastName, email, optional phone).
 * This mirrors the known‑good cURL payload:
 * - top-level: type=appointment, notifyParticipants=1, payment onSite/CAD
 * - bookings[0]: deposit, locale, utcOffset, persons, customer with name/email.
 */
export async function createBooking(
  subjectSlug: string,
  professorId: string,
  bookingStart: string,
  personalData: PersonalData,
  recurrence?: RecurrenceData,
  duration?: number,
  options?: {
    customerIdOverride?: number;
    professorIdOverride?: number;
    /** Course slug/code for display and internal notes (e.g. MHF4U). */
    courseSlug?: string;
  }
): Promise<CreateBookingResult> {
  const serviceId = await getServiceIdByCourseSlug(subjectSlug);
  if (serviceId == null) {
    throw new Error(`No Amelia service found for subject: ${subjectSlug}`);
  }

  const effectiveProfessorId =
    typeof options?.professorIdOverride === 'number' &&
    Number.isFinite(options.professorIdOverride) &&
    options.professorIdOverride > 0
      ? String(options.professorIdOverride)
      : professorId;

  const providerId = parseInt(effectiveProfessorId, 10);
  if (!Number.isInteger(providerId) || providerId <= 0) {
    throw new Error(`Invalid professor/provider id: "${effectiveProfessorId}"`);
  }

  let useExistingCustomerId: number | undefined;
  const overrideId = options?.customerIdOverride;
  if (typeof overrideId === 'number' && Number.isFinite(overrideId) && overrideId > 0) {
    const existingCustomer = await fetchCustomerById(overrideId);
    if (existingCustomer && existingCustomer.type !== 'provider') {
      useExistingCustomerId = existingCustomer.id;
    }
  }

  if (useExistingCustomerId == null) {
    const fn = (personalData.firstName ?? '').trim();
    const ln = (personalData.lastName ?? '').trim();
    const em = (personalData.email ?? '').trim();
    if (!fn || !ln || !em) {
      throw new Error(
        'Booking requires form data: first name, last name, and email.'
      );
    }
  }

  const providerExists = Boolean(await fetchProviderById(String(providerId)));

  const availabilityProbe = await fetchAvailabilityByProviderAndService({
    providerId,
    serviceId,
    startDate: bookingStart.slice(0, 10),
    monthsLoad: 1,
    serviceDuration: duration ?? 3600,
  });
  const requestedDate = bookingStart.slice(0, 10);
  const requestedTime = bookingStart.slice(11, 16);
  const dateTimes = availabilityProbe.slotsByDate[requestedDate] ?? [];
  const requestedTimeAvailable = dateTimes.includes(requestedTime);

  const payload: CreateBookingPayload = {
    serviceId,
    providerId,
    bookingStart,
    duration,
    locale: 'en_US',
    timeZone: 'UTC',
    recurring: [],
    internalNotes: formatInternalNotes({
      courseSlug: options?.courseSlug ?? subjectSlug,
      bookingStart,
      personalData,
      recurrence,
    }),
    runInstantPostBookingActions: parseBooleanEnv(
      process.env.RUN_INSTANT_POST_BOOKING_ACTIONS,
      false
    ),
  };

  if (useExistingCustomerId != null) {
    payload.customerId = useExistingCustomerId;
  } else {
    payload.customer = {
      firstName: (personalData.firstName ?? '').trim(),
      lastName: (personalData.lastName ?? '').trim(),
      email: (personalData.email ?? '').trim(),
      phone: (personalData as { phone?: string }).phone ?? '',
    };
  }

  return ameliaCreateBooking(payload);
}

function formatTimeLabel(start: string, end: string): string {
  const toLabel = (time: string) => {
    const [hStr, mStr] = time.split(':');
    const hour = parseInt(hStr ?? '0', 10);
    const minute = parseInt(mStr ?? '0', 10);
    const period = hour >= 12 ? 'PM' : 'AM';
    const h12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
    return `${h12}:${String(minute).padStart(2, '0')} ${period}`;
  };
  return `${toLabel(start)} - ${toLabel(end)}`;
}

function plusMinutes(start: string, minutes: number): string {
  const [hStr, mStr] = start.split(':');
  const total = parseInt(hStr ?? '0', 10) * 60 + parseInt(mStr ?? '0', 10) + minutes;
  const normalized = ((total % 1440) + 1440) % 1440;
  const hour = Math.floor(normalized / 60);
  const minute = normalized % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export interface BookingAvailabilityResult {
  availableDates: string[];
  slotsByDate: Record<string, TimeSlot[]>;
}

export async function getBookingAvailability(
  subjectSlug: string,
  professorId: string,
  startDate: string
): Promise<BookingAvailabilityResult> {
  const serviceId = await getServiceIdByCourseSlug(subjectSlug);
  if (serviceId == null) {
    return { availableDates: [], slotsByDate: {} };
  }
  const providerId = parseInt(professorId, 10);
  if (!Number.isInteger(providerId) || providerId <= 0) {
    return { availableDates: [], slotsByDate: {} };
  }
  const services = await getServicesCached();
  const service = services.find((s) => s.id === serviceId);
  const serviceDurationSeconds =
    typeof service?.duration === 'number' && service.duration > 0
      ? service.duration
      : 1800;
  const availability = await fetchAvailabilityByProviderAndService({
    providerId,
    serviceId,
    startDate,
    monthsLoad: 1,
    serviceDuration: serviceDurationSeconds,
  });
  const minutes = Math.max(Math.round(serviceDurationSeconds / 60), 1);
  const slotsByDate: Record<string, TimeSlot[]> = {};
  Object.entries(availability.slotsByDate).forEach(([date, times]) => {
    const normalizedSlots = times.map((start) => {
      const end = plusMinutes(start, minutes);
      return {
        id: `slot-${date}-${start}-${end}`,
        start,
        end,
        label: formatTimeLabel(start, end),
      };
    });
    if (normalizedSlots.length > 0) slotsByDate[date] = normalizedSlots;
  });
  return {
    availableDates: Object.keys(slotsByDate),
    slotsByDate,
  };
}

// --- My Account (profile, notifications, password) - mock first, API-ready ---

/** When WP update fails after Amelia success, we throw this so the action can return success + warning. */
export const WP_SYNC_FAILED_MESSAGE = 'Profile updated; WordPress sync failed.';

export async function getProfile(customerId?: number): Promise<Profile> {
  if (customerId == null || !Number.isFinite(customerId) || customerId <= 0) {
    return { ...mockProfileState };
  }
  const customer = await fetchCustomerById(customerId);
  if (!customer) {
    throw new Error('Customer not found');
  }
  const { wpOrigin } = getAmeliaConfig();
  let profile = ameliaCustomerToProfile(customer, wpOrigin);
  const externalId =
    typeof customer.externalId === 'number' && customer.externalId > 0
      ? customer.externalId
      : null;
  if (externalId) {
    try {
      const wpUser = await getWpUser(externalId);
      if (wpUser) {
        if (wpUser.avatar_urls && typeof wpUser.avatar_urls === 'object') {
          const urls = Object.values(wpUser.avatar_urls) as string[];
          const avatar = urls.length > 0 ? urls[urls.length - 1] : undefined;
          if (avatar && !profile.profile_photo) {
            profile = { ...profile, profile_photo: avatar };
          }
        }
      }
    } catch {
      // Non-fatal: use Amelia profile only
    }
  }
  return profile;
}

export async function updateProfile(
  data: Partial<Profile>,
  customerId?: number
): Promise<Profile> {
  if (customerId == null || !Number.isFinite(customerId) || customerId <= 0) {
    mockProfileState = { ...mockProfileState, ...data };
    return { ...mockProfileState };
  }
  const customer = await fetchCustomerById(customerId);
  if (!customer) {
    throw new Error('Customer not found');
  }
  const ameliaPayload: AmeliaCustomerUpdate = {};
  if (data.first_name !== undefined) ameliaPayload.firstName = data.first_name;
  if (data.last_name !== undefined) ameliaPayload.lastName = data.last_name;
  if (data.email !== undefined) ameliaPayload.email = data.email;
  if (data.phone_num !== undefined) ameliaPayload.phone = data.phone_num;
  if (data.DOB !== undefined) ameliaPayload.birthday = data.DOB || undefined;

  const updated = await ameliaUpdateCustomer(customerId, ameliaPayload);
  if (!updated) {
    throw new Error('Failed to update profile');
  }
  const { wpOrigin } = getAmeliaConfig();
  let profile = ameliaCustomerToProfile(updated, wpOrigin);

  const externalId =
    typeof customer.externalId === 'number' && customer.externalId > 0
      ? customer.externalId
      : null;
  if (externalId) {
    try {
      await updateWpUser(externalId, {
        first_name: data.first_name ?? updated.firstName,
        last_name: data.last_name ?? updated.lastName,
        email: data.email ?? updated.email,
      });
    } catch {
      throw new Error(WP_SYNC_FAILED_MESSAGE);
    }
  }
  return profile;
}

export async function getNotificationPrefs(): Promise<NotificationPrefs> {
  return { ...mockNotificationsState };
}

export async function updateNotificationPrefs(
  data: Partial<NotificationPrefs>
): Promise<NotificationPrefs> {
  mockNotificationsState = { ...mockNotificationsState, ...data };
  return { ...mockNotificationsState };
}

export async function changePassword(
  _current: string,
  _newPassword: string
): Promise<void> {
  // Mock: no-op. Later: POST /api/v1/profile/password with auth.
}

// --- Packages (catalog and purchases) ---

export type { AmeliaPackage, AmeliaPackagePurchase } from './amelia';

const getPackagesCached = cache(fetchPackages);

/** List buyable packages (catalog). Cached per request. */
export async function getPackages(): Promise<AmeliaPackage[]> {
  return getPackagesCached();
}

/** Purchase with optional name/price from catalog for display. */
export interface PackagePurchaseWithDetails extends AmeliaPackagePurchase {
  name?: string;
  price?: number;
}

/**
 * List package purchases for a customer. Enriched with package name and price from catalog.
 */
export async function getPackagePurchasesForCustomer(
  customerId: number
): Promise<PackagePurchaseWithDetails[]> {
  const [purchases, catalog] = await Promise.all([
    fetchPackagePurchasesByCustomer(customerId),
    getPackagesCached(),
  ]);
  const byId = new Map(catalog.map((p) => [p.id, p]));
  return purchases.map((p) => {
    const pkg = byId.get(p.packageId);
    return {
      ...p,
      name: pkg?.name,
      price: pkg?.price,
    };
  });
}

/** Create a package purchase for a customer. Returns packageCustomerId. */
export async function createPackagePurchase(
  packageId: number,
  customerId: number,
  notify: boolean
): Promise<number> {
  return ameliaCreatePackagePurchase(packageId, customerId, notify);
}

/** Professor My Account: COT row + WP fields from plugin. */
export type ProfessorAccountProfile = {
  wp_id: number;
  amelia_id: number | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  profile_photo: string | null;
  price: number | null;
  about: string | null;
  about_session: string | null;
  background: string | null;
};

function cotProfessorToAccountProfile(row: {
  wp_id: number;
  amelia_id?: number | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  profile_photo?: string | null;
  price?: number | null;
  about?: string | null;
  about_session?: string | null;
  background?: string | null;
}): ProfessorAccountProfile {
  return {
    wp_id: row.wp_id,
    amelia_id: row.amelia_id ?? null,
    first_name: row.first_name ?? null,
    last_name: row.last_name ?? null,
    email: row.email ?? null,
    profile_photo: row.profile_photo ?? null,
    price: row.price ?? null,
    about: row.about ?? null,
    about_session: row.about_session ?? null,
    background: row.background ?? null,
  };
}

/**
 * Load professor account from COT API (GET /professors/{wp_id}).
 * `cotProfessorId` is WordPress user id (same as COT professors.wp_id).
 */
export async function getProfessorAccountProfile(
  cotProfessorId: number | null,
  _customerId?: number
): Promise<ProfessorAccountProfile> {
  if (
    cotProfessorId == null ||
    !Number.isFinite(cotProfessorId) ||
    cotProfessorId <= 0
  ) {
    throw new Error('Professor id required');
  }
  const row = await fetchCotProfessorById(cotProfessorId);
  if (!row) {
    throw new Error('Professor profile not found');
  }
  return cotProfessorToAccountProfile(row);
}

export type ProfessorAccountProfileUpdate = {
  price?: number | null;
  about?: string | null;
  about_session?: string | null;
  background?: string | null;
};

/**
 * Update professor COT fields (PATCH /professors/{wp_id}).
 */
export async function updateProfessorAccountProfile(
  cotProfessorId: number,
  data: ProfessorAccountProfileUpdate,
  _customerId?: number
): Promise<ProfessorAccountProfile> {
  const updated = await updateCotProfessorById(cotProfessorId, data);
  if (!updated) {
    throw new Error('Failed to update professor profile');
  }
  return cotProfessorToAccountProfile(updated);
}
