import Link from 'next/link';
import Image from 'next/image';
import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface HeaderProps {
  /** App title shown next to the logo. */
  title?: string;
  /** Logo image source (path or URL). */
  logoSrc?: string;
  /** Optional content for the right side (e.g. future role switcher, avatar). */
  rightContent?: ReactNode;
  /** Optional additional class names. */
  className?: string;
}

const DEFAULT_TITLE = 'Canada Online Tutoring';
const DEFAULT_LOGO_SRC =
  'https://cdn.shopify.com/s/files/1/0403/2869/1877/files/Company_logo_263x78_18dbe70a-961f-47c4-87ce-740fc233324f_360x.png?v=1614728556';

export default function Header({
  title = DEFAULT_TITLE,
  logoSrc = DEFAULT_LOGO_SRC,
  rightContent,
  className,
}: HeaderProps) {
  return (
    <header
      className={cn(
        'fixed left-0 right-0 top-0 z-10 flex h-20 w-full items-center justify-between border-b border-secondary/20 bg-cards px-20 py-3 text-letters',
        className
      )}
    >
      <Link
        href="/"
        className="flex h-full items-center gap-3 no-underline outline-none focus-visible:ring-2 focus-visible:ring-secondary/50 rounded-md"
        aria-label={`${title} home`}
      >
        <span className="relative h-11 max-w-[140px] shrink-0">
          <Image
            src={logoSrc}
            alt=""
            width={263}
            height={78}
            className="h-full w-auto object-contain object-left"
            priority
          />
        </span>
      </Link>
      {rightContent != null ? (
        <div className="flex items-center gap-2">{rightContent}</div>
      ) : null}
    </header>
  );
}
