/**
 * Seeds Supabase Auth with test professor and student accounts.
 *
 *   npm run seed:auth
 *
 * Safe to re-run: existing accounts get their password, name and role reset
 * to the values in src/lib/auth/test-accounts.json instead of being
 * duplicated. (The login page's dev-only quick-fill reads that file too.)
 *
 * The role is stored in app_metadata; the name in user_metadata. A trigger
 * from supabase/migrations/001_schema.sql copies both into public.profiles.
 */
import { createClient } from '@supabase/supabase-js';
import testAccounts from '../src/lib/auth/test-accounts.json' with { type: 'json' };

const { password: PASSWORD, accounts: ACCOUNTS } = testAccounts;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !secretKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY (expected in .env.local).');
  process.exit(1);
}
if (new URL(url).pathname !== '/') {
  console.error(
    `NEXT_PUBLIC_SUPABASE_URL must be the bare project URL (https://<ref>.supabase.co), not ${url}.` +
      '\nRemove the path (e.g. /rest/v1/) from .env.local.'
  );
  process.exit(1);
}

const supabase = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function findUserByEmail(email) {
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (match) return match;
    if (data.users.length < 200) return null;
  }
}

let failures = 0;
for (const { email, name, role } of ACCOUNTS) {
  const attributes = {
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: name },
    app_metadata: { role },
  };

  try {
    const existing = await findUserByEmail(email);
    const { error } = existing
      ? await supabase.auth.admin.updateUserById(existing.id, attributes)
      : await supabase.auth.admin.createUser({ email, ...attributes });
    if (error) throw error;
    console.log(`${existing ? 'updated' : 'created'}  ${role.padEnd(9)} ${email}`);
  } catch (err) {
    failures++;
    console.error(`failed   ${role.padEnd(9)} ${email}: ${err.message ?? err}`);
  }
}

// Users only show up in each other's contact lists once they have a profile row.
const { count, error: profileError } = await supabase
  .from('profiles')
  .select('id', { count: 'exact', head: true });
if (profileError || count == null) {
  console.warn(
    `\nCould not read public.profiles (${profileError?.message ?? 'no response'}).` +
      '\nRun supabase/migrations/001_schema.sql in the SQL Editor; it creates profiles for existing users.'
  );
} else {
  console.log(`\n${count} profile(s) in public.profiles.`);
}

console.log(`All accounts use the password: ${PASSWORD}`);
process.exit(failures ? 1 : 0);
