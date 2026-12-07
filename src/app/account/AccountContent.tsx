'use client';

import { useActionState, useEffect, useRef } from 'react';
import Button from '@/components/Button';
import Card from '@/components/Card';
import { useRequiredAuth } from '@/lib/auth/AuthProvider';
import { ROLE_LABEL } from '@/lib/role';
import { cn } from '@/lib/utils';
import {
  changePasswordAction,
  updateNameAction,
  type AccountActionState,
} from '@/app/actions/account';

const IDLE: AccountActionState = { status: 'idle', message: '' };

const inputClasses =
  'block w-full rounded-lg border border-secondary/30 bg-cards px-3.5 py-2.5 text-sm text-letters placeholder:text-letters/35 focus:border-secondary focus:ring-2 focus:ring-secondary/25 focus:outline-none';

function StatusMessage({ state }: { state: AccountActionState }) {
  if (state.status === 'idle') return null;
  return (
    <p
      role={state.status === 'error' ? 'alert' : 'status'}
      className={cn('text-sm', state.status === 'error' ? 'text-red-600' : 'text-green-700')}
    >
      {state.message}
    </p>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-letters">{label}</span>
      {children}
    </label>
  );
}

export default function AccountContent() {
  const user = useRequiredAuth();
  const [nameState, nameAction, savingName] = useActionState(updateNameAction, IDLE);
  const [passwordState, passwordAction, savingPassword] = useActionState(changePasswordAction, IDLE);
  const passwordFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (passwordState.status === 'success') passwordFormRef.current?.reset();
  }, [passwordState]);

  return (
    <div className="mt-8 space-y-6">
      <Card padding="lg" className="rounded-xl">
        <h2 className="text-base font-semibold text-letters">Profile</h2>
        <form action={nameAction} className="mt-4 space-y-4">
          <Field label="Name">
            <input
              name="full_name"
              defaultValue={user.displayName === user.email ? '' : user.displayName}
              placeholder="Your full name"
              autoComplete="name"
              maxLength={80}
              required
              className={inputClasses}
            />
          </Field>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-medium text-letters">Email</dt>
              <dd className="mt-1 text-letters/70">{user.email}</dd>
            </div>
            <div>
              <dt className="font-medium text-letters">Role</dt>
              <dd className="mt-1 text-letters/70">{ROLE_LABEL[user.role]}</dd>
            </div>
          </dl>
          <div className="flex items-center gap-4">
            <Button type="submit" size="sm" radius="lg" loading={savingName}>
              Save name
            </Button>
            <StatusMessage state={nameState} />
          </div>
        </form>
      </Card>

      <Card padding="lg" className="rounded-xl">
        <h2 className="text-base font-semibold text-letters">Change password</h2>
        <form ref={passwordFormRef} action={passwordAction} className="mt-4 space-y-4">
          <Field label="Current password">
            <input
              type="password"
              name="current_password"
              autoComplete="current-password"
              required
              className={inputClasses}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="New password">
              <input
                type="password"
                name="new_password"
                autoComplete="new-password"
                minLength={12}
                maxLength={72}
                required
                className={inputClasses}
              />
            </Field>
            <Field label="Confirm new password">
              <input
                type="password"
                name="confirm_password"
                autoComplete="new-password"
                minLength={12}
                maxLength={72}
                required
                className={inputClasses}
              />
            </Field>
          </div>
          <div className="flex items-center gap-4">
            <Button type="submit" size="sm" radius="lg" loading={savingPassword}>
              Change password
            </Button>
            <StatusMessage state={passwordState} />
          </div>
        </form>
      </Card>
    </div>
  );
}
