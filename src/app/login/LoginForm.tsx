'use client';

import { useActionState, useRef, useState } from 'react';
import { HiOutlineEye, HiOutlineEyeSlash, HiOutlineExclamationCircle } from 'react-icons/hi2';
import Button from '@/components/Button';
import { signInAction, type SignInState } from '@/app/actions/auth';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/lib/role';

interface DevAccount {
  email: string;
  name: string;
  role: string;
}

interface LoginFormProps {
  next: string;
  devAccounts: { password: string; accounts: DevAccount[] } | null;
}

const inputClasses =
  'block w-full rounded-lg border border-secondary/30 bg-cards px-3.5 py-2.5 text-letters shadow-xs placeholder:text-letters/35 focus:border-secondary focus:ring-2 focus:ring-secondary/25 focus:outline-none';

export default function LoginForm({ next, devAccounts }: LoginFormProps) {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(signInAction, {
    error: null,
    email: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const fillAccount = (email: string) => {
    if (!devAccounts || !emailRef.current || !passwordRef.current) return;
    emailRef.current.value = email;
    passwordRef.current.value = devAccounts.password;
    passwordRef.current.focus();
  };

  return (
    <>
      <form action={formAction} className="mt-8 space-y-5" noValidate>
        <input type="hidden" name="next" value={next} />

        {state.error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
          >
            <HiOutlineExclamationCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{state.error}</span>
          </div>
        )}

        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-letters">
            Email
          </label>
          <input
            ref={emailRef}
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            autoFocus
            defaultValue={state.email}
            placeholder="you@example.com"
            className={inputClasses}
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-letters">
            Password
          </label>
          <div className="relative">
            <input
              ref={passwordRef}
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              className={cn(inputClasses, 'pr-11')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-icons hover:text-letters focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              {showPassword ? (
                <HiOutlineEyeSlash className="size-5" />
              ) : (
                <HiOutlineEye className="size-5" />
              )}
            </button>
          </div>
        </div>

        <Button type="submit" fullWidth size="lg" radius="lg" loading={pending}>
          Sign in
        </Button>
      </form>

      {devAccounts && (
        <DevAccountPicker accounts={devAccounts.accounts} onPick={fillAccount} />
      )}
    </>
  );
}

const ROLE_LABEL: Record<UserRole, string> = { student: 'Students', professor: 'Professors' };

function DevAccountPicker({
  accounts,
  onPick,
}: {
  accounts: DevAccount[];
  onPick: (email: string) => void;
}) {
  return (
    <details className="group mt-10 rounded-xl border border-dashed border-secondary/40 bg-cards">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-secondary">
        Test accounts
        <span className="text-xs font-normal text-letters/50 group-open:hidden">
          Development only
        </span>
      </summary>
      <div className="grid gap-4 border-t border-secondary/20 px-4 py-4 sm:grid-cols-2">
        {(['student', 'professor'] as const).map((role) => (
          <div key={role}>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-letters/50">
              {ROLE_LABEL[role]}
            </p>
            <ul className="space-y-1">
              {accounts
                .filter((a) => a.role === role)
                .map((a) => (
                  <li key={a.email}>
                    <button
                      type="button"
                      onClick={() => onPick(a.email)}
                      className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-secondary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50"
                    >
                      <span className="block text-letters">{a.name}</span>
                      <span className="block truncate text-xs text-letters/50">{a.email}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}
