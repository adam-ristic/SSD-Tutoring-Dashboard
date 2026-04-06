import { HiCalendar } from 'react-icons/hi2';
import Card from '@/components/Card';

interface DateRangeFilterProps {
  startDate: string;
  endDate: string;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onFilter: () => void;
  disabled?: boolean;
}

export default function DateRangeFilter({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  onFilter,
  disabled = false,
}: DateRangeFilterProps) {
  return (
    <Card className="mb-6 " padding="lg">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label className="mb-2 block text-sm font-medium text-letters">
            Date Range
          </label>
          <div className="flex gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => onStartDateChange(e.target.value)}
              className="flex-1 rounded border border-secondary/20 px-3 py-2 text-sm text-letters bg-background"
            />
            <span className="flex items-center text-letters/60">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => onEndDateChange(e.target.value)}
              className="flex-1 rounded border border-secondary/20 px-3 py-2 text-sm text-letters bg-background"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={onFilter}
          disabled={disabled}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-white transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          <HiCalendar className="h-4 w-4" />
          Filter
        </button>
      </div>
    </Card>
  );
}
