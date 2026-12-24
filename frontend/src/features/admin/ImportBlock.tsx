import type { ReactNode } from 'react';

/** A list of an import with its count, folded when it is only for information (UC-48, UC-49). */
export function ImportBlock({ title, open = false, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="import-block" open={open}>
      <summary>{title}</summary>
      <ul className="import-list">{children}</ul>
    </details>
  );
}
