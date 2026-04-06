import type { ComponentType } from 'react';
import type { UserRole } from '@/lib/role';
import {
  HiOutlineBookOpen,
  HiOutlineCalendar,
  HiOutlineCube,
  HiOutlineUser,
  HiOutlineClock,
  HiOutlineChatBubbleLeft,
} from 'react-icons/hi2';

export interface NavItem {
  title: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
}

export const studentNavItems: NavItem[] = [
  { title: 'Book Session', href: '/student/book-session', icon: HiOutlineBookOpen },
  { title: 'My Sessions', href: '/student/my-sessions', icon: HiOutlineCalendar },
  { title: 'Packages', href: '/student/packages', icon: HiOutlineCube },
  { title: 'My Account', href: '/student/my-account', icon: HiOutlineUser },
  { title: 'Messages', href: '/student/messages', icon: HiOutlineChatBubbleLeft}
];

export const professorNavItems: NavItem[] = [
  { title: 'Working Hours', href: '/professor/working-hours', icon: HiOutlineClock },
  { title: 'My Account', href: '/professor/my-account', icon: HiOutlineUser },
  { title: 'Messages', href: '/professor/messages', icon: HiOutlineChatBubbleLeft}
];

export function getNavItems(role: UserRole): NavItem[] {
  return role === 'professor' ? professorNavItems : studentNavItems;
}
