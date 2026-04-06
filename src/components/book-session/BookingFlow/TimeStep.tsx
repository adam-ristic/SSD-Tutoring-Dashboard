'use client';

import type { TimeSlot } from '@/lib/book-session/types';
import { cn } from '@/lib/utils';

export interface TimeStepProps {
  slots: TimeSlot[];
  selectedSlot: TimeSlot | null;
  onSelect: (slot: TimeSlot) => void;
  loading?: boolean;
  className?: string;
}

export default function TimeStep({
  slots,
  selectedSlot,
  onSelect,
  loading = false,
  className,
}: TimeStepProps) {
  if (loading) {
    return (
      <div className={cn('w-full max-w-[520px]', className)}>
        <p className="mb-4 text-base font-medium text-letters">Select a time slot</p>
        <p className="text-sm text-letters/70">Loading available slots...</p>
      </div>
    );
  }

  if (slots.length === 0) {
    return (
      <div className={cn('w-full max-w-[520px]', className)}>
        <p className="mb-4 text-base font-medium text-letters">Select a time slot</p>
        <p className="text-sm text-letters/70">
          No available slots for this date. Please choose a different day.
        </p>
      </div>
    );
  }

  return (
    <div className={cn('w-full max-w-[520px]', className)}>
      <p className="mb-4 text-base font-medium text-letters">
        Select a time slot
      </p>
      <div className="grid grid-cols-2 gap-2">
        {slots.map((slot) => {
          const isSelected = selectedSlot?.id === slot.id;
          return (
            <button
              key={slot.id}
              type="button"
              onClick={() => onSelect(slot)}
              className={cn(
                'rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors',
                isSelected
                  ? 'border-secondary bg-secondary text-cards'
                  : 'border-secondary/50 bg-secondary/5 text-secondary hover:bg-secondary/10'
              )}
            >
              {slot.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
