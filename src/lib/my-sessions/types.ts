export type SessionStatus = 'approved' | 'pending' | 'canceled';

export interface SessionOverview {
  date: string; // ISO string for dayjs
  time: number; // minutes from midnight
  sessionTitle: string;
  status: SessionStatus;
  paylink: string;
}

export interface SessionExpandable {
  tutorName: string;
  sessionValue: number;
  sessionTime: number; // duration in minutes
  lessonSpaceLink: string;
  location?: string;
  extrasCount?: number;
}

export interface SessionItem {
  id: string;
  /** Amelia appointment id (needed for reschedule). Present when loaded from real data. */
  appointmentId?: number;
  overview: SessionOverview;
  expandable: SessionExpandable;
}

export interface SessionsFilterParams {
  startDate?: string;
  endDate?: string;
  serviceId?: number;
  employeeId?: number;
  locationId?: number;
}
