import { Check, Eye } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { useMediaQuery } from '../../components/useMediaQuery.ts';
import { useConfirm } from '../../components/ui/useConfirm.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { Feedback, type Notice } from './Feedback.tsx';
import { useBackToList } from './listReturn.ts';
import { PhotosSection } from './PhotosSection.tsx';
import { ProductFields } from './ProductForm.tsx';
import { ProductPreview } from './ProductPreview.tsx';
import { blockingGaps, gapsOf, preparationOf, sectionId, type ProductGap } from './productReadiness.ts';
import { setPublished, type AdminProduct } from './productsApi.ts';
import { GapLink, ProductSteps } from './ProductSteps.tsx';
import { useAdminProduct, useCheckInStock, useInStock, useStoreProduct } from './useAdminProduct.ts';
import { useCategories } from './useCategories.ts';
import { useProductEditor, type ProductEditor } from './useProductEditor.ts';
import { useUnsavedWarning } from './useUnsavedWarning.tsx';
import { PricesSection, VariantsSection } from './VariantsSection.tsx';
import './productEdit.css';

const messages = esAdmin.productEdit;

/** The two columns of the page (productEdit.css): below it there is one, and the main button goes in a bar. */
const TWO_COLUMNS = '(min-width: 1024px)';

/** How long the save button says it saved, on a phone, before the bar offers the next step. */
const SAVED_FOR_MS = 2000;

const DETAILS_FORM = 'producto-form';

type Categories = ReturnType<typeof useCategories>;

function DetailsSection({ editor, categories }: { editor: ProductEditor; categories: Categories }) {
  const titleId = useId();
  return (
    <section id={sectionId('details')} className="admin-section product-section" aria-labelledby={titleId}>
      <h2 id={titleId} tabIndex={-1}>
        {messages.details}
      </h2>
      {categories.isError && <p role="alert">{esAdmin.loadError}</p>}
      {categories.data !== undefined && (
        // Its button is the page's "Guardar cambios", tied to it by `form`, so Enter and the browser's checks work.
        <form
          id={DETAILS_FORM}
          className="admin-form"
          onSubmit={(event) => {
            event.preventDefault();
            void editor.save();
          }}
        >
          <ProductFields
            categories={categories.data}
            details={editor.details}
            invalid={editor.invalid}
            onChange={editor.changeDetails}
          />
        </form>
      )}
    </section>
  );
}

/** Publishing and hiding (UC-06 step 5), shared by the card and, on a phone, the bar with the main button. */
function usePublishing(product: AdminProduct) {
  const store = useStoreProduct();
  const checkInStock = useCheckInStock();
  const { ask, dialog } = useConfirm();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  // T-E8-39: published on this visit, which the chibi celebrates; not on opening one already published.
  const [justPublished, setJustPublished] = useState(false);

  async function toggle() {
    if (busy) {
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      if (!product.published) {
        const question = messages.confirmPublish(
          (await checkInStock(product)) === false,
          product.images.length === 0,
        );
        if (question !== null && !(await ask(question))) {
          return;
        }
      }
      const answer = await setPublished(product.id, !product.published);
      switch (answer.status) {
        case 'saved':
          store(answer.product);
          setJustPublished(answer.product.published);
          break;
        case 'needsPricedVariant':
          setNotice({ kind: 'error', text: messages.needsPricedVariant });
          break;
        case 'notFound':
          setNotice({ kind: 'error', text: messages.notFound });
          break;
      }
    } catch {
      setNotice({ kind: 'error', text: esAdmin.actionError });
    } finally {
      setBusy(false);
    }
  }

  return { notice, busy, toggle, dialog, celebrating: justPublished && product.published };
}

type Publishing = ReturnType<typeof usePublishing>;

/**
 * T-E8-38: the page's one save. The main button while something is unsaved; otherwise it says all is saved, stays
 * where it was and does nothing.
 */
function SaveButton({ editor }: { editor: ProductEditor }) {
  const { saving, unsaved } = editor;
  const idle = !unsaved && !saving;
  return (
    <button
      type="submit"
      form={DETAILS_FORM}
      className={idle ? 'btn btn-secondary product-action' : 'btn product-action'}
      aria-disabled={idle || saving || undefined}
      data-pending={saving || undefined}
      onClick={(event) => {
        if (idle || saving) {
          event.preventDefault();
        }
      }}
    >
      {idle && <Check aria-hidden="true" />}
      {saving ? esAdmin.saving : idle ? messages.allSaved : messages.saveChanges}
    </button>
  );
}

/**
 * Publishing needs an active priced variant, the server's one rule: without it the button is locked and the card says
 * what is missing (`lockId`). With changes unsaved it waits too: it would publish what was saved, not what is on
 * screen. `ready` makes it stand out.
 */
function PublishButton({
  editor,
  publishing,
  locked,
  ready,
  lockId,
}: {
  editor: ProductEditor;
  publishing: Publishing;
  locked: boolean;
  ready: boolean;
  lockId: string;
}) {
  const waiting = editor.unsaved || editor.saving;
  const held = locked || waiting;
  return (
    <button
      type="button"
      className={`btn product-action${waiting ? ' btn-secondary' : ''}${ready && !held ? ' ready' : ''}`}
      aria-disabled={held || publishing.busy || undefined}
      aria-describedby={held ? lockId : undefined}
      tabIndex={locked ? -1 : undefined}
      data-pending={publishing.busy || undefined}
      onClick={() => {
        if (!held) {
          void publishing.toggle();
        }
      }}
    >
      {publishing.busy ? messages.publishing : messages.publish}
    </button>
  );
}

/**
 * The last step (UC-06 step 5, T-E1-30, T-E8-38): the state, what is missing with a link to each section, and the way
 * to publish or hide. Beside the form it stays on screen and holds the main buttons; on a phone the bar has them.
 */
function PublishSection({
  editor,
  gaps,
  publishing,
  lockId,
  withActions,
}: {
  editor: ProductEditor;
  gaps: ProductGap[];
  publishing: Publishing;
  lockId: string;
  withActions: boolean;
}) {
  const { product, unsaved } = editor;
  const titleId = useId();
  const blocking = product.published ? [] : blockingGaps(gaps);
  const recommended = gaps.filter((gap) => gap === 'stock' || gap === 'photos');
  const locked = blocking.length > 0;
  const ready = !product.published && gaps.length === 0;

  return (
    <section
      id={sectionId('publish')}
      className="admin-section product-section publish-card"
      aria-labelledby={titleId}
    >
      <div className="publish-head">
        <h2 id={titleId} tabIndex={-1}>
          {messages.state}
        </h2>
        <p>{product.published ? messages.published : messages.hidden}</p>
      </div>
      {publishing.celebrating ? (
        <div className="publish-guide ready" role="status">
          <LazyChibi mood="success" pose="paid" className="publish-chibi" />
          <p>{messages.celebration}</p>
        </div>
      ) : (
        (gaps.length > 0 || ready) && (
          <div className={`publish-guide${locked ? ' missing' : ready ? ' ready' : ''}`}>
            <LazyChibi mood={ready ? 'success' : 'idle'} pose="guide" className="publish-chibi" />
            <div id={locked ? lockId : undefined}>
              <p>{locked ? messages.locked : ready ? messages.ready : product.published ? messages.advice : messages.recommended}</p>
              {!ready && <GapList gaps={locked ? blocking : recommended} />}
            </div>
          </div>
        )
      )}
      {!locked && !product.published && unsaved && (
        <p id={lockId} className="field-hint">
          {messages.saveFirst}
        </p>
      )}
      {withActions && (
        <>
          {/* The button itself says it saved: on screen only what went wrong takes room. */}
          <Feedback notice={editor.notice?.kind === 'error' ? editor.notice : null} />
          <p className="visually-hidden" role="status">
            {editor.notice?.kind === 'ok' ? editor.notice.text : ''}
          </p>
          <div className="publish-actions">
            <SaveButton editor={editor} />
            {!product.published && (
              <PublishButton editor={editor} publishing={publishing} locked={locked} ready={ready} lockId={lockId} />
            )}
          </div>
        </>
      )}
      {product.published && (
        <div className="admin-actions">
          <Link to={`/producto/${product.slug}`}>{messages.viewInStore}</Link>
          <button
            type="button"
            className="btn btn-secondary publish-hide"
            aria-disabled={publishing.busy || undefined}
            onClick={() => void publishing.toggle()}
          >
            {publishing.busy ? messages.hiding : messages.hide}
          </button>
        </div>
      )}
      {withActions && <Feedback notice={publishing.notice} />}
    </section>
  );
}

function GapList({ gaps }: { gaps: ProductGap[] }) {
  return (
    <ul>
      {gaps.map((gap) => (
        <li key={gap}>
          <GapLink gap={gap}>{messages.toDo[gap]}</GapLink>
        </li>
      ))}
    </ul>
  );
}

/** Whether the last save is recent: true for a moment after `saving` ends with nothing left to save. */
function useJustSaved({ notice, unsaved }: ProductEditor): boolean {
  const [shown, setShown] = useState<Notice | null>(null);
  useEffect(() => {
    if (notice?.kind !== 'ok') {
      return;
    }
    const timer = setTimeout(() => {
      setShown(notice);
    }, SAVED_FOR_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [notice]);
  return notice?.kind === 'ok' && shown !== notice && !unsaved;
}

/**
 * T-E8-38, on a phone: the bar at the bottom with the preview and the one main button of the moment: save what is
 * typed, or publish. Published and saved, only the preview is left.
 */
function ActionBar({
  editor,
  gaps,
  publishing,
  lockId,
  onPreview,
}: {
  editor: ProductEditor;
  gaps: ProductGap[];
  publishing: Publishing;
  lockId: string;
  onPreview: () => void;
}) {
  const { product, notice } = editor;
  const justSaved = useJustSaved(editor);
  const saving = editor.unsaved || editor.saving || justSaved;
  return (
    <div className="action-bar">
      {notice?.kind === 'error' && <Feedback notice={notice} />}
      {publishing.notice !== null && <Feedback notice={publishing.notice} />}
      <div className="action-bar-row">
        <button type="button" className="btn btn-secondary product-action" aria-haspopup="dialog" onClick={onPreview}>
          <Eye aria-hidden="true" />
          {esAdmin.preview.open}
        </button>
        {saving ? (
          <SaveButton editor={editor} />
        ) : (
          !product.published && (
            <PublishButton
              editor={editor}
              publishing={publishing}
              locked={blockingGaps(gaps).length > 0}
              ready={gaps.length === 0}
              lockId={lockId}
            />
          )
        )}
      </div>
      <p className="visually-hidden" role="status">
        {notice?.kind === 'ok' ? notice.text : ''}
      </p>
    </div>
  );
}

/**
 * The product in the order it is loaded, with its steps always at hand (T-E1-30). From 1024 px in two columns: the
 * form, and beside it, always on screen, the preview (UC-50) and "Publicar" (T-E8-38).
 */
function ProductWorkspace({ product, categories }: { product: AdminProduct; categories: Categories }) {
  const editor = useProductEditor(product);
  const publishing = usePublishing(product);
  const twoColumns = useMediaQuery(TWO_COLUMNS);
  const [previewing, setPreviewing] = useState(false);
  const lockId = useId();
  const gaps = gapsOf(preparationOf(product, useInStock(product)));
  const leaving = useUnsavedWarning(editor.unsaved, messages.unsavedChanges, editor.inFlight);
  const card = { editor, gaps, publishing, lockId };

  return (
    <>
      {leaving}
      {publishing.dialog}
      <ProductSteps gaps={gaps} published={product.published} />
      <div className="product-columns">
        <div className="product-main">
          <DetailsSection editor={editor} categories={categories} />
          <VariantsSection product={product} />
          <PricesSection editor={editor} />
          <PhotosSection product={product} />
        </div>
        <div className="product-side">
          {twoColumns && categories.data !== undefined && (
            <ProductPreview editor={editor} categories={categories.data} mode={{ kind: 'panel' }} />
          )}
          <PublishSection {...card} withActions={twoColumns} />
        </div>
      </div>
      {!twoColumns && (
        <ActionBar
          {...card}
          onPreview={() => {
            setPreviewing(true);
          }}
        />
      )}
      {!twoColumns && previewing && (
        <ProductPreview
          editor={editor}
          categories={categories.data ?? []}
          mode={{
            kind: 'dialog',
            onClose: () => {
              setPreviewing(false);
            },
          }}
        />
      )}
    </>
  );
}

/** UC-06 at /admin/productos/:productId: details, variants, prices and stock, photos and state of one product. */
export function ProductEditPage() {
  const { productId = '' } = useParams();
  const back = useBackToList('/admin/productos');
  const product = useAdminProduct(productId);
  // Asked here, beside the product, so the two requests run together and not one after the other (T-E8-22).
  const categories = useCategories();

  return (
    <>
      <Link to={back.to} className="back-link">
        {messages.backToList}
      </Link>
      {product.isPending && <p role="status">{esAdmin.loading}</p>}
      {product.isError && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <button type="button" className="btn" onClick={() => void product.refetch()}>
            {esAdmin.retry}
          </button>
        </div>
      )}
      {product.data?.status === 'notFound' && <h1>{messages.notFound}</h1>}
      {product.data?.status === 'found' && (
        <>
          <title>{`${product.data.product.name} · ${esAdmin.title}`}</title>
          <h1>{product.data.product.name}</h1>
          <ProductWorkspace key={product.data.product.id} product={product.data.product} categories={categories} />
        </>
      )}
    </>
  );
}
