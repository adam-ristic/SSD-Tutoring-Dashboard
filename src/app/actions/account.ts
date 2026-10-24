'use server';

import { revalidatePath } from 'next/cache';
import { createSupabaseAuthClient, getCurrentIdentity } from '@/lib/supabase/auth-server';

export type AccountActionState = { status: 'idle' | 'success' | 'error'; message: string };

const ok = (message: string): AccountActionState => ({ status: 'success', message });
const fail = (message: string): AccountActionState => ({ status: 'error', message });

/** Updates the display name. The profiles row follows via the auth.users trigger. */
export async function updateNameAction(
  _prev: AccountActionState,
  formData: FormData
): Promise<AccountActionState> {
  const fullName = String(formData.get('full_name') ?? '').trim();
  if (!fullName) return fail('Enter your name.');
  if (fullName.length > 80) return fail('Name must be 80 characters or fewer.');

  if (!(await getCurrentIdentity())) return fail('Please sign in again.');
  const supabase = await createSupabaseAuthClient();
  const { error } = await supabase.auth.updateUser({ data: { full_name: fullName } });
  if (error) return fail(error.message);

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

  if (newPassword.length < 8) return fail('New password must be at least 8 characters.');
  if (newPassword !== confirmPassword) return fail('New passwords do not match.');

  const identity = await getCurrentIdentity();
  if (!identity) return fail('Please sign in again.');

  // Re-check the current password before allowing the change.
  const supabase = await createSupabaseAuthClient();
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: identity.email,
    password: currentPassword,
  });
  if (verifyError) return fail('Current password is incorrect.');

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) return fail(error.message);
  return ok('Password changed.');
}
