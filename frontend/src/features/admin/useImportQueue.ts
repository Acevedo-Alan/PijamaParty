import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { ServerFailureError, SessionExpiredError } from './adminSession.ts';

/** UC-48, UC-49: a busy server (503) is asked again this many times before the item counts as failed. */
const RETRIES = 3;
const BUSY_WAIT_MS = 3000;
/** UC-48 (T-E8-48): the wait after a first failure of the server (500, 502, 504); each next one is twice as long. */
const FAILURE_WAIT_MS = 2000;
/** This many items in a row that cannot be sent pause the import: the connection is down, not the items. */
const MAX_FAILURES_IN_A_ROW = 3;

/** `failed` can be sent again; `rejected` would get the same answer. */
export type ImportState = 'waiting' | 'sending' | 'done' | 'failed' | 'rejected';

export interface QueueItem<T, R = never> {
  value: T;
  state: ImportState;
  /** From 0 to 1, of the item being sent. */
  progress: number;
  reason?: string;
  /** What a done item left. */
  result?: R;
}

export type SendOutcome<R = never> = Pick<QueueItem<unknown, R>, 'state' | 'reason' | 'result'>;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Sends again while the server says it is busy (503) or fails (500, 502, 504: a `ServerFailureError`), at most 3 more
 * times in all. Null when it is still busy; the last failure is thrown. Any other answer or error ends it at once.
 */
export async function whileBusy<A extends { status: string }>(send: () => Promise<A>): Promise<Exclude<A, { status: 'busy' }> | null> {
  for (let retriesLeft = RETRIES, failureWait = FAILURE_WAIT_MS; ; retriesLeft--) {
    let pause = BUSY_WAIT_MS;
    try {
      const answer = await send();
      if (answer.status !== 'busy') {
        return answer as Exclude<A, { status: 'busy' }>;
      }
      if (retriesLeft === 0) {
        return null;
      }
    } catch (error) {
      if (!(error instanceof ServerFailureError) || retriesLeft === 0) {
        throw error;
      }
      pause = failureWait;
      failureWait *= 2;
    }
    await wait(pause);
  }
}

/** Sends the items of an import one after the other; one that fails never stops the others (UC-48, UC-49). */
export function useImportQueue<T, R = never>(
  send: (value: T, onProgress: (sent: number) => void) => Promise<SendOutcome<R>>,
) {
  const queryClient = useQueryClient();
  const [items, setItems] = useState<QueueItem<T, R>[]>([]);
  const [running, setRunning] = useState(false);
  // The items as the loop reads them between renders, and whether it was asked to stop.
  const current = useRef<QueueItem<T, R>[]>([]);
  const stopped = useRef(false);
  const isStopped = () => stopped.current;

  const commit = useCallback((next: QueueItem<T, R>[]) => {
    current.current = next;
    setItems(next);
  }, []);

  useEffect(
    () => () => {
      stopped.current = true;
    },
    [],
  );

  async function run() {
    stopped.current = false;
    setRunning(true);
    let failures = 0;
    try {
      for (let at = 0; at < current.current.length && !isStopped(); at++) {
        const item = current.current[at];
        if (item?.state !== 'waiting') {
          continue;
        }
        const patch = (change: Partial<QueueItem<T, R>>) => {
          commit(current.current.map((other, index) => (index === at ? { ...other, ...change } : other)));
        };
        patch({ state: 'sending', progress: 0 });
        let outcome: SendOutcome<R>;
        try {
          outcome = await send(item.value, (progress) => {
            patch({ progress });
          });
        } catch (error) {
          if (error instanceof SessionExpiredError) {
            // The layout opens the sign-in page; importing the file again skips what was done.
            patch({ state: 'waiting' });
            return;
          }
          const { serverFailed, notSent } = esAdmin.importQueue;
          outcome = { state: 'failed', reason: error instanceof ServerFailureError ? serverFailed : notSent };
        }
        patch(outcome);
        failures = outcome.state === 'failed' ? failures + 1 : 0;
        if (failures === MAX_FAILURES_IN_A_ROW) {
          return;
        }
      }
    } finally {
      setRunning(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    }
  }

  return {
    items,
    running,
    start: (values: T[]) => {
      commit(values.map((value) => ({ value, state: 'waiting', progress: 0 })));
      void run();
    },
    /** Sends what failed and what was left waiting. */
    resume: () => {
      commit(
        current.current.map((item) => (item.state === 'failed' ? { value: item.value, state: 'waiting', progress: 0 } : item)),
      );
      void run();
    },
    /** The item on its way ends; the rest wait. */
    stop: () => {
      stopped.current = true;
    },
    reset: () => {
      commit([]);
    },
  };
}

export type ImportQueue<T, R> = ReturnType<typeof useImportQueue<T, R>>;
