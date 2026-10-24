import type { Metadata } from 'next';
import Image from 'next/image';
import {
  HiOutlineBolt,
  HiOutlineChatBubbleLeftRight,
  HiOutlinePaperClip,
} from 'react-icons/hi2';
import LoginForm from './LoginForm';
import testAccounts from '@/lib/auth/test-accounts.json';

export const metadata: Metadata = {
  title: 'Sign in · Canada Online Tutoring',
};

const LOGO_SRC =
  'https://cdn.shopify.com/s/files/1/0403/2869/1877/files/Company_logo_263x78_18dbe70a-961f-47c4-87ce-740fc233324f_360x.png?v=1614728556';

const HIGHLIGHTS = [
  { icon: HiOutlineChatBubbleLeftRight, title: 'Talk to anyone', text: 'Message any student or professor on the dashboard.' },
  { icon: HiOutlineBolt, title: 'Real-time', text: 'See replies, typing and read receipts as they happen.' },
  { icon: HiOutlinePaperClip, title: 'Share your work', text: 'Attach notes, images and documents to any message.' },
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  // The quick-fill list is only shipped to the browser in development.
  const devAccounts =
    process.env.NODE_ENV === 'development'
      ? { password: testAccounts.password, accounts: testAccounts.accounts }
      : null;

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Brand panel */}
      <section
        aria-hidden
        className="relative hidden overflow-hidden bg-primary px-14 py-16 text-cards lg:flex lg:flex-col lg:justify-between"
      >
        <div
          className="pointer-events-none absolute -right-32 -top-32 size-[28rem] rounded-full bg-secondary/25 blur-3xl"
        />
        <div
          className="pointer-events-none absolute -bottom-40 -left-24 size-[26rem] rounded-full bg-tertiary/40 blur-3xl"
        />

        <p className="relative text-xs font-semibold uppercase tracking-[0.2em] text-cards/60">
          Tutoring Dashboard
        </p>

        <div className="relative max-w-md">
          <h1 className="font-belgiano text-4xl leading-tight xl:text-5xl">
            Learning goes further with the right tutor.
          </h1>
          <ul className="mt-12 space-y-6">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-cards/10 ring-1 ring-cards/15">
                  <Icon className="size-5 text-quaternary" />
                </span>
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm text-cards/70">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-cards/50">
          © {new Date().getFullYear()} Canada Online Tutoring
        </p>
      </section>

      {/* Form panel */}
      <section className="flex items-center justify-center bg-background px-4 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <Image
            src={LOGO_SRC}
            alt="Canada Online Tutoring"
            width={263}
            height={78}
            className="mb-10 h-12 w-auto"
            priority
          />
          <h2 className="text-2xl font-semibold text-letters">Sign in</h2>
          <p className="mt-1 text-sm text-letters/60">
            Use the email and password for your student or professor account.
          </p>

          <LoginForm next={next ?? ''} devAccounts={devAccounts} />
        </div>
      </section>
    </main>
  );
}
