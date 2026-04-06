/**
 * Internal Amelia API client for the persistence layer.
 * Server-side only. Uses WP_ENDPOINT and AMELIA_API_KEY from env.
 */
import type { Professor } from '@/lib/book-session/types';

const AMELIA_API_PATH =
  '/wp-admin/admin-ajax.php?action=wpamelia_api&call=/api/v1';

function unwrapEnv(value: string): string {
  const s = value.trim();
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    return s.slice(1, -1).trim();
  }
  return s;
}

export function getAmeliaConfig(): {
  baseUrl: string;
  apiKey: string;
  wpOrigin: string;
} {
  const wpEndpoint = unwrapEnv(process.env.WP_ENDPOINT ?? '').replace(
    /\/$/,
    ''
  );
  const apiKey = unwrapEnv(process.env.AMELIA_API_KEY ?? '');
  const baseUrl =
    wpEndpoint && apiKey ? `${wpEndpoint}${AMELIA_API_PATH}` : '';
  return { baseUrl, apiKey, wpOrigin: wpEndpoint };
}

function isAbsoluteUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function looksLikeHtml(text: string): boolean {
  const t = text.trim();
  return t.startsWith('<!') || t.includes('</html>') || t.includes('<html');
}

/** Amelia sometimes returns 500 with this message even when the appointment was created (WordPress shows it). */
function isAmelia500AppointmentCreatedSuccess(status: number, message: string): boolean {
  if (status !== 500) return false;
  const m = (message || '').trim();
  return (
    m.includes('Data not found in AmeliaBooking') &&
    m.includes('AbstractRepository')
  );
}

function buildAmeliaUrl(
  baseUrl: string,
  path: string,
  queryParams?: Record<string, string | number | (string | number)[]>
): string {
  const url = new URL(baseUrl);
  const call = url.searchParams.get('call') ?? '/api/v1';
  const callValue = `${call.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
  const base = `${url.origin}${url.pathname}`;
  const params: string[] = [];
  url.searchParams.forEach((value, key) => {
    if (key === 'call') params.push(`call=${callValue}`);
    else params.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
  });
  if (!url.searchParams.has('call')) params.push(`call=${callValue}`);
  if (queryParams) {
    for (const [key, val] of Object.entries(queryParams)) {
      if (Array.isArray(val)) {
        val.forEach((v) => params.push(`${encodeURIComponent(key)}[]=${encodeURIComponent(String(v))}`));
      } else {
        params.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(val))}`);
      }
    }
  }
  return `${base}?${params.join('&')}`;
}

interface AmeliaProviderRow {
  id?: number;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  countryPhoneIso?: string;
  pictureFullPath?: string | null;
  pictureThumbPath?: string | null;
  description?: string | null;
  descriptionHtml?: string | null;
  workingHours?: unknown;
  weekDayList?: unknown;
  specialDayList?: unknown;
  dayOffList?: unknown;
  googleCalendar?: unknown;
  outlookCalendar?: unknown;
  locationId?: unknown;
  note?: unknown;
  externalId?: unknown;
  type?: unknown;
  status?: unknown;
  [key: string]: unknown;
}

export type AmeliaWeekdayKey =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export type AmeliaWorkingHoursInterval = {
  startTime: string; // HH:mm
  endTime: string; // HH:mm
};

export type AmeliaWorkingHours = Record<AmeliaWeekdayKey, AmeliaWorkingHoursInterval[]>;

const WEEKDAYS: AmeliaWeekdayKey[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

function isHHMM(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const s = value.trim();
  return /^\d{2}:\d{2}$/.test(s);
}

/**
 * Convert Amelia time values like `09:00:00` to `HH:mm`.
 * Amelia sometimes returns `24:00:00` as an inclusive end; HTML time input doesn't accept that,
 * so we clamp it to `23:59`.
 */
function parseAmeliaTimeToHHMM(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (!s) return null;

  const match = s.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;

  const hh = Number.parseInt(match[1] ?? '', 10);
  const mm = Number.parseInt(match[2] ?? '', 10);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;

  if (hh === 24 && mm === 0) return '23:59';
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;

  return `${match[1]}:${match[2]}`;
}

function hhmmToMinutes(hhmm: string): number | null {
  if (!isHHMM(hhmm)) return null;
  const [hStr, mStr] = hhmm.split(':');
  const h = Number.parseInt(hStr, 10);
  const m = Number.parseInt(mStr, 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function normalizeWorkingHours(raw: unknown): AmeliaWorkingHours {
  const empty: AmeliaWorkingHours = {
    monday: [],
    tuesday: [],
    wednesday: [],
    thursday: [],
    friday: [],
    saturday: [],
    sunday: [],
  };
  if (!raw || typeof raw !== 'object') return empty;

  const obj = raw as Record<string, unknown>;

  // Amelia provider shape: `weekDayList: [{ dayIndex, startTime, endTime, periodList: [...] }, ...]`
  if (Array.isArray(obj.weekDayList)) {
    const dayIndexToKey: Record<number, AmeliaWeekdayKey> = {
      1: 'monday',
      2: 'tuesday',
      3: 'wednesday',
      4: 'thursday',
      5: 'friday',
      6: 'saturday',
      7: 'sunday',
    };

    for (const wd of obj.weekDayList) {
      if (!wd || typeof wd !== 'object') continue;
      const rec = wd as Record<string, unknown>;

      const dayIndexRaw = rec.dayIndex;
      const dayIndex =
        typeof dayIndexRaw === 'number'
          ? dayIndexRaw
          : typeof dayIndexRaw === 'string'
            ? Number.parseInt(dayIndexRaw, 10)
            : NaN;
      if (!Number.isFinite(dayIndex) || !(dayIndex in dayIndexToKey)) continue;
      const dayKey = dayIndexToKey[dayIndex];

      const intervals: AmeliaWorkingHoursInterval[] = [];

      const periodListRaw = rec.periodList;
      const periods = Array.isArray(periodListRaw) ? periodListRaw : null;

      if (periods && periods.length > 0) {
        for (const p of periods) {
          if (!p || typeof p !== 'object') continue;
          const pRec = p as Record<string, unknown>;
          const start = parseAmeliaTimeToHHMM(pRec.startTime);
          const end = parseAmeliaTimeToHHMM(pRec.endTime);
          if (!start || !end) continue;

          const startMins = hhmmToMinutes(start);
          const endMins = hhmmToMinutes(end);
          if (startMins == null || endMins == null) continue;
          if (endMins <= startMins) continue;

          intervals.push({ startTime: start, endTime: end });
        }
      } else {
        const start = parseAmeliaTimeToHHMM(rec.startTime);
        const end = parseAmeliaTimeToHHMM(rec.endTime);
        if (!start || !end) continue;

        const startMins = hhmmToMinutes(start);
        const endMins = hhmmToMinutes(end);
        if (startMins == null || endMins == null) continue;
        if (endMins <= startMins) continue;

        intervals.push({ startTime: start, endTime: end });
      }

      if (intervals.length > 0) {
        empty[dayKey] = empty[dayKey].concat(intervals);
      }
    }

    return empty;
  }

  // Fallback internal shape: `{ monday: [{startTime:'09:00', endTime:'17:00'}], ... }`
  for (const day of WEEKDAYS) {
    const val = obj[day];
    if (!Array.isArray(val)) continue;
    const intervals: AmeliaWorkingHoursInterval[] = [];
    for (const it of val) {
      if (!it || typeof it !== 'object') continue;
      const rec = it as Record<string, unknown>;
      const start = rec.startTime;
      const end = rec.endTime;
      if (!isHHMM(start) || !isHHMM(end)) continue;
      const startMins = hhmmToMinutes(start);
      const endMins = hhmmToMinutes(end);
      if (startMins == null || endMins == null) continue;
      if (endMins <= startMins) continue;
      intervals.push({ startTime: start, endTime: end });
    }
    empty[day] = intervals;
  }

  return empty;
}

function resolveAvatar(path: string | null | undefined, wpOrigin: string): string | null {
  if (!path || typeof path !== 'string' || !path.trim()) return null;
  const trimmed = path.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (!wpOrigin) return trimmed;
  try {
    return new URL(trimmed, wpOrigin + '/').href;
  } catch {
    return trimmed;
  }
}

function mapProviderToProfessor(row: AmeliaProviderRow, wpOrigin: string): Professor {
  const avatar =
    resolveAvatar(row.pictureFullPath, wpOrigin) ??
    resolveAvatar(row.pictureThumbPath, wpOrigin) ??
    null;
  const description =
    (typeof row.description === 'string' && row.description.trim()) ||
    (typeof row.descriptionHtml === 'string' && row.descriptionHtml.trim())
      ? (row.description ?? row.descriptionHtml ?? '')
          .replace(/<[^>]+>/g, '')
          .trim()
      : null;
  const phone =
    (typeof row.phone === 'string' && row.phone.trim()) ||
    (typeof row.countryPhoneIso === 'string' && row.countryPhoneIso.trim())
      ? (row.phone ?? row.countryPhoneIso ?? '').trim()
      : undefined;
  return {
    id: String(row.id ?? ''),
    firstName: row.firstName ?? '',
    lastName: row.lastName ?? '',
    avatar,
    description,
    email: typeof row.email === 'string' && row.email.trim() ? row.email.trim() : undefined,
    phone: phone || undefined,
  };
}

/**
 * Fetch providers (professors/tutors) from Amelia API GET /users/providers.
 * Returns empty array if config missing or fetch fails.
 */
export async function fetchProviders(): Promise<Professor[]> {
  const { baseUrl, apiKey, wpOrigin } = getAmeliaConfig();
  if (!baseUrl || !apiKey) return [];
  if (!isAbsoluteUrl(baseUrl)) return [];

  const url = buildAmeliaUrl(baseUrl, 'users/providers');
  const res = await fetch(url, {
    method: 'GET',
    headers: { Amelia: apiKey },
  });
  const text = await res.text();
  if (looksLikeHtml(text) || !res.ok) return [];

  let json: {
    data?: { providers?: AmeliaProviderRow[]; users?: AmeliaProviderRow[] };
    providers?: AmeliaProviderRow[];
  };
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    return [];
  }
  const list =
    json?.data?.users ?? json?.data?.providers ?? json?.providers ?? [];
  const rows = Array.isArray(list) ? list : [];
  return rows
    .map((row) => mapProviderToProfessor(row, wpOrigin))
    .filter((p) => p.id);
}

/**
 * Fetch a single provider by Amelia id (GET /users/providers/:id).
 * Used for professor detail page. Returns null if not found or fetch fails.
 */
export async function fetchProviderById(providerId: string): Promise<Professor | null> {
  const { baseUrl, apiKey, wpOrigin } = getAmeliaConfig();
  if (!baseUrl || !apiKey || !providerId.trim()) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;

  const url = buildAmeliaUrl(baseUrl, `users/providers/${encodeURIComponent(providerId.trim())}`);
  const res = await fetch(url, {
    method: 'GET',
    headers: { Amelia: apiKey },
  });
  const text = await res.text();
  if (looksLikeHtml(text) || !res.ok) return null;

  let json: { data?: { user?: AmeliaProviderRow } };
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    return null;
  }
  const row = json?.data?.user;
  if (!row || typeof row !== 'object') return null;

  return mapProviderToProfessor(row, wpOrigin);
}

/**
 * Fetch working hours for a single provider.
 * GET /users/providers/:id and returns `workingHours` normalized.
 */
export async function fetchProviderWorkingHours(
  providerId: number
): Promise<AmeliaWorkingHours | null> {
  const { baseUrl, apiKey } = getAmeliaConfig();
  if (!baseUrl || !apiKey) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  if (!Number.isInteger(providerId) || providerId <= 0) return null;

  const url = buildAmeliaUrl(baseUrl, `users/providers/${providerId}`);
  const res = await fetch(url, {
    method: 'GET',
    headers: { Amelia: apiKey },
  });
  const text = await res.text();
  if (looksLikeHtml(text) || !res.ok) return null;

  let json: { data?: { user?: AmeliaProviderRow }; user?: AmeliaProviderRow };
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    return null;
  }
  const row = json?.data?.user ?? json?.user ?? null;
  if (!row || typeof row !== 'object') return null;
  return normalizeWorkingHours(row);
}

/**
 * Update working hours for a provider.
 * POST /users/providers/:id with `{ weekDayList, specialDayList, dayOffList, ... }`.
 */
export async function updateProviderWorkingHours(
  providerId: number,
  workingHours: AmeliaWorkingHours
): Promise<AmeliaWorkingHours | null> {
  const { baseUrl, apiKey } = getAmeliaConfig();
  if (!baseUrl || !apiKey) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;
  if (!Number.isInteger(providerId) || providerId <= 0) return null;

  const providerUrl = buildAmeliaUrl(baseUrl, `users/providers/${providerId}`);

  // Amelia update is not limited to `workingHours`; it expects a provider payload with `weekDayList`.
  // We fetch the provider first and then replace only the weekly intervals we manage.
  const getRes = await fetch(providerUrl, {
    method: 'GET',
    headers: { Amelia: apiKey },
  });
  const getText = await getRes.text();
  if (looksLikeHtml(getText) || !getRes.ok) return null;

  let json: { data?: { user?: AmeliaProviderRow }; user?: AmeliaProviderRow };
  try {
    json = getText ? (JSON.parse(getText) as { data?: { user?: AmeliaProviderRow }; user?: AmeliaProviderRow }) : {};
  } catch {
    return null;
  }
  const rawRow = json?.data?.user ?? json?.user ?? null;
  if (!rawRow || typeof rawRow !== 'object') return null;

  const dayKeyToIndex: Record<AmeliaWeekdayKey, number> = {
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
    sunday: 7,
  };

  const toAmeliaTime = (hhmm: string): string => `${hhmm}:00`;

  const weekDayList: Array<Record<string, unknown>> = [];
  for (const day of WEEKDAYS) {
    for (const interval of workingHours[day] ?? []) {
      if (!isHHMM(interval.startTime) || !isHHMM(interval.endTime)) continue;

      const startTime = toAmeliaTime(interval.startTime);
      const endTime = toAmeliaTime(interval.endTime);

      weekDayList.push({
        id: null,
        dayIndex: dayKeyToIndex[day],
        startTime,
        endTime,
        timeOutList: [],
        periodList: [
          {
            id: null,
            startTime,
            endTime,
            locationId: null,
            periodServiceList: [],
            periodLocationList: [],
          },
        ],
      });
    }
  }

  const payload: Record<string, unknown> = {
    // Keep the provider update payload broad so Amelia doesn't reject missing fields.
    type: rawRow.type ?? 'provider',
    status: rawRow.status ?? 'visible',
    firstName: rawRow.firstName ?? '',
    lastName: rawRow.lastName ?? '',
    email: rawRow.email ?? '',
    externalId: (rawRow as Record<string, unknown>).externalId ?? '',
    locationId: (rawRow as Record<string, unknown>).locationId ?? null,
    phone: rawRow.phone ?? '',
    countryPhoneIso: rawRow.countryPhoneIso ?? '',
    googleCalendar: (rawRow as Record<string, unknown>).googleCalendar ?? [],
    outlookCalendar: (rawRow as Record<string, unknown>).outlookCalendar ?? [],
    note: (rawRow as Record<string, unknown>).note ?? '',
    description: rawRow.description ?? '',
    pictureFullPath: rawRow.pictureFullPath ?? '',
    pictureThumbPath: rawRow.pictureThumbPath ?? '',
    serviceList: (rawRow as Record<string, unknown>).serviceList ?? [],
    weekDayList,
    specialDayList: Array.isArray((rawRow as Record<string, unknown>).specialDayList)
      ? (rawRow as Record<string, unknown>).specialDayList
      : [],
    dayOffList: Array.isArray((rawRow as Record<string, unknown>).dayOffList)
      ? (rawRow as Record<string, unknown>).dayOffList
      : [],
    sendEmployeePanelAccessEmail:
      (rawRow as Record<string, unknown>).sendEmployeePanelAccessEmail ?? true,
    descriptionHtml: (rawRow as Record<string, unknown>).descriptionHtml ?? '',
  };

  const res = await fetch(providerUrl, {
    method: 'POST',
    headers: { Amelia: apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  if (looksLikeHtml(text)) return null;

  if (!res.ok) {
    let msg = text.slice(0, 200);
    try {
      const parsed = text ? (JSON.parse(text) as { message?: string }) : null;
      if (parsed?.message) msg = parsed.message;
    } catch {
      // ignore
    }
    throw new Error(`Amelia provider update failed (${res.status}): ${msg}`);
  }

  return fetchProviderWorkingHours(providerId);
}

/** Amelia service from GET /services */
export interface AmeliaService {
  id: number;
  name: string;
  duration?: number;
  employees?: { id: number; firstName?: string; lastName?: string; picture?: string }[];
}

/** Amelia location from GET /locations */
export interface AmeliaLocation {
  id: number;
  name?: string;
  status?: string;
}

/**
 * Fetch services from Amelia API GET /services.
 * Returns empty array if config missing or fetch fails.
 */
export async function fetchServices(): Promise<AmeliaService[]> {
  const { baseUrl, apiKey } = getAmeliaConfig();
  if (!baseUrl || !apiKey) return [];
  if (!isAbsoluteUrl(baseUrl)) return [];

  const url = buildAmeliaUrl(baseUrl, 'services');
  const res = await fetch(url, {
    method: 'GET',
    headers: { Amelia: apiKey },
  });
  const text = await res.text();
  if (looksLikeHtml(text) || !res.ok) return [];

  let json: { data?: { services?: AmeliaService[] }; services?: AmeliaService[] };
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    return [];
  }
  const list = json?.data?.services ?? json?.services ?? [];
  return Array.isArray(list) ? list : [];
}

/**
 * Fetch locations from Amelia API GET /locations.
 * Returns empty array if config missing or fetch fails.
 */
export async function fetchLocations(): Promise<AmeliaLocation[]> {
  const { baseUrl, apiKey } = getAmeliaConfig();
  if (!baseUrl || !apiKey) return [];
  if (!isAbsoluteUrl(baseUrl)) return [];

  const url = buildAmeliaUrl(baseUrl, 'locations');
  const res = await fetch(url, {
    method: 'GET',
    headers: { Amelia: apiKey },
  });
  const text = await res.text();
  if (looksLikeHtml(text) || !res.ok) return [];

  let json: { data?: { locations?: AmeliaLocation[] }; locations?: AmeliaLocation[] };
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    return [];
  }
  const list = json?.data?.locations ?? json?.locations ?? [];
  return Array.isArray(list) ? list : [];
}

/** Amelia customer from GET /users/customers/:id */
export interface AmeliaCustomer {
  id: number;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  status?: string;
  type?: string;
  /** WordPress user ID when customer is linked to a WP user */
  externalId?: number | null;
  birthday?: string | null;
  pictureFullPath?: string | null;
  pictureThumbPath?: string | null;
}

/** Payload for POST /users/customers/:id (send only fields to change) */
export interface AmeliaCustomerUpdate {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  countryPhoneIso?: string;
  birthday?: string; // YYYY-MM-DD
  externalId?: number | null;
}

/**
 * Fetch a single customer from Amelia API GET /users/customers/:id.
 * Returns null if config missing, fetch fails, or customer not found.
 */
export async function fetchCustomerById(customerId: number): Promise<AmeliaCustomer | null> {
  const { baseUrl, apiKey } = getAmeliaConfig();
  if (!baseUrl || !apiKey) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;

  const url = buildAmeliaUrl(baseUrl, `users/customers/${customerId}`);
  const res = await fetch(url, {
    method: 'GET',
    headers: { Amelia: apiKey },
  });
  const text = await res.text();
  if (looksLikeHtml(text) || !res.ok) return null;

  let json: { data?: { user?: AmeliaCustomer }; user?: AmeliaCustomer };
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    return null;
  }
  const user = json?.data?.user ?? json?.user ?? null;
  return user && typeof user.id === 'number' ? user : null;
}

/**
 * Update a customer via Amelia API POST /users/customers/:id.
 * Send only the properties to change. Returns updated customer or null on failure.
 */
export async function updateCustomer(
  customerId: number,
  data: AmeliaCustomerUpdate
): Promise<AmeliaCustomer | null> {
  const { baseUrl, apiKey } = getAmeliaConfig();
  if (!baseUrl || !apiKey) return null;
  if (!isAbsoluteUrl(baseUrl)) return null;

  const body: Record<string, unknown> = {};
  if (data.firstName !== undefined) body.firstName = data.firstName;
  if (data.lastName !== undefined) body.lastName = data.lastName;
  if (data.email !== undefined) body.email = data.email;
  if (data.phone !== undefined) body.phone = data.phone;
  if (data.countryPhoneIso !== undefined) body.countryPhoneIso = data.countryPhoneIso;
  if (data.birthday !== undefined) body.birthday = data.birthday;
  if (data.externalId !== undefined) body.externalId = data.externalId;

  if (Object.keys(body).length === 0) {
    return fetchCustomerById(customerId);
  }

  const url = buildAmeliaUrl(baseUrl, `users/customers/${customerId}`);
  const res = await fetch(url, {
    method: 'POST',
    headers: { Amelia: apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (looksLikeHtml(text)) return null;

  let json: { data?: { user?: AmeliaCustomer }; user?: AmeliaCustomer };
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    return null;
  }
  if (!res.ok) {
    const msg =
      (typeof (json as { message?: string }).message === 'string'
        ? (json as { message?: string }).message
        : '') || text.slice(0, 200);
    throw new Error(`Amelia customer update failed (${res.status}): ${msg}`);
  }
  const user = json?.data?.user ?? json?.user ?? null;
  return user && typeof user.id === 'number' ? user : null;
}

/**
 * Fetch providers filtered by service (GET /users/providers?services[]=id).
 * Returns empty array if config missing or fetch fails.
 */
export async function fetchProvidersByService(serviceId: number): Promise<Professor[]> {
  const { baseUrl, apiKey, wpOrigin } = getAmeliaConfig();
  if (!baseUrl || !apiKey) return [];
  if (!isAbsoluteUrl(baseUrl)) return [];

  const url = buildAmeliaUrl(baseUrl, 'users/providers', { services: [serviceId] });
  const res = await fetch(url, {
    method: 'GET',
    headers: { Amelia: apiKey },
  });
  const text = await res.text();
  if (looksLikeHtml(text) || !res.ok) return [];

  let json: {
    data?: { providers?: AmeliaProviderRow[]; users?: AmeliaProviderRow[] };
    providers?: AmeliaProviderRow[];
  };
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    return [];
  }
  const list =
    json?.data?.users ?? json?.data?.providers ?? json?.providers ?? [];
  const rows = Array.isArray(list) ? list : [];
  return rows
    .map((row) => mapProviderToProfessor(row, wpOrigin))
    .filter((p) => p.id);
}

/** Inline customer for POST /bookings when not using existing customerId */
export interface CreateBookingCustomer {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
}

/** Payload for POST /bookings (create appointment) */
export interface CreateBookingPayload {
  serviceId: number;
  providerId: number;
  bookingStart: string; // YYYY-MM-DD HH:mm
  /** Existing Amelia customer id; omit when using inline customer. */
  customerId?: number | null;
  /** Inline customer (creates customer on booking); use when customerId is not set. */
  customer?: CreateBookingCustomer;
  duration?: number; // seconds
  internalNotes?: string;
  locale?: string;
  timeZone?: string;
  recurring?: Array<Record<string, unknown>>;
  runInstantPostBookingActions?: boolean;
}

/** Result from successful booking */
export interface CreateBookingResult {
  appointmentId?: number;
  bookingId?: number;
  message?: string;
}

interface AmeliaApiErrorBody {
  message?: string;
  error?: string;
  errors?: unknown;
  data?: unknown;
}

function parseAmeliaResponse(text: string): AmeliaApiErrorBody {
  try {
    return text ? (JSON.parse(text) as AmeliaApiErrorBody) : {};
  } catch {
    throw new Error(
      `Amelia returned invalid JSON response: ${text.slice(0, 240) || '<empty>'}`
    );
  }
}

const MAX_RESPONSE_IN_ERROR = 800;

function toErrorMessage(
  status: number,
  statusText: string,
  payload: AmeliaApiErrorBody,
  rawResponse?: string
): string {
  let msg: string;
  if (typeof payload.message === 'string' && payload.message.trim()) {
    msg = `${payload.message.trim()} (HTTP ${status})`;
  } else if (typeof payload.error === 'string' && payload.error.trim()) {
    msg = `${payload.error.trim()} (HTTP ${status})`;
  } else {
    msg = `Amelia booking failed (${status} ${statusText || 'Unknown error'})`;
  }
  if (rawResponse != null && rawResponse.length > 0) {
    const safe = rawResponse.length > MAX_RESPONSE_IN_ERROR
      ? rawResponse.slice(0, MAX_RESPONSE_IN_ERROR) + '...'
      : rawResponse;
    msg += ` | Amelia response: ${safe}`;
  }
  return msg;
}

function extractBookingResult(payload: AmeliaApiErrorBody): CreateBookingResult | null {
  const data = (payload.data ?? {}) as Record<string, unknown>;
  const appointment = (data.appointment ?? null) as
    | { id?: number; bookings?: { id?: number }[] }
    | null;
  const booking = (data.booking ?? null) as { id?: number; appointmentId?: number } | null;
  const appointmentIdFromAppointment =
    appointment && typeof appointment.id === 'number' ? appointment.id : undefined;
  const bookingIdFromBooking =
    booking && typeof booking.id === 'number' ? booking.id : undefined;
  const bookingIdFromAppointment = Array.isArray(appointment?.bookings)
    ? appointment?.bookings?.[0]?.id
    : undefined;
  const resolvedBookingId =
    typeof bookingIdFromBooking === 'number'
      ? bookingIdFromBooking
      : typeof bookingIdFromAppointment === 'number'
        ? bookingIdFromAppointment
        : undefined;
  const resolvedAppointmentId =
    typeof appointmentIdFromAppointment === 'number'
      ? appointmentIdFromAppointment
      : booking && typeof booking.appointmentId === 'number'
        ? booking.appointmentId
        : undefined;
  if (
    typeof resolvedBookingId !== 'number' &&
    typeof resolvedAppointmentId !== 'number'
  ) {
    return null;
  }
  return {
    appointmentId: resolvedAppointmentId ?? resolvedBookingId,
    bookingId: resolvedBookingId ?? resolvedAppointmentId,
    message:
      typeof payload.message === 'string' && payload.message.trim()
        ? payload.message
        : 'Booking created',
  };
}

async function markBookingSuccess(
  baseUrl: string,
  apiKey: string,
  bookingId: number
): Promise<void> {
  const url = buildAmeliaUrl(baseUrl, `bookings/success/${bookingId}`);
  const res = await fetch(url, {
    method: 'POST',
    headers: { Amelia: apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const text = await res.text();
  if (looksLikeHtml(text)) {
    throw new Error(
      `Amelia bookings/success returned HTML for booking ${bookingId} (HTTP ${res.status})`
    );
  }
  const parsed = parseAmeliaResponse(text);
  if (!res.ok) {
    const message = (typeof parsed.message === 'string' ? parsed.message : '').trim();
    const messageOrRaw = message || text;
    if (isAmelia500AppointmentCreatedSuccess(res.status, messageOrRaw)) {
      return;
    }
    throw new Error(toErrorMessage(res.status, res.statusText, parsed, text));
  }
}

/**
 * Create an appointment booking via Amelia POST /bookings.
 * Uses customerId when provided (existing customer); otherwise creates customer inline.
 */
export async function createBooking(payload: CreateBookingPayload): Promise<CreateBookingResult> {

  const { baseUrl, apiKey } = getAmeliaConfig();
  if (!baseUrl || !apiKey) {
    throw new Error('Amelia API not configured');
  }
  if (!isAbsoluteUrl(baseUrl)) {
    throw new Error('Invalid Amelia endpoint');
  }

  const hasExistingCustomer =
    payload.customerId != null && Number.isInteger(payload.customerId) && payload.customerId > 0;
  const hasInlineCustomer =
    payload.customer &&
    typeof payload.customer.firstName === 'string' &&
    typeof payload.customer.lastName === 'string' &&
    typeof payload.customer.email === 'string';
  if (!hasExistingCustomer && !hasInlineCustomer) {
    throw new Error(
      'Amelia booking requires either a valid customerId (existing customer) or customer (firstName, lastName, email).'
    );
  }
  if (!Number.isInteger(payload.providerId) || payload.providerId <= 0) {
    throw new Error('Amelia booking requires a valid providerId');
  }
  if (!Number.isInteger(payload.serviceId) || payload.serviceId <= 0) {
    throw new Error('Amelia booking requires a valid serviceId');
  }

  // Match working cURL exactly: only these top-level keys (no internalNotes, locale, timeZone, recurring, runInstantPostBookingActions).
  const body: Record<string, unknown> = {
    type: 'appointment',
    bookings: [] as Record<string, unknown>[],
    payment: { gateway: 'onSite', currency: 'CAD', data: {} },
    bookingStart: payload.bookingStart,
    notifyParticipants: 1,
    locationId: 1,
    providerId: payload.providerId,
    serviceId: payload.serviceId,
  };

  const bookingItem: Record<string, unknown> = {
    deposit: true,
    locale: 'en_US',
    utcOffset: null,
    persons: 1,
  };

  if (hasExistingCustomer && payload.customerId != null) {
    bookingItem.customerId = payload.customerId;
  } else if (hasInlineCustomer && payload.customer) {
    bookingItem.customerId = null;
    bookingItem.customer = {
      firstName: payload.customer.firstName,
      lastName: payload.customer.lastName,
      email: payload.customer.email,
      phone: payload.customer.phone ?? '',
      countryPhoneIso: '',
      externalId: null,
      translations: null,
    };
  }

  body.bookings = [bookingItem];

  const url = buildAmeliaUrl(baseUrl, 'bookings');
  const res = await fetch(url, {
    method: 'POST',
    headers: { Amelia: apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (looksLikeHtml(text)) {
    throw new Error(
      `Amelia API returned HTML instead of JSON (HTTP ${res.status})`
    );
  }
  const parsed = parseAmeliaResponse(text);
  if (!res.ok) {
    const message = (typeof parsed.message === 'string' ? parsed.message : '').trim();
    const messageOrRaw = message || text;
    const treatAsSuccess = isAmelia500AppointmentCreatedSuccess(
      res.status,
      messageOrRaw
    );
    if (treatAsSuccess) {
      return { message: 'Booking created' };
    }
    throw new Error(toErrorMessage(res.status, res.statusText, parsed, text));
  }
  // Amelia can return 200 with application-level errors (e.g. time slot no longer available)
  const dataObj = parsed.data && typeof parsed.data === 'object' ? (parsed.data as Record<string, unknown>) : {};
  if (dataObj.timeSlotUnavailable === true) {
    const msg = (typeof parsed.message === 'string' && parsed.message.trim()) || 'Time slot is unavailable';
    throw new Error(msg);
  }
  const result = extractBookingResult(parsed);
  if (!result) {
    throw new Error(
      `Amelia booking response missing booking identifiers: ${text.slice(0, 300)}`
    );
  }

  if (!payload.runInstantPostBookingActions && result.bookingId) {
    await markBookingSuccess(baseUrl, apiKey, result.bookingId);
  }

  return result;
}

export interface AmeliaAvailability {
  slotsByDate: Record<string, string[]>;
  minimum?: string;
  maximum?: string;
}

export interface AmeliaAppointmentBookingCustomer {
  id?: number;
  firstName?: string;
  lastName?: string;
  email?: string;
  [key: string]: unknown;
}

export interface AmeliaAppointmentBooking {
  id: number;
  customerId?: number;
  customer?: AmeliaAppointmentBookingCustomer | null;
  status?: string;
  price?: number;
  duration?: number; // seconds
  appointmentId?: number;
  [key: string]: unknown;
}

export interface AmeliaAppointment {
  id: number;
  bookingStart?: string; // "YYYY-MM-DD HH:mm:ss"
  bookingEnd?: string;
  status?: string;
  serviceId?: number;
  providerId?: number;
  locationId?: number;
  lessonSpace?: string | null;
  provider?: { firstName?: string; lastName?: string; id?: number } | null;
  service?: { name?: string; id?: number } | null;
  location?: { name?: string; id?: number } | null;
  bookings?: AmeliaAppointmentBooking[];
  [key: string]: unknown;
}

function parseAppointmentsPayload(raw: unknown): AmeliaAppointment[] {
  if (!raw || typeof raw !== 'object') return [];
  const data = (raw as { data?: unknown }).data;
  if (!data || typeof data !== 'object') return [];
  const appointments = (data as { appointments?: unknown }).appointments;
  if (!appointments) return [];

  // asArray=1 -> appointments is an array
  if (Array.isArray(appointments)) {
    return appointments.filter(
      (a): a is AmeliaAppointment => a && typeof (a as { id?: unknown }).id === 'number'
    );
  }

  // asArray=0 -> appointments is an object keyed by date with {date, appointments[]}
  if (appointments && typeof appointments === 'object') {
    const out: AmeliaAppointment[] = [];
    Object.values(appointments as Record<string, unknown>).forEach((bucket) => {
      if (!bucket || typeof bucket !== 'object') return;
      const list = (bucket as { appointments?: unknown }).appointments;
      if (!Array.isArray(list)) return;
      list.forEach((item) => {
        if (item && typeof (item as { id?: unknown }).id === 'number') {
          out.push(item as AmeliaAppointment);
        }
      });
    });
    return out;
  }

  return [];
}

/**
 * List appointments within a date range via Amelia API GET /appointments.
 * Docs: query param `dates=YYYY-MM-DD,YYYY-MM-DD`. Use `asArray=1` for array output.
 */
export async function fetchAppointmentsByDateRange(input: {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  page?: number;
  asArray?: boolean;
  skipProviders?: boolean;
  skipServices?: boolean;
}): Promise<AmeliaAppointment[]> {
  const { baseUrl, apiKey } = getAmeliaConfig();
  if (!baseUrl || !apiKey) return [];
  if (!isAbsoluteUrl(baseUrl)) return [];

  const dates = `${input.startDate},${input.endDate}`;
  const url = buildAmeliaUrl(baseUrl, 'appointments', {
    dates,
    page: input.page ?? 1,
    asArray: input.asArray ? 1 : 0,
    skipProviders: input.skipProviders ? 1 : 0,
    skipServices: input.skipServices ? 1 : 0,
  });

  const res = await fetch(url, {
    method: 'GET',
    headers: { Amelia: apiKey },
  });
  const text = await res.text();
  if (looksLikeHtml(text)) return [];
  if (!res.ok) {
    // Amelia GET endpoints are not consistently shaped; include raw snippet.
    throw new Error(`Amelia appointments fetch failed (${res.status}): ${text.slice(0, 200)}`);
  }

  try {
    const json = text ? (JSON.parse(text) as unknown) : null;
    return parseAppointmentsPayload(json);
  } catch {
    throw new Error(`Amelia returned invalid JSON response: ${text.slice(0, 240) || '<empty>'}`);
  }
}

export async function fetchAvailabilityByProviderAndService(input: {
  providerId: number;
  serviceId: number;
  startDate: string; // YYYY-MM-DD
  monthsLoad?: number;
  serviceDuration?: number;
}): Promise<AmeliaAvailability> {
  const { baseUrl, apiKey } = getAmeliaConfig();
  if (!baseUrl || !apiKey) return { slotsByDate: {} };
  if (!isAbsoluteUrl(baseUrl)) return { slotsByDate: {} };

  const url = buildAmeliaUrl(baseUrl, 'slots', {
    monthsLoad: input.monthsLoad ?? 1,
    locationId: 1,
    serviceId: input.serviceId,
    serviceDuration: input.serviceDuration ?? 1800,
    providerIds: [input.providerId],
    persons: 1,
    startDateTime: input.startDate,
    extras: '[]',
    group: 1,
    page: 'booking',
  });

  const res = await fetch(url, {
    method: 'GET',
    headers: { Amelia: apiKey },
  });
  const text = await res.text();
  if (looksLikeHtml(text) || !res.ok) return { slotsByDate: {} };

  let parsed: {
    data?: {
      slots?: Record<string, Record<string, unknown>>;
      minimum?: string;
      maximum?: string;
    };
  } = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    return { slotsByDate: {} };
  }
  const slots = parsed.data?.slots ?? {};
  const slotsByDate: Record<string, string[]> = {};
  Object.entries(slots).forEach(([date, times]) => {
    if (!times || typeof times !== 'object') return;
    const sortedTimes = Object.keys(times).sort((a, b) => a.localeCompare(b));
    if (sortedTimes.length > 0) slotsByDate[date] = sortedTimes;
  });
  return {
    slotsByDate,
    minimum: parsed.data?.minimum,
    maximum: parsed.data?.maximum,
  };
}

// --- Packages (catalog) ---

/** Package from Amelia GET /packages (list item). */
export interface AmeliaPackage {
  id: number;
  name: string;
  description?: string | null;
  price: number;
  status?: string;
  color?: string | null;
  bookable?: unknown[];
  [key: string]: unknown;
}

/**
 * Fetch packages from Amelia API GET /packages.
 * Returns empty array if config missing or fetch fails.
 */
export async function fetchPackages(options?: {
  page?: number;
  sort?: string;
}): Promise<AmeliaPackage[]> {
  const { baseUrl, apiKey } = getAmeliaConfig();
  if (!baseUrl || !apiKey) return [];
  if (!isAbsoluteUrl(baseUrl)) return [];

  const queryParams: Record<string, string | number> = {};
  if (options?.page != null) queryParams.page = options.page;
  if (options?.sort != null) queryParams.sort = options.sort;

  const url =
    Object.keys(queryParams).length > 0
      ? buildAmeliaUrl(baseUrl, 'packages', queryParams)
      : buildAmeliaUrl(baseUrl, 'packages');

  const res = await fetch(url, {
    method: 'GET',
    headers: { Amelia: apiKey },
  });
  const text = await res.text();
  if (looksLikeHtml(text) || !res.ok) return [];

  let json: { data?: { packages?: AmeliaPackage[] }; packages?: AmeliaPackage[] };
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    return [];
  }
  const list = json?.data?.packages ?? json?.packages ?? [];
  return Array.isArray(list) ? list : [];
}

// --- Package purchases (customer purchases) ---

/** One purchase entry from GET /package-purchases/slots (per purchase). */
export interface PackagePurchaseSlot {
  serviceId: number;
  available: number;
  total: number;
}

/** One package purchase for a customer (from slots response, flattened). */
export interface AmeliaPackagePurchase {
  packageId: number;
  packageCustomerId: number;
  purchased: string;
  slots: PackagePurchaseSlot[];
}

interface PackagePurchasesSlotsRaw {
  customerId?: number;
  packages?: Array<{
    packageId?: number;
    purchases?: Array<{
      packageCustomerId?: number;
      purchased?: string;
      purchase?: Array<{ serviceId?: number; available?: number; total?: number }>;
    }>;
  }>;
}

/**
 * Fetch package purchases for a customer via GET /package-purchases/slots?customerId=.
 * Returns empty array if config missing or fetch fails.
 */
export async function fetchPackagePurchasesByCustomer(
  customerId: number
): Promise<AmeliaPackagePurchase[]> {
  const { baseUrl, apiKey } = getAmeliaConfig();
  if (!baseUrl || !apiKey) return [];
  if (!isAbsoluteUrl(baseUrl)) return [];
  if (!Number.isFinite(customerId) || customerId <= 0) return [];

  const url = buildAmeliaUrl(baseUrl, 'package-purchases/slots', {
    customerId,
  });

  const res = await fetch(url, {
    method: 'GET',
    headers: { Amelia: apiKey },
  });
  const text = await res.text();
  if (looksLikeHtml(text) || !res.ok) return [];

  let json: { data?: PackagePurchasesSlotsRaw[] };
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    return [];
  }
  const data = json?.data;
  if (!Array.isArray(data)) return [];

  const result: AmeliaPackagePurchase[] = [];
  for (const customerBlock of data) {
    const packagesList = customerBlock?.packages;
    if (!Array.isArray(packagesList)) continue;
    for (const pkg of packagesList) {
      const packageId = typeof pkg?.packageId === 'number' ? pkg.packageId : 0;
      const purchasesList = pkg?.purchases;
      if (!Array.isArray(purchasesList)) continue;
      for (const pur of purchasesList) {
        const packageCustomerId =
          typeof pur?.packageCustomerId === 'number' ? pur.packageCustomerId : 0;
        const purchased =
          typeof pur?.purchased === 'string' ? pur.purchased : '';
        const rawSlots = Array.isArray(pur?.purchase) ? pur.purchase : [];
        const slots: PackagePurchaseSlot[] = rawSlots
          .filter(
            (s): s is { serviceId: number; available: number; total: number } =>
              typeof s?.serviceId === 'number' &&
              typeof s?.available === 'number' &&
              typeof s?.total === 'number'
          )
          .map((s) => ({
            serviceId: s.serviceId,
            available: s.available,
            total: s.total,
          }));
        result.push({
          packageId,
          packageCustomerId,
          purchased,
          slots,
        });
      }
    }
  }
  return result;
}

/**
 * Create a package purchase via Amelia POST /packages/customers.
 * Returns packageCustomerId on success; throws on failure.
 */
export async function createPackagePurchase(
  packageId: number,
  customerId: number,
  notify: boolean
): Promise<number> {
  const { baseUrl, apiKey } = getAmeliaConfig();
  if (!baseUrl || !apiKey) {
    throw new Error('Amelia API not configured');
  }
  if (!isAbsoluteUrl(baseUrl)) {
    throw new Error('Invalid Amelia endpoint');
  }
  if (!Number.isFinite(packageId) || packageId <= 0) {
    throw new Error('Invalid packageId');
  }
  if (!Number.isFinite(customerId) || customerId <= 0) {
    throw new Error('Invalid customerId');
  }

  const url = buildAmeliaUrl(baseUrl, 'packages/customers');
  const body = { packageId, customerId, notify };
  const res = await fetch(url, {
    method: 'POST',
    headers: { Amelia: apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (looksLikeHtml(text)) {
    throw new Error(
      `Amelia packages/customers returned HTML (HTTP ${res.status})`
    );
  }
  const parsed = parseAmeliaResponse(text);
  if (!res.ok) {
    throw new Error(
      toErrorMessage(res.status, res.statusText, parsed, text)
    );
  }
  const data = (parsed.data ?? {}) as { packageCustomerId?: number };
  const id = data.packageCustomerId;
  if (typeof id !== 'number' || id <= 0) {
    throw new Error(
      `Amelia packages/customers response missing packageCustomerId: ${text.slice(0, 200)}`
    );
  }
  return id;
}
