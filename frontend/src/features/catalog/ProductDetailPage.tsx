import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useParams, useViewTransitionState } from 'react-router';
import { Filigree, OrnateCard } from '../../components/OrnateCard.tsx';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { trackAddToCart } from '../analytics/cartEvents.ts';
import { trackItemView } from '../analytics/catalogEvents.ts';
import type { AddAnswer } from '../cart/cartApi.ts';
import { useAddToCart } from '../cart/useCart.ts';
import { NotFoundPage } from '../errors/NotFoundPage.tsx';
import { PurchaseInfoSummary } from '../help/PurchaseInfoSummary.tsx';
import { useStoreContact } from '../help/useStoreContact.ts';
import { MyReviewSection } from '../reviews/MyReviewSection.tsx';
import { ProductReviewsSection, RatingSummary } from '../reviews/ProductReviews.tsx';
import { REVIEWS_SHOWN } from '../reviews/reviewsShown.ts';
import { PageMeta } from '../seo/PageMeta.tsx';
import { productDescription } from '../seo/productMeta.ts';
import { ProductStructuredData } from '../seo/ProductStructuredData.tsx';
import { AddButtonLabel, addButtonState } from './AddButtonLabel.tsx';
import { displayColor, isSingleValue } from './displayText.ts';
import { ProductBreadcrumbs } from './ProductBreadcrumbs.tsx';
import { useIsPreview } from './previewMode.ts';
import { ProductGallery } from './ProductGallery.tsx';
import { ProductShare } from './ProductShare.tsx';
import { PRODUCT_PHOTO_TRANSITION, productPath } from './productTransition.ts';
import type { ProductDetail } from './productDetailApi.ts';
import { ProductSections } from './ProductSections.tsx';
import { ProductWhatsApp, RestockWhatsApp } from './ProductWhatsApp.tsx';
import { QuantityInput } from './QuantityInput.tsx';
import { RecentlyViewed } from './RecentlyViewed.tsx';
import { rememberViewed } from './recentlyViewed.ts';
import { RelatedProducts } from './RelatedProducts.tsx';
import { ShippingByProvince } from './ShippingByProvince.tsx';
import { SizeGuideLink } from './SizeGuideSection.tsx';
import { StickyAddToCart } from './StickyAddToCart.tsx';
import { useFitsScreen } from './useFitsScreen.ts';
import { AdminBar } from './AdminBar.tsx';
import { productDetailKey, useProductDetail } from './useProductDetail.ts';
import { type Nudge, type PickGroup, VariantPicker } from './VariantPicker.tsx';
import {
  findVariant,
  galleryFor,
  hasStockFor,
  LOW_STOCK_UNITS,
  initialSelection,
  pickColor,
  productPhotos,
  shownPrice,
  type Selection,
} from './variantSelection.ts';
import './catalog.css';
import './productDetail.css';

function StockNote({
  available,
  soldOut,
  soldOutColor,
  oneColor,
}: {
  available: number | undefined;
  /** T-E7-137: no size of any color has stock, whatever is picked. */
  soldOut: boolean;
  soldOutColor: boolean;
  /** T-E1-31: the product has one color, so the note does not name it. */
  oneColor: boolean;
}) {
  if (soldOut) {
    return <strong className="stock-none">{es.product.noStockAtAll}</strong>;
  }
  // T-E7-36: why the add button is disabled before a size is picked.
  if (soldOutColor) {
    return <>{oneColor ? es.product.noStockAtAll : es.product.noStockInColor}</>;
  }
  if (available === undefined) {
    return null;
  }
  if (available === 1) {
    // T-E7-77: the last unit is worth noticing, without an alert; the dot is decoration.
    return (
      <span className="stock-last">
        <span className="stock-dot" aria-hidden="true" />
        {es.product.available(1)}
      </span>
    );
  }
  if (available > 0) {
    const few = available <= LOW_STOCK_UNITS;
    return (
      <span className={few ? 'stock-last' : 'stock-ok'}>
        <span className="stock-dot" aria-hidden="true" />
        {few ? es.product.lastUnits(available) : es.product.available(available)}
      </span>
    );
  }
  return <>{oneColor ? es.product.noStockInSize : es.product.noStock}</>;
}

/** Why the last add failed (UC-08); nothing after a successful add, which the cart panel confirms. */
function AddProblem({ answer, failed }: { answer: AddAnswer | undefined; failed: boolean }) {
  if (failed) {
    return <>{es.product.addError}</>;
  }
  if (answer?.status === 'insufficientStock') {
    return <>{es.product.onlyLeft(answer.available)}</>;
  }
  if (answer?.status === 'unavailable') {
    return <>{es.product.noLongerAvailable}</>;
  }
  return null;
}

/** T-E7-74: two short pulses when the add button is pressed without the picks. */
const MISSING_PICK_VIBRATION = [30, 40, 30];

function prefersReducedMotion(): boolean {
  // jsdom and some embedded browsers have no matchMedia: then nothing says the motion should be reduced.
  return (window as Partial<Window>).matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** Whether the whole element is on screen now. */
function isInView(element: Element): boolean {
  const { top, bottom } = element.getBoundingClientRect();
  return top >= 0 && bottom <= window.innerHeight;
}

/** T-E7-74: where the browser can (not iOS Safari, nor Firefox), the phone buzzes; elsewhere nothing happens. */
function vibrateMissingPick() {
  // The types promise vibrate, but several browsers leave it out.
  (navigator as Partial<Navigator>).vibrate?.(MISSING_PICK_VIBRATION);
}

function missingGroups({ size, color }: Selection): PickGroup[] {
  return [...(size === null ? ['size' as const] : []), ...(color === null ? ['color' as const] : [])];
}

/** How long the add button says "¡Listo! En tu bolsa" after a successful add (E7 motion). */
const ADDED_FOR_MS = 1500;

function Price({ price }: { price: { cents: number; from: boolean } }) {
  return (
    <p className="pdp-price">
      {price.from && `${es.product.fromPrice}\u00a0`}
      {formatMoney(price.cents)}
    </p>
  );
}

/**
 * The photos with the trust strip under them, which stay on screen beside the purchase card while they fit (T-E7-135);
 * in the card, the price, the size and color picker, the quantity, the add to cart, the shipping by province and the
 * folding sections of one product (E7); "Completá tu look" below both columns.
 * The back office draws this same view with a product still being edited (UC-50), where it sends nothing.
 */
export function ProductDetailView({ product }: { product: ProductDetail }) {
  const preview = useIsPreview();
  const [selection, setSelection] = useState(() => initialSelection(product));
  const [quantity, setQuantity] = useState(1);
  // T-E7-36: the add button was pressed while the size or the color was still not picked.
  const [showMissing, setShowMissing] = useState(false);
  // T-E7-74: every press without the picks shakes the groups still missing one again.
  const [nudge, setNudge] = useState<Nudge>({ count: 0, afterScroll: false, groups: [] });
  // T-E6-25, WCAG 4.1.3: what a screen reader hears when a picked color moves its photos to the front.
  const [photoNotice, setPhotoNotice] = useState('');
  const variant = findVariant(product.variants, selection);
  // Only a preview can have no variant for sale yet, and so no price to show.
  const price =
    product.variants.length === 0
      ? null
      : (shownPrice(product.variants, selection) ?? { cents: product.fromPriceCents, from: true });
  const missingPick = selection.size === null || selection.color === null;
  const canAdd = variant !== undefined && variant.available > 0;
  // A reload after a rejected add can lower the stock below the chosen quantity.
  const units = Math.max(1, Math.min(quantity, variant?.available ?? 1));
  const sizeTables = product.images.filter((image) => image.sizeTable);
  const viewed = useRef<string | null>(null);
  // T-E7-137: nothing to buy in any size, so the page offers to ask for its return. A draft without variants is not that.
  const soldOut = product.variants.length > 0 && !hasStockFor(product.variants, { size: null, color: null });
  const media = useFitsScreen();
  const info = useFitsScreen();
  const restock = useRef<HTMLDivElement>(null);
  const { whatsAppNumber } = useStoreContact();
  const addButton = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const add = useAddToCart();
  const queryClient = useQueryClient();
  // Successful adds on this page: each one shows "Agregado" again for ADDED_FOR_MS, then 0 hides it.
  const [confirmed, setConfirmed] = useState(0);

  useEffect(() => {
    if (confirmed === 0) {
      return;
    }
    const timer = setTimeout(() => {
      setConfirmed(0);
    }, ADDED_FOR_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [confirmed]);

  /** T-E7-36: the first group still without a pick (the size first). */
  function firstMissingGroup() {
    return picker.current?.querySelector(`[data-group="${selection.size === null ? 'size' : 'color'}"]`) ?? null;
  }

  /** T-E7-36, T-E7-74: the group comes to the middle of the screen, smoothly unless motion is reduced, and takes the focus. */
  function focusMissingPick(group: Element | null) {
    group?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    group?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus({ preventScroll: true });
  }

  // UC-08 with the chosen quantity (E7). A rejected add reloads the product, so its stock is current.
  function addPicked() {
    // The button stays focusable while adding (aria-disabled), so the focus is kept and the cart panel gives it back.
    if (add.isPending) {
      return;
    }
    if (missingPick) {
      const group = firstMissingGroup();
      // T-E7-74: out of sight, the shake waits for the scroll that brings the group in.
      const afterScroll = group !== null && !isInView(group);
      // Rendered before the focus moves, so the group's description is read with it.
      flushSync(() => {
        setShowMissing(true);
        setNudge((last) => ({ count: last.count + 1, afterScroll, groups: missingGroups(selection) }));
      });
      vibrateMissingPick();
      focusMissingPick(group);
      return;
    }
    if (variant === undefined || preview) {
      return;
    }
    const quantity = units;
    add.mutate({ variantId: variant.id, quantity }, {
      onSuccess: (answer) => {
        if (answer.status !== 'added') {
          void queryClient.invalidateQueries({ queryKey: productDetailKey(product.slug) });
          return;
        }
        setConfirmed((count) => count + 1);
        // RNF-25: one add_to_cart per successful add, at the server's price.
        const added = answer.cart.items.find((item) => item.variantId === variant.id);
        trackAddToCart({
          sku: variant.sku,
          name: product.name,
          size: variant.size,
          color: variant.color,
          unitPriceCents: added?.unitPriceCents ?? variant.priceCents,
          quantity,
        });
      },
    });
  }

  // RNF-25: one view_item per product page opened.
  useEffect(() => {
    if (!preview && viewed.current !== product.slug) {
      viewed.current = product.slug;
      trackItemView(product);
    }
  }, [product, preview]);

  function pick(next: Selection) {
    setSelection(next);
    setQuantity(1);
    add.reset();
  }

  // The main button and the one of the fixed bar on phones do the same. Without a pick it stays enabled, to say what
  // is missing (T-E7-36), unless nothing that matches the picks has stock, as with a sold-out color.
  const addState = addButtonState(add, confirmed > 0);
  const noStock = missingPick ? !hasStockFor(product.variants, selection) : !canAdd;
  const addButtonProps = {
    type: 'button',
    className: 'btn add-cart',
    'data-state': addState,
    'aria-disabled': add.isPending ? true : undefined,
    disabled: noStock,
    onClick: addPicked,
  } as const;
  // The subtotal of the units picked, shown once a variant is chosen (display only: the cart prices every add).
  const total = variant === undefined ? undefined : formatMoney(variant.priceCents * units);
  const addLabel = <AddButtonLabel state={addState} total={total} />;
  // With one unit left there is nothing to choose: the button takes the whole row.
  const lastUnit = variant?.available === 1;
  // E7: the fixed bar says what its button adds, as the picker is off screen by then.
  const namedColor = selection.color === null ? null : displayColor(selection.color);
  const picked =
    selection.size !== null && isSingleValue(selection.size)
      ? [es.product.onlySize(null), namedColor].filter((part) => part !== null).join(' · ')
      : es.product.pickedSummary(selection.size, namedColor);
  const pickedId = useId();
  // T-E7-90: while the store comes here from a listing's card, the main photo takes the card's name, so it travels.
  const arriving = useViewTransitionState(productPath(product.slug)); // eslint-disable-line @typescript-eslint/no-deprecated -- react-router 8.5 deprecates it for React ViewTransition: migrate in a follow-up

  return (
    <div className="pdp-layout">
      <div className="pdp-media" ref={media}>
        <ProductGallery
          key={selection.color ?? ''}
          name={product.name}
          images={galleryFor(product.images, selection.color)}
          photoName={arriving ? PRODUCT_PHOTO_TRANSITION : undefined}
        />
        <PurchaseInfoSummary soldOut={!hasStockFor(product.variants, { size: null, color: null })} />
      </div>
      {/* A live region, not a second status: the page's status is the stock note. */}
      <p className="visually-hidden" aria-live="polite">
        {photoNotice}
      </p>
      <div className="pdp-info" ref={info}>
        {/* T-E7-119: what is needed to buy on one ornate sheet, as the questions of the FAQ. */}
        <OrnateCard className="pdp-card">
          {/* T-E7-97: "Compartir" beside the name, so it leaves no empty band lower down. */}
          <div className="pdp-title-row">
            <h1>{product.name}</h1>
            <ProductShare name={product.name} slug={product.slug} />
          </div>
          <Filigree />
          {REVIEWS_SHOWN && <RatingSummary slug={product.slug} />}
          {price !== null && <Price price={price} />}
          <VariantPicker
            ref={picker}
            sizes={product.sizes}
            colors={product.colors}
            variants={product.variants}
            selection={selection}
            showMissing={showMissing}
            nudge={nudge}
            sizeGuide={
              (product.sizeGuide !== null || sizeTables.length > 0) && (
                <SizeGuideLink guide={product.sizeGuide} tables={sizeTables} name={product.name} sizes={product.sizes} />
              )
            }
            onPickSize={(size) => {
              pick({ ...selection, size });
            }}
            onPickColor={(color) => {
              if (color !== selection.color) {
                const photos = productPhotos(product.images).filter((image) => image.color === color).length;
                setPhotoNotice(photos > 0 ? es.product.colorPhotos(color, photos) : '');
              }
              pick(pickColor(product.variants, selection, color));
            }}
          />
          <p className="stock-note" role="status">
            <StockNote
              available={variant?.available}
              soldOut={soldOut}
              oneColor={product.colors.length === 1}
              soldOutColor={missingPick && selection.color !== null && !hasStockFor(product.variants, selection)}
            />
          </p>
          {soldOut ? (
            <div className="pdp-restock-row" ref={restock}>
              <RestockWhatsApp name={product.name} slug={product.slug} />
            </div>
          ) : (
            <div className={lastUnit ? 'pdp-purchase-row single' : 'pdp-purchase-row'}>
              {!lastUnit && <QuantityInput value={units} max={variant?.available ?? 0} onChange={setQuantity} />}
              <button ref={addButton} {...addButtonProps}>
                {addLabel}
              </button>
            </div>
          )}
          <p className="pdp-add-error" role="alert">
            <AddProblem answer={add.data} failed={add.isError} />
          </p>
          {variant !== undefined && variant.available > 0 && (
            <ProductWhatsApp
              name={product.name}
              slug={product.slug}
              size={variant.size}
              color={namedColor}
              priceCents={variant.priceCents}
            />
          )}
          {!soldOut && <ShippingByProvince />}
          <ProductSections product={product} />
        </OrnateCard>
      </div>
      {soldOut ? (
        whatsAppNumber !== undefined && (
          <StickyAddToCart key="restock" target={restock}>
            <RestockWhatsApp name={product.name} slug={product.slug} />
          </StickyAddToCart>
        )
      ) : (
        <StickyAddToCart key="add" target={addButton}>
          <div className="pdp-sticky-summary">
            {price !== null && <Price price={price} />}
            {picked !== null && (
              <p id={pickedId} className="pdp-sticky-picked">
                {picked}
              </p>
            )}
          </div>
          {/* T-E7-120: the main button's own action; the picker is off screen, so without a size it says so and goes there. */}
          <button {...addButtonProps} aria-describedby={picked === null ? undefined : pickedId}>
            {noStock ? es.product.soldOut : selection.size === null ? es.product.chooseSize : <AddButtonLabel state={addState} />}
          </button>
        </StickyAddToCart>
      )}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="pdp-layout pdp-loading">
      <p className="visually-hidden" role="status">
        {es.product.loading}
      </p>
      <div className="pdp-media" aria-hidden="true">
        <div className="skeleton-ph" />
      </div>
      <div className="pdp-info" aria-hidden="true">
        <div className="skeleton-text" />
        <div className="skeleton-text short" />
      </div>
    </div>
  );
}

/** The product at /producto/:productSlug; an unknown or unlisted slug shows the 404 page with a link to the shop. */
export function ProductDetailPage() {
  const { productSlug = '' } = useParams();
  const detail = useProductDetail(productSlug);
  const shownSlug = detail.data?.status === 'found' ? detail.data.product.slug : null;

  // T-E7-33: a product that loads joins the browser's "Vistos recientemente".
  useEffect(() => {
    if (shownSlug !== null) {
      rememberViewed(shownSlug);
    }
  }, [shownSlug]);

  if (detail.data?.status === 'notFound') {
    return <NotFoundPage />;
  }

  return (
    <main className="wrap pdp">
      {detail.data?.status === 'found' && <AdminBar productId={detail.data.product.id} />}
      {detail.data?.status === 'found' && <ProductBreadcrumbs product={detail.data.product} />}
      {detail.isPending && <Skeleton />}
      {detail.isError && (
        <div className="empty-state" role="alert">
          <p>{es.product.loadError}</p>
          <button type="button" className="btn" onClick={() => void detail.refetch()}>
            {es.product.retry}
          </button>
        </div>
      )}
      {detail.data?.status === 'found' && (
        <>
          <title>{`${detail.data.product.name} | ${es.store.name}`}</title>
          <PageMeta description={productDescription(detail.data.product)} />
          <ProductStructuredData product={detail.data.product} />
          <ProductDetailView key={detail.data.product.slug} product={detail.data.product} />
          {/* Below both columns, so the info column is short enough to stay on screen (UC-03) */}
          <RelatedProducts category={detail.data.product.category.slug} slug={detail.data.product.slug} />
          {/* Its own key, not the slug alone: the product view beside it already uses that one. */}
          <RecentlyViewed key={`recent-${detail.data.product.slug}`} exclude={detail.data.product.slug} />
          {REVIEWS_SHOWN && (
            <>
              <ProductReviewsSection key={detail.data.product.slug} slug={detail.data.product.slug} />
              <MyReviewSection key={detail.data.product.id} productId={detail.data.product.id} />
            </>
          )}
        </>
      )}
    </main>
  );
}
