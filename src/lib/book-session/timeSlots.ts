import type { TimeSlot } from './types';

/**
 * Build 30-min slots from 9:00 AM to 1:00 PM.
 * Replace with API when backend is ready.
 */
export function buildTimeSlots(): TimeSlot[] {
  const slots: TimeSlot[] = [];
  const startHour = 9;
  const endHour = 13;
  for (let h = startHour; h < endHour; h++) {
    for (const half of [0, 30]) {
      const startM = h * 60 + half;
      const endM = half === 0 ? startM + 30 : (h + 1) * 60;
      if (endM > endHour * 60) break;
      const fmt = (minutes: number) => {
        const hour = Math.floor(minutes / 60);
        const min = minutes % 60;
        const period = hour >= 12 ? 'PM' : 'AM';
        const h12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
        return `${h12}:${min.toString().padStart(2, '0')} ${period}`;
      };
      const startStr = `${h.toString().padStart(2, '0')}:${half.toString().padStart(2, '0')}`;
      const endStr =
        endM % 60 === 0
          ? `${Math.floor(endM / 60).toString().padStart(2, '0')}:00`
          : `${Math.floor(endM / 60).toString().padStart(2, '0')}:30`;
      slots.push({
        id: `slot-${startStr}-${endStr}`,
        start: startStr,
        end: endStr,
        label: `${fmt(startM)} - ${fmt(endM)}`,
      });
    }
  }
  return slots;
}
