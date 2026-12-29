import { useId, useRef, useState, type SubmitEvent } from 'react';
import { Link } from 'react-router';
import { es } from '../../i18n/es.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { saveFile } from '../account/fileDownload.ts';
import type { Audience } from '../catalog/audience.ts';
import type { Season } from '../catalog/listingCriteria.ts';
import { SessionExpiredError } from './adminSession.ts';
import { DropZone } from './DropZone.tsx';
import { Feedback } from './Feedback.tsx';
import { ImportBlock } from './ImportBlock.tsx';
import { ImportProgress } from './ImportProgress.tsx';
import { useBackToList } from './listReturn.ts';
import { readProductCsv, type CsvProduct } from './productCsv.ts';
import { previewProductImport, type NewProduct, type ProductImportPreview, type SharedDetails } from './productImportApi.ts';
import { AUDIENCES, SEASONS } from './productOptions.ts';
import { importReport, photoFolders, reviewNotes, sizePricesText } from './productImportReport.ts';
import { useProductImport } from './useProductImport.ts';
import { useUnsavedWarning } from './useUnsavedWarning.tsx';

const messages = esAdmin.productImport;
/** A longer list of new products starts folded, so what needs a look stays in sight. */
const OPEN_UP_TO = 20;

interface Preview extends ProductImportPreview {
  misshapen: CsvProduct[];
}

function rowTitle({ name, number }: CsvProduct): string {
  return name.trim() === '' ? messages.unnamed(number) : name.trim();
}

function PreviewBlocks({ preview }: { preview: Preview }) {
  const { created, existing, rejected, misshapen, newCategories } = preview;
  const toClassify = created.filter((product) => product.reviewCategory);
  const priced = created.filter((product) => product.reviewPrice);
  const bySize = created.filter((product) => product.sizePrices.length > 0);
  const undescribed = created.filter(({ row }) => row.description.trim() === '');
  const stocked = created.filter((product) => product.stockIgnored);
  return (
    <>
      {rejected.length + misshapen.length > 0 && (
        <ImportBlock title={messages.rejected(rejected.length + misshapen.length)} open>
          {rejected.map(({ row, problems }) => (
            <li key={row.number}>
              <strong>{rowTitle(row)}</strong>: {problems.map((problem) => messages.problems[problem]).join(' ')}
            </li>
          ))}
          {misshapen.map((row) => (
            <li key={row.number}>
              <strong>{rowTitle(row)}</strong>: {messages.misshapen}
            </li>
          ))}
        </ImportBlock>
      )}
      {newCategories.length > 0 && (
        <ImportBlock title={messages.newCategories(newCategories.length)} open>
          {newCategories.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ImportBlock>
      )}
      {created.length > 0 && (
        <ImportBlock title={messages.created(created.length)} open={created.length <= OPEN_UP_TO}>
          {created.map((product) => (
            <li key={product.row.number}>
              <strong>{rowTitle(product.row)}</strong>
              <span className="admin-card-meta">
                {messages.meta(product.category.name, product.sizePrices.length > 0 ? sizePricesText(product) : formatMoney(product.priceCents), product.sizes, product.colors)}
              </span>
              {reviewNotes(product).length > 0 && <p>{messages.reviewLine(reviewNotes(product))}</p>}
            </li>
          ))}
        </ImportBlock>
      )}
      {toClassify.length > 0 && (
        <ImportBlock title={messages.toClassify(toClassify.length)}>
          {toClassify.map(({ row, category }) => (
            <li key={row.number}>
              <strong>{rowTitle(row)}</strong>: {messages.goesTo(category.name, row.category.trim())}
            </li>
          ))}
        </ImportBlock>
      )}
      {priced.length > 0 && (
        <ImportBlock title={messages.toPrice(priced.length)} open>
          {priced.map((product) => (
            <li key={product.row.number}>
              <strong>{rowTitle(product.row)}</strong>:{' '}
              {product.sizePrices.length > 0 ? sizePricesText(product) : formatMoney(product.priceCents)}
            </li>
          ))}
        </ImportBlock>
      )}
      {bySize.length > 0 && (
        <ImportBlock title={messages.bySize(bySize.length)}>
          {bySize.map((product) => (
            <li key={product.row.number}>
              <strong>{rowTitle(product.row)}</strong>: {sizePricesText(product)}
            </li>
          ))}
        </ImportBlock>
      )}
      {undescribed.length > 0 && (
        <ImportBlock title={messages.undescribed(undescribed.length)}>
          {undescribed.map(({ row }) => (
            <li key={row.number}>{rowTitle(row)}</li>
          ))}
        </ImportBlock>
      )}
      {stocked.length > 0 && (
        <ImportBlock title={messages.stockIgnored(stocked.length)}>
          {stocked.map(({ row }) => (
            <li key={row.number}>
              <strong>{rowTitle(row)}</strong>: {row.stock.trim()}
            </li>
          ))}
        </ImportBlock>
      )}
      {existing.length > 0 && (
        <ImportBlock title={messages.existing(existing.length)} open={existing.length <= OPEN_UP_TO}>
          {existing.map(({ row, name }) => (
            <li key={row.number}>{name}</li>
          ))}
        </ImportBlock>
      )}
    </>
  );
}

/** What some rows do not bring, given once for those products, and the button that starts the import. */
function ConfirmForm({ products, onConfirm }: { products: NewProduct[]; onConfirm: (shared: SharedDetails) => void }) {
  const needsMaterial = products.some((product) => product.material === null);
  const needsSeason = products.some((product) => product.season === null);
  const needsAudience = products.some((product) => product.audience === null);
  const [material, setMaterial] = useState<string>(messages.defaultMaterial);
  const [season, setSeason] = useState<Season | ''>('');
  const [audience, setAudience] = useState<Audience | ''>('');

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((needsSeason && season === '') || (needsAudience && audience === '') || (needsMaterial && material.trim() === '')) {
      return;
    }
    onConfirm({
      ...(needsMaterial && { material }),
      ...(needsSeason && season !== '' && { season }),
      ...(needsAudience && audience !== '' && { audience }),
    });
  }

  return (
    <form className="admin-form" onSubmit={submit}>
      {(needsMaterial || needsSeason || needsAudience) && <p>{messages.sharedHint}</p>}
      {needsMaterial && (
        <label className="field">
          <span>{esAdmin.productForm.material}</span>
          <input
            value={material}
            maxLength={80}
            required
            onChange={(event) => {
              setMaterial(event.target.value);
            }}
          />
        </label>
      )}
      {needsSeason && (
        <label className="field">
          <span>{esAdmin.productForm.season}</span>
          <select
            value={season}
            required
            onChange={(event) => {
              setSeason(event.target.value as Season);
            }}
          >
            <option value="" disabled>
              {messages.pick}
            </option>
            {SEASONS.map((value) => (
              <option key={value} value={value}>
                {es.filters.seasons[value]}
              </option>
            ))}
          </select>
        </label>
      )}
      {needsAudience && (
        <label className="field">
          <span>{esAdmin.productForm.audience}</span>
          <select
            value={audience}
            required
            onChange={(event) => {
              setAudience(event.target.value as Audience);
            }}
          >
            <option value="" disabled>
              {messages.pick}
            </option>
            {AUDIENCES.map((value) => (
              <option key={value} value={value}>
                {es.audiences[value]}
              </option>
            ))}
          </select>
        </label>
      )}
      <button type="submit" className="btn">
        {messages.confirm(products.length)}
      </button>
    </form>
  );
}

/**
 * UC-49 at /admin/productos/importar: a CSV of products, a preview of what each row means, and after confirming, the
 * products one by one, hidden. At the end, a report and the folder names of the photo import (UC-48).
 */
export function ProductImportPage() {
  const back = useBackToList('/admin/productos');
  const hintId = useId();
  const queue = useProductImport();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  // Only the last file picked is shown.
  const picked = useRef(0);
  const leaving = useUnsavedWarning(queue.running, messages.leave);

  const { items, running } = queue;
  const started = items.length > 0;
  const alreadyThere = items.filter((item) => item.result?.created === false);
  const created = items.filter((item) => item.result?.created === true).length;

  async function pick(file: File) {
    const turn = ++picked.current;
    setReading(true);
    setError(null);
    setPreview(null);
    queue.reset();
    try {
      const csv = await readProductCsv(file);
      if (csv.status === 'refused') {
        if (turn === picked.current) {
          setError(messages.fileProblems[csv.problem]);
        }
        return;
      }
      const planned = await previewProductImport(csv.products);
      if (turn === picked.current) {
        setPreview({ ...planned, misshapen: csv.misshapen });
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
        hint={esAdmin.photoImport.dropHint}
        accept=".csv,text/csv"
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
      {preview !== null && !started && (
        <section className="admin-section" aria-label={messages.preview}>
          <h2>{messages.preview}</h2>
          <p role="status">{preview.created.length === 0 ? messages.nothing : messages.summary(preview.created.length)}</p>
          {preview.created.length > 0 && (
            <ConfirmForm
              products={preview.created}
              onConfirm={(shared) => {
                queue.start(preview.created, shared);
              }}
            />
          )}
          <PreviewBlocks preview={preview} />
        </section>
      )}
      {started && (
        <ImportProgress
          queue={queue}
          texts={messages.progress}
          count={messages.count(created, items.length)}
          now={({ product }) => messages.now(rowTitle(product.row))}
          itemKey={({ product }) => String(product.row.number)}
          itemTitle={({ product }) => rowTitle(product.row)}
        >
          {alreadyThere.length > 0 && (
            <ImportBlock title={messages.existing(alreadyThere.length)} open>
              {alreadyThere.map(({ value }) => (
                <li key={value.product.row.number}>{rowTitle(value.product.row)}</li>
              ))}
            </ImportBlock>
          )}
        </ImportProgress>
      )}
      {preview !== null && !running && (started || preview.created.length === 0) && (
        <section className="admin-section" aria-label={messages.downloads}>
          <h2>{messages.downloads}</h2>
          <p>{messages.downloadsHint}</p>
          <div className="admin-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                saveFile(importReport({ ...preview, items }), 'reporte-importacion.csv');
              }}
            >
              {messages.downloadReport}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                saveFile(photoFolders({ ...preview, items }), 'carpetas-de-fotos.csv');
              }}
            >
              {messages.downloadFolders}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
