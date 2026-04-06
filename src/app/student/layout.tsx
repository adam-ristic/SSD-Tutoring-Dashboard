import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { getRoleFromCookie } from '@/lib/role';
import LeftNavbar from '@/components/LeftNavbar';
import { MessagesUnreadProvider } from '@/context/MessagesUnreadContext';

function getWpUserId(store: Awaited<ReturnType<typeof cookies>>): number | null {
  const raw = store.get('wp_user_id')?.value;
  if (!raw) return null;
  const id = parseInt(raw, 10);
  return Number.isFinite(id) && id > 0 ? id : null;
}

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const store = await cookies();
  const role = getRoleFromCookie(store);

  if (role === 'professor') {
    redirect('/professor');
  }

  const wpUserId = getWpUserId(store);

  return (
    <MessagesUnreadProvider wpUserId={wpUserId}>
      <LeftNavbar role={role ?? 'student'} />
      <div className="ml-64 h-[calc(100vh-5rem)] overflow-y-auto">
        {children}
      </div>
    </MessagesUnreadProvider>
  );
}
