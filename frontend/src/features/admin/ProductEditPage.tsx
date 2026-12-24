import { useId, useState } from 'react';
import { Link, useParams } from 'react-router';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { Feedback, type Notice } from './Feedback.tsx';
import { useBackToList } from './listReturn.ts';
import { PhotosSection } from './PhotosSection.tsx';
import { ProductForm } from './ProductForm.tsx';
import { blockingGaps, gapsOf, preparationOf, sectionId, type ProductGap } from './productReadiness.ts';
import { setPublished, updateProduct, type AdminProduct, type ProductDetails } from './productsApi.ts';
import { GapLink, ProductSteps } from './ProductSteps.tsx';
import { useAdminProduct, useCheckInStock, useInStock, useStoreProduct } from './useAdminProduct.ts';
import { useCategories } from './useCategories.ts';
import { PricesSection, VariantsSection } from './VariantsSection.tsx';

const messages = esAdmin.productEdit;

function DetailsSection({
  product,
  categories,
}: {
  product: AdminProduct;
  categories: ReturnType<typeof useCategories>;
}) {
  const store = useStoreProduct();
  const titleId = useId();

  async function save(details: ProductDetails) {
    const answer = await updateProduct(product.id, details);
    if (answer.status === 'saved') {
      store(answer.product);
    }
    return answer;
  }

  const { categoryId, name, description, material, season, audience } = product;
  return (
    <section id={sectionId('details')} className="admin-section product-section" aria-labelledby={titleId}>
      <h2 id={titleId} tabIndex={-1}>
        {messages.details}
      </h2>
      {categories.isError && <p role="alert">{esAdmin.loadError}</p>}
      {categories.data !== undefined && (
        <ProductForm
          categories={categories.data}
          initial={{ categoryId, name, description, material, season, audience }}
          submitLabel={esAdmin.save}
          onSubmit={save}
        />
      )}
    </section>
  );
}

/**
 * The last step (UC-06 step 5, T-E1-30). Publishing needs an active priced variant, the server's one rule: without it
 * the section is locked and says what is missing. Without stock or photos it asks before publishing. Hiding takes the
 * product out of the shop.
 */
function PublishSection({ product, gaps }: { product: AdminProduct; gaps: ProductGap[] }) {
  const store = useStoreProduct();
  const checkInStock = useCheckInStock();
  const titleId = useId();
  const lockId = useId();
  const blocking = product.published ? [] : blockingGaps(gaps);
  const recommended = gaps.filter((gap) => gap === 'stock' || gap === 'photos');
  const locked = blocking.length > 0;
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, setSaving] = useState(false);

  async function toggle() {
    if (locked || saving) {
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      if (!product.published) {
        const question = messages.confirmPublish(
          (await checkInStock(product)) === false,
          product.images.length === 0,
        );
        if (question !== null && !window.confirm(question)) {
          return;
        }
      }
      const answer = await setPublished(product.id, !product.published);
      switch (answer.status) {
        case 'saved':
          store(answer.product);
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
      setSaving(false);
    }
  }

  return (
    <section id={sectionId('publish')} className="admin-section product-section" aria-labelledby={titleId}>
      <h2 id={titleId} tabIndex={-1}>
        {messages.state}
      </h2>
      {locked && (
        <div className="publish-missing" id={lockId}>
          <p>{messages.locked}</p>
          <GapList gaps={blocking} />
        </div>
      )}
      {!locked && recommended.length > 0 && (
        <div className="publish-advice">
          <p>{messages.recommended}</p>
          <GapList gaps={recommended} />
        </div>
      )}
      <div className="publish-gate" data-locked={locked || undefined}>
        <p>{product.published ? messages.published : messages.hidden}</p>
        <div className="admin-actions">
          <button
            type="button"
            className="btn"
            disabled={saving}
            aria-disabled={locked || undefined}
            aria-describedby={locked ? lockId : undefined}
            tabIndex={locked ? -1 : undefined}
            onClick={() => void toggle()}
          >
            {product.published ? messages.hide : messages.publish}
          </button>
          {product.published && <Link to={`/producto/${product.slug}`}>{messages.viewInStore}</Link>}
        </div>
      </div>
      <Feedback notice={notice} />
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

/** The product in the order it is loaded, with its steps always at hand (T-E1-30). */
function ProductSections({
  product,
  categories,
}: {
  product: AdminProduct;
  categories: ReturnType<typeof useCategories>;
}) {
  const gaps = gapsOf(preparationOf(product, useInStock(product)));
  return (
    <>
      <ProductSteps gaps={gaps} published={product.published} />
      <DetailsSection key={product.id} product={product} categories={categories} />
      <VariantsSection product={product} />
      <PricesSection product={product} />
      <PhotosSection product={product} />
      <PublishSection product={product} gaps={gaps} />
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
          <title>{`${product.data.product.name} | ${esAdmin.title}`}</title>
          <h1>{product.data.product.name}</h1>
          <ProductSections product={product.data.product} categories={categories} />
        </>
      )}
    </>
  );
}
