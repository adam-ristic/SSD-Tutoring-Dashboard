import type { ComponentType } from 'react';
import { HiOutlineChatBubbleLeft, HiOutlineUser } from 'react-icons/hi2';

export interface NavItem {
  title: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
}

export const navItems: NavItem[] = [
  { title: 'Messages', href: '/messages', icon: HiOutlineChatBubbleLeft },
  { title: 'My Account', href: '/account', icon: HiOutlineUser },
];
