'use server';

import { revalidatePath } from 'next/cache';
import { createSupabaseAuthClient, getCurrentIdentity } from '@/lib/supabase/auth-server';
import { clientIp, securityLog } from '@/lib/security/log';
import {
  lockoutMessage,
  lockoutSecondsRemaining,
  recordLoginAttempt,
} from '@/lib/security/login-throttle';

export type AccountActionState = { status: 'idle' | 'success' | 'error'; message: string };

const ok = (message: string): AccountActionState => ({ status: 'success', message });
const fail = (message: string): AccountActionState => ({ status: 'error', message });

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 72; // bcrypt only uses the first 72 bytes

/** Updates the display name. The profiles row follows via the auth.users trigger. */
export async function updateNameAction(
  _prev: AccountActionState,
  formData: FormData
): Promise<AccountActionState> {
  const fullName = String(formData.get('full_name') ?? '').trim();
  if (!fullName) return fail('Enter your name.');
  if (fullName.length > 80) return fail('Name must be 80 characters or fewer.');
  if (/[\u0000-\u001f\u007f]/.test(fullName)) return fail('Name contains characters that are not allowed.');

  const identity = await getCurrentIdentity();
  if (!identity) return fail('Please sign in again.');
  const supabase = await createSupabaseAuthClient();
  const { error } = await supabase.auth.updateUser({ data: { full_name: fullName } });
  if (error) {
    await securityLog({
      event: 'server.error',
      severity: 'warn',
      userId: identity.userId,
      details: { action: 'updateName', code: error.code ?? null },
    });
    return fail('Your name could not be updated. Please try again.');
  }

  await securityLog({ event: 'auth.profile.updated', userId: identity.userId });
  revalidatePath('/', 'layout');
  return ok('Name updated.');
}

export async function changePasswordAction(
  _prev: AccountActionState,
  formData: FormData
): Promise<AccountActionState> {
  const currentPassword = String(formData.get('current_password') ?? '');
  const newPassword = String(formData.get('new_password') ?? '');
  const confirmPassword = String(formData.get('confirm_password') ?? '');

  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return fail(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (newPassword.length > MAX_PASSWORD_LENGTH) {
    return fail(`New password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`);
  }
  if (newPassword !== confirmPassword) return fail('New passwords do not match.');
  if (newPassword === currentPassword) {
    return fail('Your new password must be different from your current password.');
  }

  const identity = await getCurrentIdentity();
  if (!identity) return fail('Please sign in again.');

  // The current-password check is a password guess like any login, so it
  // shares the same lockout. Otherwise a stolen session could brute-force it.
  const ip = await clientIp();
  const locked = await lockoutSecondsRemaining(identity.email, ip);
  if (locked > 0) {
    await securityLog({
      event: 'auth.login.locked',
      severity: 'warn',
      userId: identity.userId,
      details: { action: 'changePassword', retryAfterSeconds: locked },
    });
    return fail(lockoutMessage(locked));
  }

  const supabase = await createSupabaseAuthClient();
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: identity.email,
    password: currentPassword,
  });
  if (verifyError) {
    await recordLoginAttempt(identity.email, ip, false);
    await securityLog({
      event: 'auth.password.change_failed',
      severity: 'warn',
      userId: identity.userId,
      details: { reason: 'wrong_current_password' },
    });
    return fail('Current password is incorrect.');
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    await securityLog({
      event: 'auth.password.change_failed',
      severity: 'warn',
      userId: identity.userId,
      details: { code: error.code ?? null },
    });
    // Translate Supabase's codes; never show its raw message (UIA-4).
    return fail(
      error.code === 'same_password'
        ? 'Your new password must be different from your current password.'
        : error.code === 'weak_password'
        ? 'That password is too weak. Use a longer password with a mix of characters.'
        : 'Your password could not be changed. Please try again.'
    );
  }

  await securityLog({ event: 'auth.password.changed', userId: identity.userId });
  return ok('Password changed.');
}
