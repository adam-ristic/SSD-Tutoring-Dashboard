import { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';
export type ButtonRadius = 'none' | 'sm' | 'md' | 'lg' | 'xl' | 'full';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual style. Primary for main actions, secondary for less emphasis, danger for destructive actions. */
  variant?: ButtonVariant;
  /** Controls padding and font size. Use "icon" for icon-only square buttons. */
  size?: ButtonSize;
  /** Corner roundness. */
  radius?: ButtonRadius;
  /** When true, button stretches to full width of container. */
  fullWidth?: boolean;
  /** Shows spinner and "Loading...", disables the button. */
  loading?: boolean;
  children?: ReactNode;
}

const baseClasses =
  'inline-flex items-center justify-center font-semibold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50';

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-cards hover:opacity-90 active:opacity-80',
  secondary:
    'border border-secondary text-secondary hover:bg-secondary/10 active:bg-secondary/20',
  danger:
    'bg-red-600 text-white hover:bg-red-700 active:bg-red-800',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-base',
  lg: 'px-6 py-3 text-lg',
  icon: 'size-10 p-0 text-base',
};

const radiusClasses: Record<ButtonRadius, string> = {
  none: 'rounded-none',
  sm: 'rounded-sm',
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  full: 'rounded-full',
};

const focusClasses =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50';

export default function Button({
  variant = 'primary',
  size = 'md',
  radius = 'xl',
  fullWidth = false,
  loading = false,
  disabled,
  children,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        baseClasses,
        variantClasses[variant],
        sizeClasses[size],
        radiusClasses[radius],
        focusClasses,
        fullWidth && 'w-full',
        className
      )}
      disabled={disabled ?? loading}
      {...props}
    >
      {loading ? (
        <span className="inline-flex items-center gap-2">
          <span
            className="size-4 shrink-0 rounded-full border-2 border-current border-t-transparent animate-spin"
            aria-hidden
          />
          Loading...
        </span>
      ) : (
        children
      )}
    </button>
  );
}
