/**
 * Service for fetching and managing sessions
 * Placeholder for API integration
 */

import type { SessionItem, SessionsFilterParams } from './types';

/** Mock sessions data - replace with actual API calls */
const mockSessions: SessionItem[] = [
  {
    id: '1',
    overview: {
      date: '2026-03-15',
      time: 540, // 9:00 AM
      sessionTitle: 'Session with John Doe',
      status: 'approved',
      paylink: '',
    },
    expandable: {
      tutorName: 'John Doe',
      sessionValue: 50,
      sessionTime: 60,
      lessonSpaceLink: 'https://lesson-space.example.com/session/1',
      location: 'Online',
      extrasCount: 0,
    },
  },
  {
    id: '2',
    overview: {
      date: '2026-03-16',
      time: 600, // 10:00 AM
      sessionTitle: 'Session with Sarah Smith',
      status: 'pending',
      paylink: '',
    },
    expandable: {
      tutorName: 'Sarah Smith',
      sessionValue: 60,
      sessionTime: 60,
      lessonSpaceLink: 'https://lesson-space.example.com/session/2',
      location: 'Online',
      extrasCount: 2,
    },
  },
  {
    id: '3',
    overview: {
      date: '2026-03-10',
      time: 480, // 8:00 AM
      sessionTitle: 'Session with Bob Wilson',
      status: 'canceled',
      paylink: '',
    },
    expandable: {
      tutorName: 'Bob Wilson',
      sessionValue: 45,
      sessionTime: 45,
      lessonSpaceLink: '',
      location: 'Online',
      extrasCount: 0,
    },
  },
];

export async function querySessions(
  params: SessionsFilterParams,
): Promise<{ data: SessionItem[] }> {
  // Simulate API delay
  await new Promise((resolve) => setTimeout(resolve, 500));

  if (!params.startDate || !params.endDate) {
    return { data: [] };
  }

  const startDate = new Date(params.startDate);
  const endDate = new Date(params.endDate);

  // Filter mock sessions by date range
  const filtered = mockSessions.filter((session) => {
    const sessionDate = new Date(session.overview.date);
    return sessionDate >= startDate && sessionDate <= endDate;
  });

  return { data: filtered };
}

export async function cancelSession(bookingId: number): Promise<void> {
  // Simulate API delay
  await new Promise((resolve) => setTimeout(resolve, 500));
  console.log(`Session ${bookingId} canceled`);
}

export async function rescheduleSession(
  bookingId: number,
  newDate: string,
  newTime: string,
  timezone?: string,
): Promise<void> {
  // Simulate API delay
  await new Promise((resolve) => setTimeout(resolve, 500));
  console.log(`Session ${bookingId} rescheduled to ${newDate} ${newTime}`);
}
