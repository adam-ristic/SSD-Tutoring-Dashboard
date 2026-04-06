import Card from '@/components/Card';

interface RescheduleModalProps {
  date: string;
  time: string;
  onDateChange: (value: string) => void;
  onTimeChange: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export default function RescheduleModal({
  date,
  time,
  onDateChange,
  onTimeChange,
  onSubmit,
  onCancel,
  loading = false,
}: RescheduleModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/50"
        onClick={loading ? undefined : onCancel}
        onKeyDown={(e) => e.key === 'Escape' && !loading && onCancel()}
        aria-hidden
      />
      <div className="relative z-10 w-full max-w-md">
        <Card className="shadow-lg" padding="lg">
          <h3 className="text-lg font-semibold text-letters">Reschedule Session</h3>
          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-letters">
                New Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => onDateChange(e.target.value)}
                className="w-full rounded border border-secondary/20 bg-background px-3 py-2 text-sm text-letters"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-letters">
                New Time
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => onTimeChange(e.target.value)}
                className="w-full rounded border border-secondary/20 bg-background px-3 py-2 text-sm text-letters"
              />
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="rounded-lg border border-secondary/30 px-4 py-2 text-sm font-medium text-letters hover:bg-secondary/10 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onSubmit}
              disabled={loading}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
            >
              {loading ? 'Rescheduling…' : 'Reschedule'}
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
