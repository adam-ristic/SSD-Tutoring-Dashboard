import Card from '@/components/Card';

interface ConfirmCancelModalProps {
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export default function ConfirmCancelModal({
  onConfirm,
  onCancel,
  loading = false,
}: ConfirmCancelModalProps) {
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
          <h3 className="text-lg font-semibold text-letters">Cancel Session</h3>
          <p className="mt-2 text-sm text-letters/80">
            Are you sure you want to cancel this session? This action cannot be
            undone.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="rounded-lg border border-secondary/30 px-4 py-2 text-sm font-medium text-letters hover:bg-secondary/10 disabled:opacity-50"
            >
              No, Keep It
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {loading ? 'Canceling…' : 'Yes, Cancel'}
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
