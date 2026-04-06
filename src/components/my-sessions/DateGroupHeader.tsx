import dayjs from 'dayjs';

interface DateGroupHeaderProps {
  dateKey: string;
}

export default function DateGroupHeader({ dateKey }: DateGroupHeaderProps) {
  const date = dayjs(dateKey);
  const isPast = date.isBefore(dayjs(), 'day');

  return (
    <div className="mb-4 flex items-center gap-3 pl-3">
      <div
        className={`h-2 w-2 rounded-full ${
          isPast ? 'bg-letters/40' : 'bg-primary'
        }`}
      />
      <h2 className="text-lg font-semibold text-letters">
        {date.format('MMMM D, YYYY')}
      </h2>
    </div>
  );
}
