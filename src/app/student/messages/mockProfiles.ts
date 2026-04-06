/**
 * Mock profiles for dev/demo use when the WP/Amelia backend is not configured.
 *
 * Students:  wp_id 1, 2  (wp_id 1 = default dev "logged-in" student)
 * Tutors:    wp_id 10
 *
 * Each student has a `tutorIds` list — the tutors who appear in their contact list.
 */

import type { MessageContact } from './types';

// ─── Students ─────────────────────────────────────────────────────────────────

export interface MockStudent {
  wp_id: number;
  name: string;
  email: string;
  avatarColor: string;
  avatarInitials: string;
  /** Tutor wp_ids this student has had sessions with */
  tutorIds: number[];
}

export const MOCK_STUDENTS: MockStudent[] = [
  {
    wp_id: 1,
    name: 'Alex Smith',
    email: 'alex.smith@example.com',
    avatarColor: 'bg-primary',
    avatarInitials: 'AS',
    tutorIds: [10],
  },
  {
    wp_id: 2,
    name: 'Marcus Johnson',
    email: 'marcus.johnson@example.com',
    avatarColor: 'bg-teal-500',
    avatarInitials: 'MJ',
    tutorIds: [10],
  },
];

// ─── Tutors ───────────────────────────────────────────────────────────────────

export interface MockTutor {
  wp_id: number;
  name: string;
  email: string;
  subject: string;
  avatarColor: string;
  avatarInitials: string;
}

export const MOCK_TUTORS: MockTutor[] = [
  {
    wp_id: 10,
    name: 'Dr. Sarah Mitchell',
    email: 'sarah.mitchell@example.com',
    subject: 'Mathematics',
    avatarColor: 'bg-secondary',
    avatarInitials: 'SM',
  },
];

// ─── Lookup helpers ───────────────────────────────────────────────────────────

const studentByWpId = new Map(MOCK_STUDENTS.map((s) => [s.wp_id, s]));
const tutorByWpId = new Map(MOCK_TUTORS.map((t) => [t.wp_id, t]));

export function getMockStudent(wpId: number): MockStudent | undefined {
  return studentByWpId.get(wpId);
}

export function getMockTutor(wpId: number): MockTutor | undefined {
  return tutorByWpId.get(wpId);
}

/**
 * Returns the contact list for a given student wp_id.
 * Each contact's `id` is the tutor's wp_id as a string (used as React key).
 */
export function getMockContactsForStudent(studentWpId: number): MessageContact[] {
  const student = getMockStudent(studentWpId);
  if (!student) return [];

  return student.tutorIds.flatMap((tutorWpId) => {
    const tutor = getMockTutor(tutorWpId);
    if (!tutor) return [];
    return [
      {
        id: String(tutor.wp_id),
        wp_id: tutor.wp_id,
        name: tutor.name,
        avatarColor: tutor.avatarColor,
        avatarInitials: tutor.avatarInitials,
        lastMessage: '',
        lastMessageTime: '',
        unreadCount: 0,
        isOnline: false,
        role: 'tutor' as const,
      },
    ];
  });
}

/**
 * Returns the contact list for a given tutor wp_id.
 * Contacts are the students who have that tutor in their tutorIds list.
 */
export function getMockContactsForTutor(tutorWpId: number): MessageContact[] {
  return MOCK_STUDENTS.filter((s) => s.tutorIds.includes(tutorWpId)).map((student) => ({
    id: String(student.wp_id),
    wp_id: student.wp_id,
    name: student.name,
    avatarColor: student.avatarColor,
    avatarInitials: student.avatarInitials,
    lastMessage: '',
    lastMessageTime: '',
    unreadCount: 0,
    isOnline: false,
    role: 'tutor' as const, // role field describes the contact list type; keep consistent
  }));
}
