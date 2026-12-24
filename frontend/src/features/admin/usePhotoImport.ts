import { esAdmin } from '../../i18n/esAdmin.ts';
import type { ImportProduct, MatchedFolder } from './photoImportApi.ts';
import { DamagedPhotoError, type ZipPhoto } from './photoZip.ts';
import { uploadImage } from './productsApi.ts';
import { shrinkPhoto, uploadName } from './shrinkPhoto.ts';
import { uploadRejection } from './uploadRejection.ts';
import { useImportQueue, whileBusy, type SendOutcome } from './useImportQueue.ts';

interface PhotoUpload {
  product: ImportProduct;
  photo: ZipPhoto;
}

const messages = esAdmin.photoImport;

async function send({ product, photo }: PhotoUpload, onProgress: (sent: number) => void): Promise<SendOutcome> {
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
  const answer = await whileBusy(() =>
    uploadImage(product.id, bytes, uploadName(file, bytes), { color: null, sizeTable: photo.sizeTable }, photo.key, onProgress),
  );
  if (answer === null) {
    return { state: 'failed', reason: esAdmin.importQueue.busy };
  }
  // KEY_REUSED: the same original shrunk by another browser, so it is already in the product.
  if (answer.status === 'uploaded' || (answer.status === 'invalid' && answer.problem === 'KEY_REUSED')) {
    return { state: 'done' };
  }
  return { state: 'rejected', reason: uploadRejection(answer) };
}

/** UC-48: uploads the photos of an import one after the other. */
export function usePhotoImport() {
  const queue = useImportQueue(send);
  return {
    ...queue,
    start: (folders: MatchedFolder[]) => {
      queue.start(folders.flatMap(({ product, toUpload }) => toUpload.map((photo) => ({ product, photo }))));
    },
  };
}
