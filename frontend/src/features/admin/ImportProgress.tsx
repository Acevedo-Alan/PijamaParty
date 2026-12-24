import { useId, type ReactNode } from 'react';
import { ImportBlock } from './ImportBlock.tsx';
import type { ImportQueue } from './useImportQueue.ts';

interface ImportProgressProps<T, R> {
  queue: Pick<ImportQueue<T, R>, 'items' | 'running' | 'stop' | 'resume'>;
  texts: {
    title: string;
    stop: string;
    done: string;
    retry: (pending: number) => string;
    unfinished: (pending: number, rejected: number) => string;
    rejected: (count: number) => string;
  };
  /** "3 de 8 subidas". */
  count: string;
  now: (value: T) => string;
  itemKey: (value: T) => string;
  itemTitle: (value: T) => string;
  children?: ReactNode;
}

/** The progress of an import, its stop and retry buttons, and what could not be done, with its reason (UC-48, UC-49). */
export function ImportProgress<T, R>({ queue, texts, count, now, itemKey, itemTitle, children }: ImportProgressProps<T, R>) {
  const titleId = useId();
  const { items, running } = queue;
  const done = items.filter((item) => item.state === 'done').length;
  const notDone = items.filter((item) => item.state === 'failed' || item.state === 'rejected');
  const pending = items.filter((item) => item.state === 'failed' || item.state === 'waiting').length;
  const sending = items.find((item) => item.state === 'sending');
  const complete = pending + notDone.length === 0;
  return (
    <section className="admin-section" aria-label={texts.title}>
      <h2 id={titleId}>{texts.title}</h2>
      <progress
        className="import-progress"
        max={items.length}
        value={done + notDone.length + (sending?.progress ?? 0)}
        aria-labelledby={titleId}
      />
      <p>{count}</p>
      {sending !== undefined && <p className="admin-card-meta">{now(sending.value)}</p>}
      {!running && (
        <p role="status" className={complete ? 'form-ok' : undefined}>
          {complete ? texts.done : texts.unfinished(pending, notDone.length)}
        </p>
      )}
      <div className="admin-actions">
        {running && (
          <button type="button" className="btn btn-secondary" onClick={queue.stop}>
            {texts.stop}
          </button>
        )}
        {!running && pending > 0 && (
          <button type="button" className="btn" onClick={queue.resume}>
            {texts.retry(pending)}
          </button>
        )}
      </div>
      {notDone.length > 0 && (
        <ImportBlock title={texts.rejected(notDone.length)} open>
          {notDone.map(({ value, reason }) => (
            <li key={itemKey(value)}>
              <strong>{itemTitle(value)}</strong>: {reason}
            </li>
          ))}
        </ImportBlock>
      )}
      {children}
    </section>
  );
}
