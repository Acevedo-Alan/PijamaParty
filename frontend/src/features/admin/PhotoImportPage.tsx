import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { SessionExpiredError } from './adminSession.ts';
import { DropZone } from './DropZone.tsx';
import { Feedback } from './Feedback.tsx';
import { ImportBlock } from './ImportBlock.tsx';
import { ImportProgress } from './ImportProgress.tsx';
import { useBackToList } from './listReturn.ts';
import { previewPhotoImport, type PhotoImportPreview } from './photoImportApi.ts';
import { readPhotoZip, type RefusedFile } from './photoZip.ts';
import { usePhotoImport } from './usePhotoImport.ts';
import { useUnsavedWarning } from './useUnsavedWarning.tsx';

const messages = esAdmin.photoImport;

interface Preview extends PhotoImportPreview {
  refused: RefusedFile[];
}

function RefusedFiles({ files }: { files: RefusedFile[] }) {
  return (
    files.length > 0 && (
      <ImportBlock title={messages.refused(files.length)} open>
        {files.map(({ path, reason }, index) => (
          <li key={`${String(index)}-${path}`}>
            <strong>{path}</strong>: {messages.refusals[reason]}
          </li>
        ))}
      </ImportBlock>
    )
  );
}

function PreviewBlocks({ preview }: { preview: Preview }) {
  const { matched, unknown, repeated, productsWithoutPhotos, refused } = preview;
  return (
    <>
      {matched.length > 0 && (
        <ImportBlock title={messages.matched(matched.length)} open>
          {matched.map(({ folder, product, toUpload, alreadyUploaded, beyondLimit }) => (
            <li key={folder}>
              <strong>{product.name}</strong>
              <span className="admin-card-meta">{messages.folder(folder)}</span>
              {toUpload.length > 0 && (
                <p>
                  {messages.toUpload(toUpload.length)}: {toUpload.map((photo) => photo.fileName).join(', ')}
                </p>
              )}
              {toUpload.some((photo) => photo.sizeTable) && (
                <p>
                  {messages.sizeTables}:{' '}
                  {toUpload.filter((photo) => photo.sizeTable).map((photo) => photo.fileName).join(', ')}
                </p>
              )}
              {alreadyUploaded.length > 0 && <p>{messages.alreadyUploaded(alreadyUploaded.length)}</p>}
              {beyondLimit.length > 0 && (
                <p className="form-error">
                  {messages.beyondLimit}: {beyondLimit.map((photo) => photo.fileName).join(', ')}
                </p>
              )}
            </li>
          ))}
        </ImportBlock>
      )}
      {unknown.length + repeated.length > 0 && (
        <ImportBlock title={messages.unknown(unknown.length + repeated.length)} open>
          {unknown.map(({ folder, photos }) => (
            <li key={folder}>
              <strong>{folder}</strong>: {messages.unknownFolder(photos)}
            </li>
          ))}
          {repeated.map(({ folder, product }) => (
            <li key={folder}>
              <strong>{folder}</strong>: {messages.repeatedFolder(product.name)}
            </li>
          ))}
        </ImportBlock>
      )}
      <RefusedFiles files={refused} />
      {productsWithoutPhotos.length > 0 && (
        <ImportBlock title={messages.withoutPhotos(productsWithoutPhotos.length)}>
          {productsWithoutPhotos.map(({ id, name }) => (
            <li key={id}>{name}</li>
          ))}
        </ImportBlock>
      )}
    </>
  );
}

/**
 * UC-48 at /admin/productos/importar-fotos: a zip with one folder per product, a preview of what goes where, and after
 * confirming, the photos one by one. The zip is read here and never sent (photoZip.ts).
 */
export function PhotoImportPage() {
  const back = useBackToList('/admin/productos');
  const hintId = useId();
  const upload = usePhotoImport();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState<RefusedFile[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  // Only the last zip picked is shown.
  const picked = useRef(0);
  const leaving = useUnsavedWarning(upload.running, messages.leave);

  const { items, running } = upload;
  const started = items.length > 0;
  const sizeTables = preview?.matched.reduce((sum, { toUpload }) => sum + toUpload.filter((photo) => photo.sizeTable).length, 0) ?? 0;
  const total = preview?.matched.reduce((sum, { toUpload }) => sum + toUpload.length, 0) ?? 0;

  async function pick(file: File) {
    const turn = ++picked.current;
    setReading(true);
    setError(null);
    setRefused([]);
    setPreview(null);
    upload.reset();
    try {
      const zip = await readPhotoZip(file);
      if (zip.status === 'refused') {
        if (turn === picked.current) {
          setError(messages.problems[zip.problem]);
          setRefused(zip.refused);
        }
        return;
      }
      const planned = await previewPhotoImport(zip.folders);
      if (turn === picked.current) {
        setPreview({ ...planned, refused: zip.refused });
      }
    } catch (cause) {
      if (turn === picked.current && !(cause instanceof SessionExpiredError)) {
        setError(messages.previewFailed);
      }
    } finally {
      if (turn === picked.current) {
        setReading(false);
      }
    }
  }

  return (
    <>
      {leaving}
      <title>{`${messages.title} · ${esAdmin.title}`}</title>
      <Link to={back.to} className="back-link">
        {esAdmin.productEdit.backToList}
      </Link>
      <h1>{messages.title}</h1>
      <div id={hintId} className="import-help">
        <p>{messages.intro}</p>
        <ul>
          {messages.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
      </div>
      <DropZone
        label={messages.file}
        hint={messages.dropHint}
        accept=".zip,application/zip,application/x-zip-compressed"
        describedBy={hintId}
        disabled={running || reading}
        onFiles={([file]) => {
          if (file !== undefined) {
            void pick(file);
          }
        }}
      />
      {reading && <p role="status">{messages.reading}</p>}
      <Feedback notice={error === null ? null : { kind: 'error', text: error }} />
      <RefusedFiles files={refused} />
      {preview !== null && !started && (
        <section className="admin-section" aria-label={messages.preview}>
          <h2>{messages.preview}</h2>
          <p role="status">{total === 0 ? messages.nothing : messages.summary(total)}</p>
          {sizeTables > 0 && <p>{messages.sizeTableCount(sizeTables)}</p>}
          {total > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                upload.start(preview.matched);
              }}
            >
              {messages.confirm(total)}
            </button>
          )}
          <PreviewBlocks preview={preview} />
        </section>
      )}
      {started && (
        <ImportProgress
          queue={upload}
          texts={messages.progress}
          count={messages.count(items.filter((item) => item.state === 'done').length, items.length)}
          now={({ product, photo }) => messages.now(product.name, photo.fileName)}
          itemKey={({ product, photo }) => `${product.id}-${photo.key}`}
          itemTitle={({ product, photo }) => `${product.name}, ${photo.fileName}`}
        />
      )}
    </>
  );
}
