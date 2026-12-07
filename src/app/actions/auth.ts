'use server';

import { redirect } from 'next/navigation';
import { createSupabaseAuthClient } from '@/lib/supabase/auth-server';
import { identityFromUser } from '@/lib/auth/identity';
import { HOME_PATH } from '@/lib/role';
import { safeNextPath } from '@/lib/security/redirect';
import { clientIp, maskEmail, securityLog } from '@/lib/security/log';
import {
  lockoutMessage,
  lockoutSecondsRemaining,
  recordLoginAttempt,
} from '@/lib/security/login-throttle';

export type SignInState = { error: string | null; email: string };

const GENERIC_FAILURE = 'That email and password combination is not correct.';

export async function signInAction(
  _prev: SignInState,
  formData: FormData
): Promise<SignInState> {
  const email = String(formData.get('email') ?? '').trim().slice(0, 254);
  const password = String(formData.get('password') ?? '');

  if (!email || !password) {
    return { error: 'Enter your email and password.', email };
  }
  if (password.length > 256) {
    return { error: GENERIC_FAILURE, email };
  }

  const ip = await clientIp();
  const locked = await lockoutSecondsRemaining(email, ip);
  if (locked > 0) {
    await securityLog({
      event: 'auth.login.locked',
      severity: 'warn',
      details: { email: maskEmail(email), retryAfterSeconds: locked },
    });
    return { error: lockoutMessage(locked), email };
  }

  const supabase = await createSupabaseAuthClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    const serviceDown = error.name === 'AuthRetryableFetchError' || (error.status ?? 0) >= 500;
    if (!serviceDown) await recordLoginAttempt(email, ip, false);
    await securityLog({
      event: serviceDown ? 'server.error' : 'auth.login.failure',
      severity: serviceDown ? 'alert' : 'warn',
      details: { email: maskEmail(email), code: error.code ?? null, status: error.status ?? null },
    });
    // Never show Supabase's own error text to the user.
    return {
      error: serviceDown
        ? 'The sign-in service could not be reached. Please try again in a moment.'
        : error.code === 'over_request_rate_limit'
        ? 'Too many sign-in attempts. Please wait a few minutes and try again.'
        : GENERIC_FAILURE,
      email,
    };
  }

  const identity = identityFromUser(data.user);
  if (!identity) {
    await supabase.auth.signOut();
    await securityLog({
      event: 'access.denied',
      severity: 'warn',
      userId: data.user?.id ?? null,
      details: { reason: 'no_role', email: maskEmail(email) },
    });
    return {
      error: 'This account has no student or professor role yet. Contact an administrator.',
      email,
    };
  }

  await recordLoginAttempt(email, ip, true);
  await securityLog({ event: 'auth.login.success', userId: identity.userId });

  const rawNext = formData.get('next');
  const next = safeNextPath(rawNext);
  if (rawNext && typeof rawNext === 'string' && !next) {
    await securityLog({
      event: 'input.rejected',
      severity: 'warn',
      userId: identity.userId,
      details: { field: 'next', reason: 'unsafe_redirect', value: rawNext.slice(0, 200) },
    });
  }
  redirect(next ?? HOME_PATH);
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseAuthClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // scope 'global' deletes every session of this user on the Auth server, so
  // a copied access token is rejected by the database's session check too.
  await supabase.auth.signOut({ scope: 'global' });
  await securityLog({ event: 'auth.logout', userId: user?.id ?? null });
  redirect('/login');
}
