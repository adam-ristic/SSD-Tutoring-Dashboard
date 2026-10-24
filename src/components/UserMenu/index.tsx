'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { HiOutlineArrowRightOnRectangle, HiOutlineChevronDown } from 'react-icons/hi2';
import { useRequiredAuth } from '@/lib/auth/AuthProvider';
import { signOutAction } from '@/app/actions/auth';
import { cn } from '@/lib/utils';
import { ROLE_LABEL } from '@/lib/role';

function initials(name: string): string {
  const parts = name.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  return (parts[0]?.[0] ?? '?').concat(parts[1]?.[0] ?? '').toUpperCase();
}

/** Header account menu: who is signed in, and a sign-out action. */
export default function UserMenu({ className }: { className?: string }) {
  const user = useRequiredAuth();
  const [open, setOpen] = useState(false);
  const [signingOut, startSignOut] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-secondary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-cards select-none">
          {initials(user.displayName)}
        </span>
        <span className="hidden sm:block">
          <span className="block text-sm font-medium leading-tight text-letters">
            {user.displayName}
          </span>
          <span className="block text-xs text-letters/55">{ROLE_LABEL[user.role]}</span>
        </span>
        <HiOutlineChevronDown
          className={cn('size-4 text-icons transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-20 mt-2 w-64 overflow-hidden rounded-xl border border-secondary/20 bg-cards shadow-lg"
        >
          <div className="border-b border-secondary/15 px-4 py-3">
            <p className="truncate text-sm font-medium text-letters">{user.displayName}</p>
            <p className="truncate text-xs text-letters/55">{user.email}</p>
            <span className="mt-2 inline-block rounded-full bg-secondary/10 px-2 py-0.5 text-[11px] font-medium text-tertiary">
              {ROLE_LABEL[user.role]}
            </span>
          </div>
          <button
            type="button"
            role="menuitem"
            disabled={signingOut}
            onClick={() => startSignOut(() => signOutAction())}
            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-letters hover:bg-secondary/10 disabled:opacity-60"
          >
            <HiOutlineArrowRightOnRectangle className="size-4 text-icons" aria-hidden />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      )}
    </div>
  );
}
