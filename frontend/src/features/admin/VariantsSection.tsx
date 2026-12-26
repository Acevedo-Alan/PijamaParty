import { useId, useState, type SubmitEvent } from 'react';
import { Link } from 'react-router';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { isUnusualPrice, parsePesos, splitList } from './adminInput.ts';
import { Feedback, type Notice } from './Feedback.tsx';
import { sectionId } from './productReadiness.ts';
import { generateVariants, type AdminProduct, type AdminVariant } from './productsApi.ts';
import { useStoreProduct } from './useAdminProduct.ts';
import type { ProductEditor } from './useProductEditor.ts';
import { inDisplayOrder } from './variantOrder.ts';

const messages = esAdmin.variants;

/**
 * One variant's price, switch and stock link. The price is typed into the page's editor, so "Guardar cambios" and the
 * preview see it; its own button only shows once there is something to save. `first` says which gap of the product
 * this row's price field, switch or stock link is the first to fill.
 */
function VariantRow({ editor, variant, first }: { editor: ProductEditor; variant: AdminVariant; first: FirstPending }) {
  const [saving, setSaving] = useState(false);
  const warningId = useId();
  const typedCents = parsePesos(editor.priceText(variant));
  const unusual = typedCents !== null && isUnusualPrice(typedCents);

  async function run(change: () => Promise<boolean>) {
    setSaving(true);
    await change();
    setSaving(false);
  }

  function submitPrice(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(() => editor.savePrice(variant));
  }

  return (
    <li className="admin-card variant-row">
      <div className="admin-card-head">
        <p className="admin-card-title">
          {variant.size} · {variant.color}
        </p>
        <p className="admin-card-meta">
          {messages.sku} {variant.sku}
          {variant.priceCents === null && ` · ${messages.noPrice}`}
        </p>
      </div>
      <form className="inline-form" onSubmit={submitPrice}>
        <label className="field">
          <span>{messages.priceLabel(variant.size, variant.color)}</span>
          <input
            inputMode="decimal"
            value={editor.priceText(variant)}
            data-gap={first.price === variant.id ? 'price' : undefined}
            aria-describedby={unusual ? warningId : undefined}
            onChange={(event) => {
              editor.typePrice(variant, event.target.value);
            }}
          />
        </label>
        {editor.priceUnsaved(variant) && (
          <button type="submit" className="btn btn-secondary" disabled={saving || editor.saving}>
            {messages.savePrice}
          </button>
        )}
      </form>
      {unusual && (
        <p id={warningId} className="price-warning">
          {messages.unusualPrice}
        </p>
      )}
      <div className="admin-actions">
        <label className="switch">
          <input
            type="checkbox"
            checked={variant.active}
            data-gap={first.activate === variant.id ? 'price' : undefined}
            disabled={saving}
            aria-label={messages.activeLabel(variant.size, variant.color)}
            onChange={(event) => {
              const active = event.target.checked;
              void run(() => editor.setActive(variant, active));
            }}
          />
          <span aria-hidden="true">{messages.active}</span>
        </label>
        <Link
          to={`/admin/productos/${editor.product.id}/variantes/${variant.id}/stock`}
          aria-label={messages.stockLink(variant.size, variant.color)}
          data-gap={first.stock === variant.id ? 'stock' : undefined}
        >
          {messages.stock}
        </Link>
      </div>
      <Feedback notice={editor.variantNotice(variant)} />
    </li>
  );
}

/** UC-06 step 2: generate the size × color matrix. */
export function VariantsSection({ product }: { product: AdminProduct }) {
  const store = useStoreProduct();
  const titleId = useId();
  const hintId = useId();
  const [sizes, setSizes] = useState('');
  const [colors, setColors] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, setSaving] = useState(false);

  async function generate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const answer = await generateVariants(product, splitList(sizes), splitList(colors));
      switch (answer.status) {
        case 'generated':
          store(answer.product);
          setSizes('');
          setColors('');
          setNotice({ kind: 'ok', text: messages.created(answer.created) });
          break;
        case 'invalid':
          setNotice({ kind: 'error', text: messages.problems[answer.problem] });
          break;
        case 'notFound':
          setNotice({ kind: 'error', text: esAdmin.productEdit.notFound });
          break;
      }
    } catch {
      setNotice({ kind: 'error', text: esAdmin.actionError });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section id={sectionId('variants')} className="admin-section product-section" aria-labelledby={titleId}>
      <h2 id={titleId} tabIndex={-1}>
        {messages.title}
      </h2>
      {product.variants.length > 0 && (
        <p>{messages.current(product.sizes.join(', '), product.colors.join(', '))}</p>
      )}
      <form className="admin-form" onSubmit={(event) => void generate(event)}>
        <p id={hintId} className="field-hint">
          {messages.listHint}
        </p>
        <label className="field">
          <span>{messages.sizes}</span>
          <input
            value={sizes}
            required
            data-gap="variants"
            aria-describedby={hintId}
            onChange={(event) => {
              setSizes(event.target.value);
            }}
          />
        </label>
        <label className="field">
          <span>{messages.colors}</span>
          <input
            value={colors}
            required
            aria-describedby={hintId}
            onChange={(event) => {
              setColors(event.target.value);
            }}
          />
        </label>
        <Feedback notice={notice} />
        <button type="submit" className="btn btn-secondary" disabled={saving}>
          {messages.generate}
        </button>
      </form>
    </section>
  );
}

/** The first variant whose field, switch or stock page fills each gap of the product (T-E1-30). */
interface FirstPending {
  price: string | undefined;
  /** When every variant with a price is inactive, the first of them. */
  activate: string | undefined;
  stock: string | undefined;
}

function firstPending(variants: AdminVariant[]): FirstPending {
  const active = variants.find((variant) => variant.active);
  const price = variants.find((variant) => variant.active && variant.priceCents === null)?.id;
  return {
    price,
    activate: price === undefined ? variants.find((variant) => !variant.active)?.id : undefined,
    stock: (active ?? variants[0])?.id,
  };
}

/** UC-06 step 3: price and activate each variant, with the way to its stock (UC-07). */
export function PricesSection({ editor }: { editor: ProductEditor }) {
  const { product } = editor;
  const titleId = useId();
  const variants = inDisplayOrder(product);
  const first = firstPending(variants);

  return (
    <section id={sectionId('price')} className="admin-section product-section" aria-labelledby={titleId}>
      <h2 id={titleId} tabIndex={-1}>
        {messages.pricesTitle}
      </h2>
      {variants.length === 0 ? (
        <div className="chibi-empty">
          <LazyChibi mood="puzzled" pose="orders" className="chibi-empty-figure" />
          <p>{messages.empty}</p>
        </div>
      ) : (
        <ul className="admin-list">
          {variants.map((variant) => (
            <VariantRow key={variant.id} editor={editor} variant={variant} first={first} />
          ))}
        </ul>
      )}
    </section>
  );
}
