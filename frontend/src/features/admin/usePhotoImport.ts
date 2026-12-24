import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { SessionExpiredError } from './adminSession.ts';
import type { ImportProduct, MatchedFolder } from './photoImportApi.ts';
import { DamagedPhotoError, type ZipPhoto } from './photoZip.ts';
import { uploadImage } from './productsApi.ts';
import { shrinkPhoto, uploadName } from './shrinkPhoto.ts';
import { uploadRejection } from './uploadRejection.ts';

/** UC-48: a busy server (503) is asked again this many times before the photo counts as failed. */
const BUSY_RETRIES = 3;
const BUSY_WAIT_MS = 3000;
/** This many photos in a row that cannot be sent pause the import: the connection is down, not the photos. */
const MAX_FAILURES_IN_A_ROW = 3;

export interface ImportItem {
  product: ImportProduct;
  photo: ZipPhoto;
  /** `failed` can be sent again; `rejected` would get the same answer. */
  state: 'waiting' | 'uploading' | 'uploaded' | 'failed' | 'rejected';
  progress: number;
  reason?: string;
}

type Outcome = Pick<ImportItem, 'state' | 'reason'>;

const messages = esAdmin.photoImport;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function send({ product, photo }: ImportItem, onProgress: (sent: number) => void): Promise<Outcome> {
  let file: File;
  try {
    file = await photo.read();
  } catch (error) {
    if (error instanceof DamagedPhotoError) {
      return { state: 'rejected', reason: messages.refusals.DAMAGED };
    }
    // The browser can no longer read the zip: it was moved, changed or deleted.
    return { state: 'failed', reason: messages.zipGone };
  }
  const bytes = await shrinkPhoto(file);
  for (let attempt = 0; ; attempt++) {
    const answer = await uploadImage(product.id, bytes, uploadName(file, bytes), null, photo.key, onProgress);
    if (answer.status === 'busy') {
      if (attempt === BUSY_RETRIES) {
        return { state: 'failed', reason: messages.busy };
      }
      await wait(BUSY_WAIT_MS);
      continue;
    }
    // The same original shrunk by another browser: it is already in the product.
    if (answer.status === 'uploaded' || (answer.status === 'invalid' && answer.problem === 'KEY_REUSED')) {
      return { state: 'uploaded' };
    }
    return { state: 'rejected', reason: uploadRejection(answer) };
  }
}

/** Uploads the photos of an import one after the other; one that fails never stops the others (UC-48). */
export function usePhotoImport() {
  const queryClient = useQueryClient();
  const [items, setItems] = useState<ImportItem[]>([]);
  const [running, setRunning] = useState(false);
  // The items as the loop reads them between renders, and whether it was asked to stop.
  const current = useRef<ImportItem[]>([]);
  const stopped = useRef(false);
  const isStopped = () => stopped.current;

  const commit = useCallback((next: ImportItem[]) => {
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
        const patch = (change: Partial<ImportItem>) => {
          commit(current.current.map((other, index) => (index === at ? { ...other, ...change } : other)));
        };
        patch({ state: 'uploading', progress: 0 });
        let outcome: Outcome;
        try {
          outcome = await send(item, (progress) => {
            patch({ progress });
          });
        } catch (error) {
          if (error instanceof SessionExpiredError) {
            // The layout opens the sign-in page; importing the zip again skips what was uploaded.
            patch({ state: 'waiting' });
            return;
          }
          outcome = { state: 'failed', reason: messages.notSent };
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
    start: (folders: MatchedFolder[]) => {
      commit(
        folders.flatMap(({ product, toUpload }) =>
          toUpload.map((photo): ImportItem => ({ product, photo, state: 'waiting', progress: 0 })),
        ),
      );
      void run();
    },
    /** Sends what failed and what was left waiting. */
    resume: () => {
      commit(
        current.current.map((item) =>
          item.state === 'failed' ? { product: item.product, photo: item.photo, state: 'waiting', progress: 0 } : item,
        ),
      );
      void run();
    },
    /** The photo on its way ends; the rest wait. */
    stop: () => {
      stopped.current = true;
    },
    reset: () => {
      commit([]);
    },
  };
}
