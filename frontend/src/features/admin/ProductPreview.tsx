import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StatusBadge } from '../../components/ui/StatusBadge.tsx';
import { SegmentedControl } from '../../components/ui/SegmentedControl.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { ProductBreadcrumbs } from '../catalog/ProductBreadcrumbs.tsx';
import { ProductCard } from '../catalog/ProductCard.tsx';
import type { ProductDetail } from '../catalog/productDetailApi.ts';
import { ProductDetailView } from '../catalog/ProductDetailPage.tsx';
import { shownTone } from './statusTone.ts';
import type { Category } from './categoriesApi.ts';
import { PreviewDialog, PreviewPanel } from './PreviewPanel.tsx';
import { toPreviewCard, toPreviewDetail } from './toPreviewProduct.ts';
import { fetchSizeGuide, sizeGuideKey } from './sizeGuideApi.ts';
import { useProductStock } from './useAdminProduct.ts';
import type { ProductEditor } from './useProductEditor.ts';

const messages = esAdmin.preview;

type View = 'page' | 'card';

const VIEWS = [
  { value: 'page', label: messages.views.page },
  { value: 'card', label: messages.views.card },
] as const satisfies readonly { value: View; label: string }[];

/** The product's page as the store draws it, without what is not the product's: header, related products, footer. */
function PageView({ detail }: { detail: ProductDetail }) {
  // Picks belong to the sizes, colors and photos they were made on: another set starts again.
  const key = JSON.stringify([detail.sizes, detail.colors, detail.images.map((image) => [image.src, image.sizeTable])]);
  return (
    <main className="wrap pdp">
      <ProductBreadcrumbs product={detail} />
      <ProductDetailView key={key} product={detail} />
    </main>
  );
}

/** Its card where the listing puts it, first of a row, so it has the width it has there. */
function CardView({ detail }: { detail: ProductDetail }) {
  const card = toPreviewCard(detail);
  return (
    <main className="wrap preview-listing">
      {card === null ? (
        <p>{messages.noCard}</p>
      ) : (
        <ul className="product-grid">
          <li>
            <ProductCard product={card} photo="eager" />
          </li>
        </ul>
      )}
    </main>
  );
}

interface ProductPreviewProps {
  editor: ProductEditor;
  categories: Category[];
  /** Beside the form, or over the whole screen until it is closed. */
  mode: { kind: 'panel' } | { kind: 'dialog'; onClose: () => void };
}

/**
 * T-E8-36 (UC-50): the product as shoppers would see it, with what is typed and not saved yet. The store's own
 * components draw it, so it cannot drift from the store.
 */
export function ProductPreview({ editor, categories, mode }: ProductPreviewProps) {
  const { product, details, priceOf, unsaved } = editor;
  const [view, setView] = useState<View>('page');
  const stock = useProductStock(product);
  const guide = useQuery({
    queryKey: sizeGuideKey(details.categoryId),
    queryFn: ({ signal }) => fetchSizeGuide(details.categoryId, signal),
  });
  const category = categories.find((candidate) => candidate.id === details.categoryId);
  const detail = toPreviewDetail(
    {
      product,
      details,
      priceOf,
      stock: stock.data ?? {},
      category,
      sizeGuide: guide.data?.status === 'found' ? guide.data.category.guide : null,
    },
    messages.noName,
  );
  const notes = [
    ...(detail.variants.length === 0 ? [messages.noVariants] : []),
    ...(stock.isError ? [messages.stockUnknown] : []),
    ...(category?.active === false ? [messages.inactiveCategory] : []),
  ];
  const preview = {
    frameTitle: messages.productFrame,
    status: (
      <p className="preview-status">
        <StatusBadge tone={shownTone(product.published)}>{product.published ? messages.published : messages.hidden}</StatusBadge>
        <span>
          {product.published ? (unsaved ? messages.publishedUnsaved : messages.publishedSaved) : messages.hiddenNote}
        </span>
      </p>
    ),
    hint: messages.hint,
    notes,
    options: <SegmentedControl label={messages.view} options={VIEWS} value={view} onValueChange={setView} />,
    // The stock decides which sizes are struck out: nothing is drawn with a wrong one while it loads.
    children: stock.isPending ? null : view === 'page' ? <PageView detail={detail} /> : <CardView detail={detail} />,
  };
  return mode.kind === 'panel' ? (
    <PreviewPanel {...preview} />
  ) : (
    <PreviewDialog {...preview} initialSize="phone" onClose={mode.onClose} />
  );
}
