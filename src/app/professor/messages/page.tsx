import { cookies } from 'next/headers';
import MessagesClient from '@/app/student/messages/MessagesClient';

function getWpUserIdFromCookies(store: Awaited<ReturnType<typeof cookies>>): number | null {
  const raw = store.get('wp_user_id')?.value;
  if (!raw) return null;
  const id = parseInt(raw, 10);
  return Number.isFinite(id) && id > 0 ? id : null;
}

export default async function ProfessorMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const store = await cookies();
  const wpUserId = getWpUserIdFromCookies(store);
  const params = await searchParams;
  const initialContactWpId = params.from ? parseInt(params.from, 10) : null;

  return (
    <div className="h-[calc(100vh-5rem)] overflow-hidden">
      <MessagesClient
        initialWpUserId={wpUserId}
        senderRole="tutor"
        initialContactWpId={Number.isFinite(initialContactWpId) && initialContactWpId! > 0 ? initialContactWpId : null}
      />
    </div>
  );
}
