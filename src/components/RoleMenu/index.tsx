'use client';

import { useRef, useState, useEffect } from 'react';
import { cn } from '@/lib/utils';

export type UserRole = 'student' | 'professor';

export interface RoleMenuProps {
  /** Current selected role. */
  value: UserRole;
  /** Called when the user selects a different role. Fill in persistence/redirect later. */
  onChange: (role: UserRole) => void;
  /** Optional class name for the wrapper. */
  className?: string;
}

const ROLES: { value: UserRole; label: string }[] = [
  { value: 'student', label: 'Student' },
  { value: 'professor', label: 'Professor' },
];

export default function RoleMenu({ value, onChange, className }: RoleMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [open]);

  const currentLabel = ROLES.find((r) => r.value === value)?.label ?? value;

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium',
          'text-letters hover:bg-secondary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50',
          'border border-transparent'
        )}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label="Select role"
      >
        <span aria-hidden className="text-base">
          {value === 'student' ? '👨‍🎓' : '👨‍🏫'}
        </span>
        <span>{currentLabel}</span>
        <span
          className={cn(
            'inline-block text-[0.6em] opacity-70 transition-transform',
            open && 'rotate-180'
          )}
          aria-hidden
        >
          ▼
        </span>
      </button>
      {open && (
        <ul
          role="listbox"
          className={cn(
            'absolute right-0 top-full z-10 mt-1 min-w-40 rounded-lg border border-secondary/20 bg-cards py-1 shadow-lg',
            'focus:outline-none'
          )}
        >
          {ROLES.map((role) => (
            <li key={role.value} role="option" aria-selected={value === role.value}>
              <button
                type="button"
                onClick={() => {
                  onChange(role.value);
                  setOpen(false);
                }}
                disabled={value === role.value}
                className={cn(
                  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-letters',
                  'hover:bg-secondary/10 disabled:opacity-60 disabled:cursor-default',
                  value === role.value && 'bg-secondary/5 font-medium'
                )}
              >
                <span aria-hidden>{role.value === 'student' ? '👨‍🎓' : '👨‍🏫'}</span>
                {role.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
