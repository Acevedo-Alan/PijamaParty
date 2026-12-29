import type { ReactNode } from 'react';
import { Badge } from './Badge.tsx';
import { cn } from './cn.ts';

/** What a state means, the same in every list of the back office (T-E8-50). */
export type StatusTone = 'good' | 'wait' | 'bad' | 'off';

const LOOK = {
  good: { badge: 'success', dot: 'bg-[var(--state-good-dot)]' },
  wait: { badge: 'warning', dot: 'bg-[var(--state-wait-dot)]' },
  bad: { badge: 'danger', dot: 'bg-[var(--state-bad-dot)]' },
  off: { badge: 'off', dot: 'bg-[var(--state-off-dot)]' },
} as const;

/** The dot alone, for a place too narrow for the badge, always beside the state's name. */
export function StatusDot({ tone, className }: { tone: StatusTone; className?: string }) {
  return <span aria-hidden="true" className={cn('inline-block size-2 shrink-0 rounded-full', LOOK[tone].dot, className)} />;
}

/**
 * The one way the back office shows a state: a dot and its name, in one of four tones. The name says it; the color
 * only helps to scan. Which state has which tone is in features/admin/statusTone.ts.
 */
export function StatusBadge({ tone, className, children }: { tone: StatusTone; className?: string; children: ReactNode }) {
  return (
    <Badge tone={LOOK[tone].badge} data-tone={tone} className={cn('max-w-full', className)}>
      <StatusDot tone={tone} />
      {children}
    </Badge>
  );
}
