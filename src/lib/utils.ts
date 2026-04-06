import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merges class names with Tailwind-aware conflict resolution.
 * Later classes override earlier ones when they conflict (e.g. padding, colors).
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
