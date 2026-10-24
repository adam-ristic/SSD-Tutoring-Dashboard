'use server';

import { redirect } from 'next/navigation';
import { createSupabaseAuthClient } from '@/lib/supabase/auth-server';
import { identityFromUser } from '@/lib/auth/identity';
import { HOME_PATH } from '@/lib/role';

export type SignInState = { error: string | null; email: string };

/** Only follow same-origin, in-app redirect targets. */
function safeNextPath(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== 'string') return null;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/login')) return null;
  return raw;
}

export async function signInAction(
  _prev: SignInState,
  formData: FormData
): Promise<SignInState> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');

  if (!email || !password) {
    return { error: 'Enter your email and password.', email };
  }

  const supabase = await createSupabaseAuthClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    const message =
      error.code === 'invalid_credentials'
        ? 'That email and password combination is not correct.'
        : error.name === 'AuthRetryableFetchError'
        ? 'The sign-in service could not be reached. Please try again in a moment.'
        : error.message;
    return { error: message, email };
  }

  const identity = identityFromUser(data.user);
  if (!identity) {
    await supabase.auth.signOut();
    return {
      error: 'This account has no student or professor role yet. Contact an administrator.',
      email,
    };
  }

  redirect(safeNextPath(formData.get('next')) ?? HOME_PATH);
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseAuthClient();
  await supabase.auth.signOut();
  redirect('/login');
}
