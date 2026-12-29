import type { ComponentProps } from 'react';
import { cn } from './cn.ts';
import { formatNumber } from '../../i18n/formatNumber.ts';

interface FilterChipProps extends Omit<ComponentProps<'button'>, 'type'> {
  pressed: boolean;
  /** How many rows it lets through; left out when it is not known. */
  count?: number;
}

/** A filter that is on or off, with how many rows it holds (T-E8-44). On, it is filled and bold, not only tinted. */
export function FilterChip({ pressed, count, className, children, ...props }: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cn(
        'inline-flex min-h-9 max-[639px]:min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] whitespace-nowrap',
        'transition-colors duration-[var(--dur-fast)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        pressed
          ? 'border-primary bg-accent font-bold text-accent-foreground'
          : 'border-input bg-card font-medium text-foreground hover:border-primary-text hover:bg-muted',
        className,
      )}
      {...props}
    >
      {children}
      {count !== undefined && (
        <>
          {' '}
          <span className="tabular-nums opacity-80">{formatNumber(count)}</span>
        </>
      )}
    </button>
  );
}
