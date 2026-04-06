'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/lib/role';
import { getNavItems } from '@/config/nav';
import { useMessagesUnread } from '@/context/MessagesUnreadContext';

export interface LeftNavbarProps {
  role: UserRole;
  className?: string;
}

export default function LeftNavbar({ role, className }: LeftNavbarProps) {
  const pathname = usePathname();
  const items = getNavItems(role);
  const { totalUnread } = useMessagesUnread();

  return (
    <nav
      className={cn(
        'fixed left-0 top-20 bottom-0 z-9 flex w-64 flex-col border-r border-secondary/20 bg-cards py-4 text-letters',
        className
      )}
      aria-label="Sidebar navigation"
    >
      <ul className="list-none space-y-1 px-2">
        {items.map((item) => {
          const isActive =
            pathname === item.href || pathname.startsWith(item.href + '/');
          const Icon = item.icon;
          const isMessages = item.href.endsWith('/messages');
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 no-underline outline-none transition-colors focus-visible:ring-2 focus-visible:ring-secondary/50',
                  isActive
                    ? 'bg-secondary/10 font-medium text-letters'
                    : 'text-letters/80 hover:bg-secondary/5 hover:text-letters'
                )}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden />
                <span className="flex-1">{item.title}</span>
                {isMessages && totalUnread > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-secondary px-1.5 text-xs font-semibold text-white">
                    {totalUnread > 99 ? '99+' : totalUnread}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
