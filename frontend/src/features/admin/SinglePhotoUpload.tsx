import { useState } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { Field, FieldInput, FieldLabel } from '../../components/ui/Field.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { newIdempotencyKey } from './adminSession.ts';
import type { Notice } from './Feedback.tsx';
import type { PhotoRefusal } from './homeBannerApi.ts';
import { shrinkPhoto, uploadName } from './shrinkPhoto.ts';

const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp';

/**
 * The photo being uploaded. Its key and shrunk bytes are kept, so "Retry" sends exactly the same upload and the
 * server never stores it twice (UC-06).
 */
interface PendingPhoto {
  file: File;
  key: string;
  bytes: Blob | null;
  state: 'shrinking' | 'uploading' | 'failed';
  progress: number;
  reason?: string;
}

/** The reason of an answer that will not change by sending the same photo again. */
function rejection(answer: Exclude<PhotoRefusal, { status: 'busy' }>): string {
  return answer.status === 'fileTooLarge' ? esAdmin.photos.fileTooLarge : esAdmin.photos.problems[answer.problem];
}

interface SinglePhotoUploadProps<T> {
  label: string;
  hint: string;
  send: (
    bytes: Blob,
    fileName: string,
    idempotencyKey: string,
    onProgress: (sent: number) => void,
  ) => Promise<T | PhotoRefusal>;
  onUploaded: (answer: T) => void;
  onNotice: (notice: Notice | null) => void;
}

/** UC-32: a field for the one photo of a part of the home page, which uploads it as soon as it is chosen. */
export function SinglePhotoUpload<T extends { status: 'uploaded' }>({
  label,
  hint,
  send,
  onUploaded,
  onNotice,
}: SinglePhotoUploadProps<T>) {
  const [photo, setPhoto] = useState<PendingPhoto | null>(null);
  // Picking the same file again needs a fresh input.
  const [inputVersion, setInputVersion] = useState(0);

  async function upload(pending: PendingPhoto, bytes: Blob) {
    setPhoto({ ...pending, bytes, state: 'uploading', progress: 0 });
    let answer: T | PhotoRefusal;
    try {
      answer = await send(bytes, uploadName(pending.file, bytes), pending.key, (progress) => {
        setPhoto((current) => (current?.key === pending.key ? { ...current, progress } : current));
      });
    } catch {
      setPhoto({ ...pending, bytes, state: 'failed', progress: 0, reason: esAdmin.photos.connectionLost });
      return;
    }
    switch (answer.status) {
      case 'uploaded':
        setPhoto(null);
        onUploaded(answer);
        onNotice({ kind: 'ok', text: esAdmin.photos.uploaded });
        break;
      case 'busy':
        setPhoto({ ...pending, bytes, state: 'failed', progress: 0, reason: esAdmin.photos.busy });
        break;
      default:
        // Sending it again changes nothing: the administrator picks another photo.
        setPhoto(null);
        onNotice({ kind: 'error', text: rejection(answer) });
    }
  }

  async function pick(file: File) {
    onNotice(null);
    setInputVersion((version) => version + 1);
    const pending: PendingPhoto = { file, key: newIdempotencyKey(), bytes: null, state: 'shrinking', progress: 0 };
    setPhoto(pending);
    await upload(pending, await shrinkPhoto(file));
  }

  const uploading = photo !== null && photo.state !== 'failed';

  return (
    <>
      <Field hint={hint}>
        <FieldLabel>{label}</FieldLabel>
        <FieldInput
          key={inputVersion}
          name="photo"
          type="file"
          accept={ACCEPTED_TYPES}
          disabled={uploading}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file !== undefined) {
              void pick(file);
            }
          }}
        />
      </Field>
      {photo !== null && (
        <div className={`upload-row ${photo.state}`}>
          <div className="upload-head">
            <span className="upload-name">{photo.file.name}</span>
            <span className="admin-card-meta">{esAdmin.photos.states[photo.state]}</span>
          </div>
          <progress max={1} value={photo.progress} aria-label={esAdmin.photos.progress(photo.file.name)} />
          {photo.reason !== undefined && (
            <p className="form-error" role="alert">
              {photo.reason}
            </p>
          )}
          {photo.state === 'failed' && photo.bytes !== null && (
            <div className="admin-actions">
              <Button variant="primary"
                onClick={() => {
                  const { bytes } = photo;
                  if (bytes !== null) {
                    void upload(photo, bytes);
                  }
                }}
              >
                {esAdmin.photos.retry}
              </Button>
              <Button
                onClick={() => {
                  setPhoto(null);
                }}
              >
                {esAdmin.photos.dismissShort}
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
