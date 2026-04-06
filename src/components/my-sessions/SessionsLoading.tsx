export default function SessionsLoading() {
  return (
    <div className="flex justify-center py-12">
      <div className="flex flex-col items-center gap-2">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm text-letters/70">Loading sessions…</p>
      </div>
    </div>
  );
}
