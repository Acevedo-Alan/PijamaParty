import type { ReactNode } from 'react';
import './Foldout.css';

interface FoldoutProps {
  title: string;
  /** Open when it first shows. */
  defaultOpen?: boolean;
  children: ReactNode;
}

/**
 * T-E7-103, T-E7-121: a folding section, shared by the FAQ and the product page. The browser's own disclosure: the
 * keyboard, the expanded state for screen readers and the folding itself work without a script, and searching in the
 * page opens the one with the text.
 */
export function Foldout({ title, defaultOpen = false, children }: FoldoutProps) {
  return (
    <details className="foldout" open={defaultOpen}>
      <summary>{title}</summary>
      <div className="foldout-body">{children}</div>
    </details>
  );
}
