import type { Professor, Review } from './types';

const MOCK_PROFESSORS: Record<string, Professor[]> = {
  mathematics: [
    {
      id: '1',
      firstName: 'John',
      lastName: 'Doe',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=john',
      description:
        'Experienced mathematics tutor with 10+ years helping students from middle school to high school. Specializing in algebra, geometry, and calculus. Patient and methodical approach to build confidence.',
      rating: 5,
      reviewCount: 32,
      price: '$50/h',
      studentCount: 112,
      lessonDescription:
        'I focus on building confidence through step-by-step problem solving. Sessions are tailored to your pace and goals—whether you need help with homework, exam prep, or going deeper into algebra, geometry, or calculus.',
    },
    {
      id: '2',
      firstName: 'Jane',
      lastName: 'Smith',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=jane',
      description:
        'PhD in Mathematics. Focus on problem-solving strategies and exam preparation. Helps students understand concepts deeply rather than memorizing formulas.',
      rating: 4,
      reviewCount: 18,
      price: '$65/h',
      studentCount: 87,
      lessonDescription:
        'Structured lessons around the curriculum with plenty of practice. I emphasize understanding concepts over memorization and run review sessions before tests.',
    },
  ],
  physics: [
    {
      id: '3',
      firstName: 'Robert',
      lastName: 'Chen',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=robert',
      description:
        'Physics tutor with background in engineering. Makes abstract concepts concrete with real-world examples and demonstrations.',
      rating: 5,
      reviewCount: 24,
      price: '$55/h',
      studentCount: 95,
      lessonDescription:
        'I use real-world examples and demos to make abstract ideas concrete. We cover mechanics, electricity, and thermodynamics with an emphasis on applying principles to problems.',
    },
  ],
};

const MOCK_REVIEWS: Record<string, Review[]> = {
  '1': [
    {
      id: 'r1',
      authorName: 'Adolph Flannery',
      authorInitial: 'A',
      content:
        'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam.',
    },
    {
      id: 'r2',
      authorName: 'Maurie Jaxx',
      authorInitial: 'M',
      content:
        'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident.',
    },
    {
      id: 'r3',
      authorName: 'Sarah Williams',
      authorInitial: 'S',
      content:
        'John is an excellent tutor. He explained calculus in a way that finally made sense. My grades improved significantly after just a few sessions.',
    },
  ],
  '2': [
    {
      id: 'r4',
      authorName: 'Tom Brown',
      authorInitial: 'T',
      content:
        'Jane helped my daughter prepare for her math exam. Very professional and patient. Highly recommend.',
    },
  ],
  '3': [
    {
      id: 'r5',
      authorName: 'Emily Davis',
      authorInitial: 'E',
      content:
        'Robert made physics understandable. His real-world examples really helped me grasp the concepts.',
    },
  ],
};

/** Default professor list when course has no mock data */
const DEFAULT_PROFESSORS: Professor[] = [
  {
    id: 'default-1',
    firstName: 'Sample',
    lastName: 'Tutor',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sample',
    description:
      'Academic tutoring - Experienced tutor. Specializing in this subject area. Helps with homework, exam prep, and conceptual understanding.',
    rating: 4,
    reviewCount: 10,
    price: '$50/h',
    studentCount: 45,
    lessonDescription:
      'Tailored to your goals: homework help, exam prep, or going deeper into the subject. Sessions are structured but flexible to your pace.',
  },
];

export function getProfessorsByCourse(courseSlug: string): Professor[] {
  return MOCK_PROFESSORS[courseSlug] ?? DEFAULT_PROFESSORS;
}

export function getProfessorById(
  courseSlug: string,
  professorId: string
): Professor | undefined {
  const list = getProfessorsByCourse(courseSlug);
  return list.find((p) => p.id === professorId);
}

/** Find professor by id across all mock data (for fallback when Amelia fails or lacks provider). */
export function getProfessorByIdFromMock(professorId: string): Professor | undefined {
  const all = [
    ...Object.values(MOCK_PROFESSORS).flat(),
    ...DEFAULT_PROFESSORS,
  ];
  return all.find((p) => p.id === professorId);
}

export function getReviews(professorId: string): Review[] {
  return MOCK_REVIEWS[professorId] ?? [];
}
