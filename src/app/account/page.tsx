import type { Metadata } from 'next';
import AccountContent from './AccountContent';

export const metadata: Metadata = {
  title: 'My account · Canada Online Tutoring',
};

export default function AccountPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-8">
      <h1 className="text-xl font-semibold text-letters">My account</h1>
      <p className="mt-1 text-sm text-letters/60">
        Manage how you appear to others and your sign-in details.
      </p>
      <AccountContent />
    </main>
  );
}
