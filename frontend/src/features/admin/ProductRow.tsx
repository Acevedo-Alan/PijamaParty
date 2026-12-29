import { ExternalLink } from 'lucide-react';
import { memo, useId, useState, type MouseEvent } from 'react';
import { Link } from 'react-router';
import { StatusBadge, StatusDot } from '../../components/ui/StatusBadge.tsx';
import { Switch } from '../../components/ui/Switch.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { shownTone, STOCK_TONE } from './statusTone.ts';
import type { ListReturn } from './listReturn.ts';
import { gapsOf, type ProductGap } from './productReadiness.ts';
import { setPublished, type ProductSummary } from './productsApi.ts';
import { ProductThumb } from './ProductThumb.tsx';
import { usePublishQuestion } from './usePublishQuestion.tsx';

const messages = esAdmin.productList;

/**
 * What a product lacks (T-E1-30): the first gap and how many more, or that it is ready to publish. A published one
 * without gaps already says so. Hidden and without stock is where every product starts, so that one is calm (T-E8-55).
 */
function ReadinessBadge({ product, gaps }: { product: ProductSummary; gaps: ProductGap[] }) {
  const [first, ...rest] = gaps;
  if (first !== undefined) {
    return <StatusBadge tone={first === 'stock' ? 'off' : 'wait'}>{esAdmin.productSteps.gap(first, rest.length)}</StatusBadge>;
  }
  return product.published ? null : <StatusBadge tone="good">{messages.ready}</StatusBadge>;
}

/** The whole name as a tooltip, only when the row cuts it (T-E8-55); screen readers always read it whole. */
function nameWhenCut({ currentTarget: name }: MouseEvent<HTMLAnchorElement>) {
  name.title = name.scrollWidth > name.clientWidth ? name.textContent : '';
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
  const { askOne, dialog } = usePublishQuestion();

  async function toggle(published: boolean) {
    // Without a price the server refuses it: its reason, not a question about stock or photos.
    if (published && product.priced && !(await askOne(product))) {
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

  // "Sin stock" is said once (T-E8-55): in red beside the price when the store shows it, or by the badge when hidden.
  const gaps = gapsOf(product).filter((gap) => gap !== 'stock' || !product.published);
  const soldOut = product.availableUnits <= 0;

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
        <Link to={`/admin/productos/${product.id}`} state={opened} className="product-row-name" onMouseEnter={nameWhenCut}>
          {product.name}
        </Link>
        <p className="admin-card-meta">
          {categoryName ?? messages.noCategory} · {messages.variants(product.variantCount)}
        </p>
      </div>
      <p className="product-row-price">
        {product.fromPriceCents === null ? messages.noPrice : messages.from(formatMoney(product.fromPriceCents))}
      </p>
      {gaps[0] !== 'stock' && (
        <p className={soldOut && product.published ? 'product-row-stock none' : 'product-row-stock'}>
          {soldOut && <StatusDot tone={product.published ? STOCK_TONE.OUT : 'off'} className="mr-1.5" />}
          {esAdmin.stockOverview.availableUnits(product.availableUnits)}
        </p>
      )}
      <div className="product-badges">
        <StatusBadge tone={shownTone(product.published)}>{product.published ? messages.published : messages.hidden}</StatusBadge>
        <ReadinessBadge product={product} gaps={gaps} />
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
