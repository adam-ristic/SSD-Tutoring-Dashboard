import Card from '@/components/Card';

interface SessionsEmptyProps {
  hasStudent: boolean;
}

export default function SessionsEmpty({ hasStudent }: SessionsEmptyProps) {
  const message =
    hasStudent
      ? 'No sessions found for the selected date range.'
      : 'Select a student (WP User ID) in the header (dev) or sign in to see your sessions.';

  return (
    <Card className="text-center shadow-sm" padding="lg">
      <p className="text-letters/80">{message}</p>
    </Card>
  );
}
