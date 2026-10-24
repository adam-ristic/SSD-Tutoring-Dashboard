import MessagesClient from './MessagesClient';

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ with?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="h-[calc(100vh-5rem)] overflow-hidden">
      <MessagesClient initialContactId={params.with ?? null} />
    </div>
  );
}
