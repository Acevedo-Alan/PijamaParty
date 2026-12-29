import { ExternalLink } from 'lucide-react';
import { memo, useId, useState } from 'react';
import { Link } from 'react-router';
import { StatusBadge, StatusDot } from '../../components/ui/StatusBadge.tsx';
import { Switch } from '../../components/ui/Switch.tsx';
import { useConfirm } from '../../components/ui/useConfirm.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { shownTone, STOCK_TONE } from './statusTone.ts';
import type { ListReturn } from './listReturn.ts';
import { gapsOf } from './productReadiness.ts';
import { setPublished, type ProductSummary } from './productsApi.ts';
import { ProductThumb } from './ProductThumb.tsx';

const messages = esAdmin.productList;

/**
 * What a product lacks (T-E1-30): the first gap and how many more, or that it is ready to publish. A published one
 * without gaps already says so.
 */
function ReadinessBadge({ product }: { product: ProductSummary }) {
  const [first, ...rest] = gapsOf(product);
  if (first !== undefined) {
    return <StatusBadge tone="wait">{esAdmin.productSteps.gap(first, rest.length)}</StatusBadge>;
  }
  return product.published ? null : <StatusBadge tone="good">{messages.ready}</StatusBadge>;
}

interface ProductRowProps {
  product: ProductSummary;
  /** Null while the categories arrive or for one that no longer exists. */
  categoryName: string | null;
  opened: ListReturn;
  selected: boolean;
  onSelect: (id: string, selected: boolean) => void;
  onPublished: (id: string, published: boolean) => void;
}

/**
 * A product of the list (UC-06, T-E8-40): its cover, name, category, price and stock, its state, and a switch that
 * publishes or hides it with the same rule and the same question as its page.
 */
export const ProductRow = memo(function ProductRow({
  product,
  categoryName,
  opened,
  selected,
  onSelect,
  onPublished,
}: ProductRowProps) {
  const errorId = useId();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();

  async function toggle(published: boolean) {
    const question = published ? esAdmin.productEdit.confirmPublish(!product.inStock, product.photoCount === 0) : null;
    // Without a price the server refuses it: its reason, not a question about photos.
    if (question !== null && product.priced && !(await ask(question))) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const answer = await setPublished(product.id, published);
      switch (answer.status) {
        case 'saved':
          onPublished(product.id, published);
          break;
        case 'needsPricedVariant':
          setError(esAdmin.productEdit.needsPricedVariant);
          break;
        case 'notFound':
          setError(esAdmin.productEdit.notFound);
          break;
      }
    } catch {
      setError(messages.switchFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <li
      className={selected ? 'admin-card product-row selected' : 'admin-card product-row'}
      data-off={product.published ? undefined : ''}
    >
      <label className="product-check">
        <input
          type="checkbox"
          aria-label={messages.select(product.name)}
          checked={selected}
          onChange={(event) => {
            onSelect(product.id, event.target.checked);
          }}
        />
      </label>
      <ProductThumb coverUrl={product.coverUrl} />
      <div className="product-row-main">
        <Link to={`/admin/productos/${product.id}`} state={opened} className="product-row-name">
          {product.name}
        </Link>
        <p className="admin-card-meta">
          {categoryName ?? messages.noCategory} · {messages.variants(product.variantCount)}
        </p>
      </div>
      <p className="product-row-price">
        {product.fromPriceCents === null ? messages.noPrice : messages.from(formatMoney(product.fromPriceCents))}
      </p>
      <p className={product.availableUnits > 0 ? 'product-row-stock' : 'product-row-stock none'}>
        {product.availableUnits <= 0 && <StatusDot tone={STOCK_TONE.OUT} className="mr-1.5" />}
        {esAdmin.stockOverview.availableUnits(product.availableUnits)}
      </p>
      <div className="product-badges">
        <StatusBadge tone={shownTone(product.published)}>{product.published ? messages.published : messages.hidden}</StatusBadge>
        <ReadinessBadge product={product} />
      </div>
      <div className="product-row-actions">
        {product.published && (
          <a
            href={`/producto/${product.slug}`}
            target="_blank"
            rel="noopener"
            className="product-row-store"
            aria-label={messages.viewInStore(product.name)}
            title={esAdmin.productEdit.viewInStore}
          >
            <ExternalLink aria-hidden="true" />
          </a>
        )}
        <label className="product-switch" title={product.published ? messages.switchHide : messages.switchPublish}>
          <Switch
            aria-label={messages.publishedSwitch(product.name)}
            checked={product.published}
            disabled={saving}
            aria-describedby={error === null ? undefined : errorId}
            onCheckedChange={(checked) => void toggle(checked)}
          />
        </label>
      </div>
      {dialog}
      {error !== null && (
        <p id={errorId} className="form-error product-row-error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
});
