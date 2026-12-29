import type { ReactNode } from 'react';
import { cn } from './cn.ts';

interface EmptyStateProps {
  title: string;
  children?: ReactNode;
  /** A decorative drawing above the title: the store's chibi (T-E8-50). */
  picture?: ReactNode;
  className?: string;
}

/** What a block shows before it has anything (D-E8-12): a drawing, a short title and one line on what will appear. */
export function EmptyState({ title, children, picture, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-input/60 px-4 py-8',
        'text-center',
        className,
      )}
    >
      {picture}
      <p className="m-0 text-[15px] font-bold text-foreground">{title}</p>
      {children !== undefined && <div className="max-w-sm text-[13px] text-muted-foreground">{children}</div>}
    </div>
  );
}
