/**
 * COT Dashboard API client for custom tables (students, professors, bookings, etc).
 * Server-side only. Uses WP_ENDPOINT, WP_API_USER, WP_API_PASSWORD from env.
 * Base URL: `${WP_ENDPOINT}/wp-json/wp-cot/v1`.
 */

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

const COT_REST_PATH = '/wp-json/wp-cot/v1';

export function getCotConfig(): {
  baseUrl: string;
  authHeader: string;
} {
  const wpEndpoint = unwrapEnv(process.env.WP_ENDPOINT ?? '').replace(/\/$/, '');
  const user = unwrapEnv(process.env.WP_API_USER ?? '');
  const password = unwrapEnv(process.env.WP_API_PASSWORD ?? '');
  const baseUrl =
    wpEndpoint && user && password ? `${wpEndpoint}${COT_REST_PATH}` : '';
  const credentials = user && password ? `${user}:${password}` : '';
  const authHeader = credentials
    ? `Basic ${Buffer.from(credentials, 'utf8').toString('base64')}`
    : '';
  return { baseUrl, authHeader };
}

function isAbsoluteUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/** Professor row from COT API. Plugin returns enriched { data: row } (cot + wp + amelia). */
export interface CotProfessor {
  wp_id: number;
  amelia_id?: number | null;
  about?: string | null;
  about_session?: string | null;
  background?: string | null;
  price?: number | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  profile_photo?: string | null;
  [key: string]: unknown;
}

/** Raw row from API (PHP/MySQL often returns numbers as strings). */
interface CotProfessorRaw {
  wp_id?: number | string;
  amelia_id?: number | string | null;
  about?: string | null;
  about_session?: string | null;
  background?: string | null;
  price?: number | string | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  profile_photo?: string | null;
  [key: string]: unknown;
}

/** Enriched student from GET /students/{id} or GET /students/by-customer/{id} (cot + wp + amelia). */
export interface CotStudentEnriched {
  wp_id: number;
  amelia_id: number | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone_num: string | null;
  DOB: string | null;
  profile_photo: string | null;
}

interface CotStudentEnrichedRaw {
  wp_id?: number | string;
  amelia_id?: number | string | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone_num?: string | null;
  DOB?: string | null;
  profile_photo?: string | null;
}

function normalizeCotProfessor(raw: CotProfessorRaw | null): CotProfessor | null {
  if (!raw || raw.wp_id === undefined || raw.wp_id === null) return null;
  const wpId = typeof raw.wp_id === 'number' ? raw.wp_id : parseInt(String(raw.wp_id), 10);
  if (!Number.isFinite(wpId) || wpId <= 0) return null;
  const ameliaId =
    raw.amelia_id === undefined || raw.amelia_id === null
      ? null
      : typeof raw.amelia_id === 'number'
        ? raw.amelia_id
        : parseInt(String(raw.amelia_id), 10);
  const price =
    raw.price === undefined || raw.price === null
      ? null
      : typeof raw.price === 'number'
        ? Number.isFinite(raw.price) ? raw.price : null
        : (() => {
            const n = parseInt(String(raw.price), 10);
            return Number.isFinite(n) ? n : null;
          })();
  return {
    ...raw,
    wp_id: wpId,
    amelia_id: Number.isFinite(ameliaId) ? ameliaId : null,
    about: raw.about != null ? String(raw.about) : null,
    about_session: raw.about_session != null ? String(raw.about_session) : null,
    background: raw.background != null ? String(raw.background) : null,
    price,
    first_name: raw.first_name != null ? String(raw.first_name) : null,
    last_name: raw.last_name != null ? String(raw.last_name) : null,
    email: raw.email != null ? String(raw.email) : null,
    profile_photo: raw.profile_photo != null ? String(raw.profile_photo) : null,
  };
}

function normalizeCotStudentEnriched(
  raw: CotStudentEnrichedRaw | null
): CotStudentEnriched | null {
  if (!raw || (raw.wp_id === undefined && raw.amelia_id === undefined))
    return null;
  const wpId =
    typeof raw.wp_id === 'number'
      ? raw.wp_id
      : parseInt(String(raw.wp_id ?? 0), 10);
  const ameliaId =
    raw.amelia_id === undefined || raw.amelia_id === null
      ? null
      : typeof raw.amelia_id === 'number'
        ? raw.amelia_id
        : parseInt(String(raw.amelia_id), 10);
  return {
    wp_id: Number.isFinite(wpId) ? wpId : 0,
    amelia_id: Number.isFinite(ameliaId) ? ameliaId : null,
    first_name: raw.first_name != null ? String(raw.first_name) : null,
    last_name: raw.last_name != null ? String(raw.last_name) : null,
    email: raw.email != null ? String(raw.email) : null,
    phone_num: raw.phone_num != null ? String(raw.phone_num) : null,
    DOB: raw.DOB != null ? String(raw.DOB) : null,
    profile_photo:
      raw.profile_photo != null ? String(raw.profile_photo) : null,
  };
}

/**
 * Fetch a professor row from the COT table by its numeric ID.
 * NOTE: At the WordPress level this is /wp-json/wp-cot/v1/professors/{id}.
 */
export async function fetchCotProfessorById(
  id: number
): Promise<CotProfessor | null> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  if (!Number.isInteger(id) || id <= 0) return null;

  const url = `${baseUrl}/professors/${id}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `COT API professor fetch failed (${res.status}): ${text.slice(0, 200)}`
    );
  }

  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: CotProfessorRaw }) : null;
    return normalizeCotProfessor(json?.data ?? null);
  } catch {
    throw new Error(`COT API returned invalid JSON: ${text.slice(0, 100)}`);
  }
}

/**
 * Fetch enriched professor by Amelia provider id (GET /professors/by-provider/{amelia_id}).
 * Use this when the URL segment is Amelia's provider id (student book-session flow).
 */
export async function fetchCotProfessorByAmeliaProviderId(
  ameliaProviderId: string | number
): Promise<CotProfessor | null> {
  const id =
    typeof ameliaProviderId === 'number'
      ? ameliaProviderId
      : parseInt(String(ameliaProviderId ?? '').trim(), 10);
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  if (!Number.isFinite(id) || id <= 0) return null;

  const url = `${baseUrl}/professors/by-provider/${id}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    return null;
  }

  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: CotProfessorRaw }) : null;
    return normalizeCotProfessor(json?.data ?? null);
  } catch {
    return null;
  }
}

/**
 * Fetch enriched student by Amelia customer id (GET /students/by-customer/{id}).
 * Returns merged cot + wp + amelia data in one call.
 */
export async function fetchCotStudentByCustomerId(
  customerId: number
): Promise<CotStudentEnriched | null> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  if (!Number.isInteger(customerId) || customerId <= 0) return null;

  const url = `${baseUrl}/students/by-customer/${customerId}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `COT API student by-customer fetch failed (${res.status}): ${text.slice(0, 200)}`
    );
  }

  const text = await res.text();
  try {
    const json = text
      ? (JSON.parse(text) as { data?: CotStudentEnrichedRaw })
      : null;
    return normalizeCotStudentEnriched(json?.data ?? null);
  } catch {
    throw new Error(`COT API returned invalid JSON: ${text.slice(0, 100)}`);
  }
}

/**
 * Fetch enriched student by WordPress user id (GET /students/{wp_id}).
 * Returns merged cot + wp + amelia data in one call.
 */
export async function fetchCotStudentByWpId(
  wpId: number
): Promise<CotStudentEnriched | null> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  if (!Number.isInteger(wpId) || wpId <= 0) return null;

  const url = `${baseUrl}/students/${wpId}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `COT API student fetch failed (${res.status}): ${text.slice(0, 200)}`
    );
  }

  const text = await res.text();
  try {
    const json = text
      ? (JSON.parse(text) as { data?: CotStudentEnrichedRaw })
      : null;
    return normalizeCotStudentEnriched(json?.data ?? null);
  } catch {
    throw new Error(`COT API returned invalid JSON: ${text.slice(0, 100)}`);
  }
}

/** Session row from GET /students/{wp_id}/sessions (matches CustomerAppointmentRow). */
export interface CotStudentSessionRow {
  bookingId: number;
  appointmentId: number;
  date: string;
  timeMinutesFromMidnight: number;
  serviceName: string;
  providerName: string;
  status: 'approved' | 'pending' | 'canceled';
  price: number;
  durationMinutes: number;
  lessonSpaceLink: string;
  location: string;
  extrasCount: number;
  paylink: string;
}

export interface CotStudentLastAppointment {
  wp_id: number;
  amelia_id: number | null;
  last_appointment_id: number | null;
  booking_id: number | null;
  appointment_id: number | null;
  provider_id: number | null;
  service_id: number | null;
}

interface CotStudentLastAppointmentRaw {
  wp_id?: number | string;
  amelia_id?: number | string | null;
  last_appointment_id?: number | string | null;
  booking_id?: number | string | null;
  appointment_id?: number | string | null;
  provider_id?: number | string | null;
  service_id?: number | string | null;
}

function toIntOrNull(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  const n = parseInt(String(value), 10);
  return Number.isFinite(n) ? n : null;
}

function toDbSubjectSlug(subjectSlug: string): string {
  const s = String(subjectSlug ?? '').trim().toLowerCase();
  if (s === 'mathematics') return 'math';
  if (s === 'social-science') return 'social_science';
  return s;
}

function toUrlSubjectSlug(dbSlug: string): string {
  const s = String(dbSlug ?? '').trim().toLowerCase();
  if (s === 'math') return 'mathematics';
  if (s === 'social_science') return 'social-science';
  return s;
}

function normalizeCotStudentLastAppointment(
  raw: CotStudentLastAppointmentRaw | null
): CotStudentLastAppointment | null {
  if (!raw) return null;
  const wpId = toIntOrNull(raw.wp_id);
  if (wpId == null || wpId <= 0) return null;
  return {
    wp_id: wpId,
    amelia_id: toIntOrNull(raw.amelia_id),
    last_appointment_id: toIntOrNull(raw.last_appointment_id),
    booking_id: toIntOrNull(raw.booking_id),
    appointment_id: toIntOrNull(raw.appointment_id),
    provider_id: toIntOrNull(raw.provider_id),
    service_id: toIntOrNull(raw.service_id),
  };
}

/**
 * Fetch student's last Amelia booking id saved by plugin hook.
 * GET /students/{wp_id}/last_appointment
 */
export async function fetchCotStudentLastAppointment(
  wpId: number
): Promise<CotStudentLastAppointment | null> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  if (!Number.isInteger(wpId) || wpId <= 0) return null;

  const url = `${baseUrl}/students/${wpId}/last_appointment`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `COT API student last appointment fetch failed (${res.status}): ${text.slice(0, 200)}`
    );
  }

  const text = await res.text();
  try {
    const json = text
      ? (JSON.parse(text) as { data?: CotStudentLastAppointmentRaw })
      : null;
    return normalizeCotStudentLastAppointment(json?.data ?? null);
  } catch {
    throw new Error(`COT API returned invalid JSON: ${text.slice(0, 100)}`);
  }
}

export interface CotBookingWritePayload {
  amelia_booking: number;
  student_id?: number | null;
  student_first?: string | null;
  student_last?: string | null;
  course_code?: string | null;
  professor_id?: number | null;
  notes?: string | null;
  professor_notes?: unknown;
  is_paid_with_tokens?: boolean | number | null;
}

export interface CotBookingRow {
  amelia_booking: number;
  student_id: number | null;
  student_first: string | null;
  student_last: string | null;
  course_code: string | null;
  professor_id: number | null;
  notes: string | null;
  professor_notes: string | null;
  is_paid_with_tokens: number | null;
}

interface CotBookingRowRaw {
  amelia_booking?: number | string;
  appointment_id?: number | string | null;
  student_id?: number | string | null;
  student_first?: string | null;
  student_last?: string | null;
  course_code?: string | null;
  professor_id?: number | string | null;
  notes?: string | null;
  professor_notes?: string | null;
  is_paid_with_tokens?: number | string | null;
}

function normalizeCotBookingRow(raw: CotBookingRowRaw | null): CotBookingRow | null {
  if (!raw) return null;
  const id = toIntOrNull(raw.amelia_booking);
  if (id == null || id <= 0) return null;
  return {
    amelia_booking: id,
    student_id: toIntOrNull(raw.student_id),
    student_first: raw.student_first != null ? String(raw.student_first) : null,
    student_last: raw.student_last != null ? String(raw.student_last) : null,
    course_code: raw.course_code != null ? String(raw.course_code) : null,
    professor_id: toIntOrNull(raw.professor_id),
    notes: raw.notes != null ? String(raw.notes) : null,
    professor_notes:
      raw.professor_notes != null ? String(raw.professor_notes) : null,
    is_paid_with_tokens: toIntOrNull(raw.is_paid_with_tokens),
  };
}

/**
 * Fetch booking row by Amelia appointment id.
 * GET /bookings/by-appointment/{appointment_id}
 */
export async function fetchCotBookingByAppointmentId(
  appointmentId: number
): Promise<(CotBookingRow & { appointment_id?: number | null }) | null> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) return null;

  const url = `${baseUrl}/bookings/by-appointment/${appointmentId}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
    cache: 'no-store',
  });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    return null;
  }
  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: CotBookingRowRaw }) : null;
    const row = json?.data ?? null;
    const normalized = normalizeCotBookingRow(row);
    if (!normalized) {
      return null;
    }
    const apptId = toIntOrNull(row?.appointment_id);
    return { ...normalized, appointment_id: apptId };
  } catch {
    return null;
  }
}

/**
 * Fetch booking row by Amelia booking id.
 * GET /bookings/{amelia_booking_id}
 *
 * Note: COT bookings primary key is `amelia_booking`.
 */
export async function fetchCotBookingByAmeliaBookingId(
  ameliaBookingId: number
): Promise<CotBookingRow | null> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  if (!Number.isInteger(ameliaBookingId) || ameliaBookingId <= 0) return null;

  const url = `${baseUrl}/bookings/${ameliaBookingId}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
    cache: 'no-store',
  });

  if (res.status === 404) {
    return null;
  }

  if (!res.ok) return null;

  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: CotBookingRow }) : null;
    const row = json?.data ?? null;
    const normalized = normalizeCotBookingRow(
      row
        ? ({
            amelia_booking: row.amelia_booking,
            student_id: row.student_id,
            student_first: row.student_first,
            student_last: row.student_last,
            course_code: row.course_code,
            professor_id: row.professor_id,
            notes: row.notes,
            professor_notes: row.professor_notes,
            is_paid_with_tokens: row.is_paid_with_tokens,
          } as unknown as CotBookingRowRaw)
        : null
    );
    return normalized ?? row ?? null;
  } catch {
    return null;
  }
}

// --- Packages (custom plugin catalog + student remaining hours) ---

export interface CotPackageRow {
  amelia_package_id: number;
  level: string;
  hours: number;
  price: number;
}

interface CotPackageRowRaw {
  amelia_package_id?: number | string;
  level?: string | null;
  hours?: number | string | null;
  price?: number | string | null;
}

function normalizeCotPackageRow(raw: CotPackageRowRaw | null): CotPackageRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = toIntOrNull(raw.amelia_package_id);
  const hours = toIntOrNull(raw.hours);
  const price = toIntOrNull(raw.price);
  const level = raw.level != null ? String(raw.level).trim() : '';
  if (!id || id <= 0 || !level || hours == null || hours < 0 || price == null || price < 0) return null;
  return { amelia_package_id: id, level, hours, price };
}

/**
 * Fetch custom plugin packages catalog.
 * GET /packages
 */
export async function fetchCotPackages(): Promise<CotPackageRow[]> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return [];
  if (!isAbsoluteUrl(baseUrl)) return [];

  const url = `${baseUrl}/packages`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });

  if (!res.ok) return [];
  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: CotPackageRowRaw[] }) : null;
    const list = (json?.data ?? []) as CotPackageRowRaw[];
    return (Array.isArray(list) ? list : []).map(normalizeCotPackageRow).filter(Boolean) as CotPackageRow[];
  } catch {
    return [];
  }
}

export interface CotPackagePurchaseRow {
  amelia_package_id: number;
  student_id: number;
  purchased: string;
  remaining_hours: number;
  level: string | null;
  package_hours: number | null;
  price: number | null;
}

interface CotPackagePurchaseRowRaw {
  amelia_package_id?: number | string;
  student_id?: number | string;
  purchased?: string | null;
  remaining_hours?: number | string | null;
  level?: string | null;
  package_hours?: number | string | null;
  price?: number | string | null;
}

function normalizeCotPackagePurchaseRow(raw: CotPackagePurchaseRowRaw | null): CotPackagePurchaseRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const ameliaPackageId = toIntOrNull(raw.amelia_package_id);
  const studentId = toIntOrNull(raw.student_id);
  const remainingHours = toIntOrNull(raw.remaining_hours);
  const purchased = raw.purchased != null ? String(raw.purchased).trim() : '';
  const level = raw.level != null ? String(raw.level).trim() : null;
  const packageHours = toIntOrNull(raw.package_hours);
  const price = toIntOrNull(raw.price);
  if (
    ameliaPackageId == null ||
    ameliaPackageId <= 0 ||
    studentId == null ||
    studentId <= 0 ||
    remainingHours == null ||
    remainingHours < 0 ||
    !purchased
  ) {
    return null;
  }
  return {
    amelia_package_id: ameliaPackageId,
    student_id: studentId,
    purchased,
    remaining_hours: remainingHours,
    level,
    package_hours: packageHours == null ? null : packageHours,
    price: price == null ? null : price,
  };
}

/**
 * Fetch all purchased packages for a student.
 * GET /students/{wp_id}/packages
 */
export async function fetchCotStudentPackagesPurchased(wpId: number): Promise<CotPackagePurchaseRow[]> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return [];
  if (!isAbsoluteUrl(baseUrl)) return [];
  if (!Number.isInteger(wpId) || wpId <= 0) return [];

  const url = `${baseUrl}/students/${wpId}/packages`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });
  if (res.status === 404) return [];
  if (!res.ok) return [];
  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: CotPackagePurchaseRowRaw[] }) : null;
    const list = (json?.data ?? []) as CotPackagePurchaseRowRaw[];
    return (Array.isArray(list) ? list : [])
      .map(normalizeCotPackagePurchaseRow)
      .filter(Boolean) as CotPackagePurchaseRow[];
  } catch {
    return [];
  }
}

/**
 * Fetch total remaining package hours for a student.
 * GET /students/{wp_id}/package-hours
 */
export async function fetchCotStudentPackageHours(wpId: number): Promise<number> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return 0;
  if (!isAbsoluteUrl(baseUrl)) return 0;
  if (!Number.isInteger(wpId) || wpId <= 0) return 0;

  const url = `${baseUrl}/students/${wpId}/package-hours`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });
  if (res.status === 404) return 0;
  if (!res.ok) return 0;
  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: { total_remaining_hours?: number | string | null } }) : null;
    const val = toIntOrNull(json?.data?.total_remaining_hours ?? null);
    return val == null || val < 0 ? 0 : val;
  } catch {
    return 0;
  }
}

/**
 * Purchase a package for a student.
 * POST /students/{wp_id}/packages/purchase
 */
export async function purchaseCotPackage(wpId: number, ameliaPackageId: number): Promise<CotPackagePurchaseRow[] | null> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  if (!Number.isInteger(wpId) || wpId <= 0) return null;
  if (!Number.isInteger(ameliaPackageId) || ameliaPackageId <= 0) return null;

  const url = `${baseUrl}/students/${wpId}/packages/purchase`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amelia_package_id: ameliaPackageId }),
    cache: 'no-store',
  });

  const status = res.status;
  const ok = res.ok;
  const text = await res.text();

  if (status === 404) return null;
  if (!ok) return null;

  try {
    const json = text ? (JSON.parse(text) as { data?: { packages?: CotPackagePurchaseRowRaw[] } }) : null;
    const list = (json?.data?.packages ?? []) as CotPackagePurchaseRowRaw[];
    return (Array.isArray(list) ? list : [])
      .map(normalizeCotPackagePurchaseRow)
      .filter(Boolean) as CotPackagePurchaseRow[];
  } catch {
    return null;
  }
}

export interface CotSubjectRow {
  id: number;
  slug: string;
  name: string;
}

interface CotSubjectRowRaw {
  id?: number | string;
  slug?: string | null;
  name?: string | null;
}

function normalizeCotSubjectRow(raw: CotSubjectRowRaw | null): CotSubjectRow | null {
  if (!raw) return null;
  const id = toIntOrNull(raw.id);
  const slug = raw.slug != null ? String(raw.slug).trim() : '';
  const name = raw.name != null ? String(raw.name).trim() : '';
  if (!id || id <= 0 || !slug || !name) return null;
  return { id, slug, name };
}

export interface CotSubjectCourseRow {
  id: number;
  subject_id: number;
  name: string;
  course_code: string;
  province: string | null;
  level: string | null;
  stream: string | null;
  pre_requisites: string | null;
  notes: string | null;
  text: string | null;
  course_slug: string;
}

interface CotSubjectCourseRowRaw {
  id?: number | string;
  subject_id?: number | string;
  name?: string | null;
  course_code?: string | null;
  province?: string | null;
  level?: string | null;
  stream?: string | null;
  pre_requisites?: string | null;
  notes?: string | null;
  text?: string | null;
  course_slug?: string | null;
}

function normalizeCotSubjectCourseRow(
  raw: CotSubjectCourseRowRaw | null
): CotSubjectCourseRow | null {
  if (!raw) return null;
  const id = toIntOrNull(raw.id);
  const subjectId = toIntOrNull(raw.subject_id);
  const name = raw.name != null ? String(raw.name).trim() : '';
  const courseCode = raw.course_code != null ? String(raw.course_code).trim() : '';
  const courseSlug = raw.course_slug != null ? String(raw.course_slug).trim() : '';
  if (!id || id <= 0 || !subjectId || subjectId <= 0 || !name || !courseCode || !courseSlug) {
    return null;
  }
  return {
    id,
    subject_id: subjectId,
    name,
    course_code: courseCode,
    province: raw.province != null ? String(raw.province) : null,
    level: raw.level != null ? String(raw.level) : null,
    stream: raw.stream != null ? String(raw.stream) : null,
    pre_requisites: raw.pre_requisites != null ? String(raw.pre_requisites) : null,
    notes: raw.notes != null ? String(raw.notes) : null,
    text: raw.text != null ? String(raw.text) : null,
    course_slug: courseSlug,
  };
}

/**
 * List subjects from the plugin mapping table.
 * GET /subjects
 */
export async function fetchCotSubjects(): Promise<CotSubjectRow[]> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return [];
  if (!isAbsoluteUrl(baseUrl)) return [];

  const url = `${baseUrl}/subjects`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
    cache: 'no-store',
  });
  if (res.status === 404) return [];
  if (!res.ok) return [];
  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: CotSubjectRowRaw[] }) : null;
    const data = Array.isArray(json?.data) ? json?.data : [];
    const normalized = data
      .map((r) => normalizeCotSubjectRow(r))
      .filter((s): s is CotSubjectRow => Boolean(s));
    return normalized.map((s) => ({ ...s, slug: toUrlSubjectSlug(s.slug) }));
  } catch {
    return [];
  }
}

/**
 * List courses for one subject.
 * GET /subjects/{subject_slug}/courses
 */
export async function fetchCotCoursesBySubjectSlug(
  subjectSlug: string
): Promise<CotSubjectCourseRow[]> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return [];
  if (!isAbsoluteUrl(baseUrl)) return [];
  const slug = toDbSubjectSlug(subjectSlug);
  if (!slug) return [];

  const url = `${baseUrl}/subjects/${encodeURIComponent(slug)}/courses`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
    cache: 'no-store',
  });
  if (res.status === 404) return [];
  if (!res.ok) return [];
  const text = await res.text();
  try {
    const json = text
      ? (JSON.parse(text) as { data?: CotSubjectCourseRowRaw[] })
      : null;
    const data = Array.isArray(json?.data) ? json?.data : [];
    return data
      .map((r) => normalizeCotSubjectCourseRow(r))
      .filter(Boolean) as CotSubjectCourseRow[];
  } catch {
    return [];
  }
}

/**
 * Fetch a single course by subject + course_slug.
 * GET /subjects/{subject_slug}/courses/{course_slug}
 */
export async function fetchCotCourseBySubjectAndSlug(
  subjectSlug: string,
  courseSlug: string
): Promise<CotSubjectCourseRow | null> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  const s = toDbSubjectSlug(subjectSlug);
  const c = String(courseSlug ?? '').trim();
  if (!s || !c) return null;

  const url = `${baseUrl}/subjects/${encodeURIComponent(s)}/courses/${encodeURIComponent(c)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) return null;
  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: CotSubjectCourseRowRaw }) : null;
    return normalizeCotSubjectCourseRow(json?.data ?? null);
  } catch {
    return null;
  }
}

/**
 * Fetch one course row by course_code.
 * GET /courses/by-code/{course_code}
 */
export async function fetchCotCourseByCode(
  courseCode: string
): Promise<CotSubjectCourseRow | null> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  const code = String(courseCode ?? '').trim();
  if (!code) return null;
  const url = `${baseUrl}/courses/by-code/${encodeURIComponent(code)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) return null;
  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: CotSubjectCourseRowRaw }) : null;
    return normalizeCotSubjectCourseRow(json?.data ?? null);
  } catch {
    return null;
  }
}

/**
 * Create a row in COT bookings table.
 * POST /bookings
 */
export async function createCotBooking(
  payload: CotBookingWritePayload
): Promise<CotBookingRow | null> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  if (!Number.isInteger(payload.amelia_booking) || payload.amelia_booking <= 0) {
    throw new Error('Invalid amelia_booking id');
  }

  const body: Record<string, unknown> = {
    amelia_booking: payload.amelia_booking,
  };
  if (payload.student_id !== undefined) body.student_id = payload.student_id;
  if (payload.student_first !== undefined)
    body.student_first = payload.student_first;
  if (payload.student_last !== undefined) body.student_last = payload.student_last;
  if (payload.course_code !== undefined) body.course_code = payload.course_code;
  if (payload.professor_id !== undefined) body.professor_id = payload.professor_id;
  if (payload.notes !== undefined) body.notes = payload.notes;
  if (payload.professor_notes !== undefined)
    body.professor_notes = payload.professor_notes;
  if (payload.is_paid_with_tokens !== undefined) {
    body.is_paid_with_tokens = payload.is_paid_with_tokens;
  }

  const url = `${baseUrl}/bookings`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `COT API booking create failed (${res.status}): ${text.slice(0, 200)}`
    );
  }

  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: CotBookingRowRaw }) : null;
    return normalizeCotBookingRow(json?.data ?? null);
  } catch {
    throw new Error(`COT API returned invalid JSON: ${text.slice(0, 100)}`);
  }
}

/**
 * Fetch sessions (appointments/bookings) for a student by WordPress user id.
 * GET /students/{wp_id}/sessions?start_date=&end_date= (plugin resolves amelia_id and reads Amelia DB).
 */
export async function fetchStudentSessionsByWpId(
  wpId: number,
  startDate: string,
  endDate: string
): Promise<CotStudentSessionRow[]> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return [];
  if (!isAbsoluteUrl(baseUrl)) return [];
  if (!Number.isInteger(wpId) || wpId <= 0) return [];

  const params = new URLSearchParams({
    start_date: startDate,
    end_date: endDate,
  });
  const url = `${baseUrl}/students/${wpId}/sessions?${params.toString()}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  });

  if (res.status === 404) return [];
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `COT API student sessions fetch failed (${res.status}): ${text.slice(0, 200)}`
    );
  }

  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: CotStudentSessionRow[] }) : null;
    const data = json?.data;
    return Array.isArray(data) ? data : [];
  } catch {
    throw new Error(`COT API returned invalid JSON: ${text.slice(0, 100)}`);
  }
}

export interface CotProfessorUpdate {
  about?: string | null;
  about_session?: string | null;
  background?: string | null;
  price?: number | null;
}

/**
 * Update a professor in the COT table (PATCH /professors/{id}).
 * Sends only provided fields and returns the updated row.
 */
export async function updateCotProfessorById(
  id: number,
  data: CotProfessorUpdate
): Promise<CotProfessor | null> {
  const { baseUrl, authHeader } = getCotConfig();
  if (!baseUrl || !authHeader) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  if (!Number.isInteger(id) || id <= 0) return null;

  const body: Record<string, unknown> = {};
  if (data.about !== undefined) body.about = data.about;
  if (data.about_session !== undefined) body.about_session = data.about_session;
  if (data.background !== undefined) body.background = data.background;
  if (data.price !== undefined) body.price = data.price;

  if (Object.keys(body).length === 0) {
    return fetchCotProfessorById(id);
  }

  const url = `${baseUrl}/professors/${id}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `COT API professor update failed (${res.status}): ${text.slice(0, 200)}`
    );
  }

  const text = await res.text();
  try {
    const json = text ? (JSON.parse(text) as { data?: CotProfessorRaw }) : null;
    return normalizeCotProfessor(json?.data ?? null);
  } catch {
    throw new Error(`COT API returned invalid JSON: ${text.slice(0, 100)}`);
  }
}

