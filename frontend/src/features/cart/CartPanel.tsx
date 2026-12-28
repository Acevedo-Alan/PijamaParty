import { useIsMutating } from '@tanstack/react-query';
import { useCallback, useEffect, useId, useRef, useState, type SubmitEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { BlurredImage } from '../../components/BlurredImage.tsx';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { ArrowIcon, PadlockIcon } from '../../components/LineIcons.tsx';
import { PanelDialog } from '../../components/motion/PanelDialog.tsx';
import { Toast } from '../../components/motion/Toast.tsx';
import { NightLoader } from '../../components/NightLoader.tsx';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { displayColor } from '../catalog/displayText.ts';
import { sizeText } from '../catalog/sizeText.ts';
import { NewestProducts } from '../catalog/NewestProducts.tsx';
import { isCouponOutdone, unitCount, type Cart, type CartItem, type CouponRefusal } from './cartApi.ts';
import { useCartPanel } from './CartPanelContext.tsx';
import { FreeShippingProgress } from './FreeShippingProgress.tsx';
import { INSTALLMENTS_WITHOUT_INTEREST } from './storeOffers.ts';
import {
  CART_CHANGE_KEY,
  useAcknowledgePrices,
  useApplyCoupon,
  useCart,
  useChangeItem,
  useRemoveCoupon,
  useRestoreItem,
} from './useCart.ts';
import '../../components/OrnateCard.css';
import './cart.css';

/** Why an item cannot be bought as it is (UC-09); an AVAILABLE item has nothing to say. */
function statusNote(item: CartItem): string | null {
  switch (item.status) {
    case 'UNAVAILABLE':
      return es.cart.soldOut;
    case 'INSUFFICIENT_STOCK':
      return `${es.product.onlyLeft(item.available)}. ${es.cart.lowerToBuy}`;
    case 'AVAILABLE':
      return null;
  }
}

/** The answer to the last change of an item: how many are left after a 409, or a request that failed. */
function ChangeProblem({ item, change }: { item: CartItem; change: ReturnType<typeof useChangeItem> }) {
  if (change.isError) {
    return es.cart.changeError;
  }
  // When the item cannot be bought any more its status says why.
  if (change.data?.status === 'insufficientStock' && item.status === 'AVAILABLE') {
    return es.product.onlyLeft(change.data.available);
  }
  return null;
}

/**
 * T-E7-90: an item's quantity as the customer set it. "−" (down to 1) and "+" show the new quantity at once and send
 * it; the changes of the item queue up (useChangeItem's scope), so it can be pressed again before the server answers.
 * Once none is on its way, the server's quantity shows again: after a refusal or a failure, that is the rollback.
 */
function useItemQuantity(item: CartItem, name: string, onRemoved: (removal: Removal) => void) {
  const change = useChangeItem(item.id);
  const pending = useIsMutating({ mutationKey: [...CART_CHANGE_KEY, item.id] }) > 0;
  const [target, setTarget] = useState<number | null>(null);
  const shown = pending && target !== null ? target : item.quantity;
  return {
    change,
    pending,
    shown,
    /** Shows and sends a quantity of 1 or more. */
    set(quantity: number) {
      setTarget(quantity);
      change.mutate({ quantity });
    },
    /** Removes the item ("−" at 1, "Quitar"), waiting for the server as before; not while a change is queued. */
    remove(withDelete: boolean) {
      if (!pending) {
        setTarget(null);
        // The promise, not mutate's callbacks: the item unmounts once the cart without it arrives (T-E7-93).
        change
          .mutateAsync(withDelete ? null : { quantity: 0 })
          .then((answer) => {
            if (answer.status === 'changed') {
              onRemoved({ variantId: item.variantId, quantity: item.quantity, name });
            }
          })
          .catch(() => undefined);
      }
    },
  };
}

/** The quantity of an item with "−" (at 1 it removes the item), "+" up to the available stock, and "Quitar". */
function QuantityControl({ item, name, quantity }: { item: CartItem; name: string; quantity: ReturnType<typeof useItemQuantity> }) {
  const { shown, pending } = quantity;
  // A removal on its way, or one asked while a change is queued: the buttons stay focusable (aria-disabled) so the
  // focus is not lost, and the presses are ignored. "−" and "+" stay live while a quantity change is queued.
  const busy = pending ? true : undefined;
  return (
    <>
      <div className="cart-item-actions">
        <div className="cart-qty" role="group" aria-label={es.cart.quantityOf(name)}>
          <button
            type="button"
            className="qty-btn"
            aria-label={es.cart.decrease(name)}
            aria-disabled={shown <= 1 ? busy : undefined}
            onClick={() => {
              if (shown <= 1) {
                quantity.remove(false);
              } else {
                quantity.set(shown - 1);
              }
            }}
          >
            −
          </button>
          <span className="cart-qty-value">{shown}</span>
          {/* Always mounted: a change is announced with the product's name, not as a bare number. */}
          <span className="visually-hidden" role="status">
            {es.cart.quantityOf(name)}: {shown}
          </span>
          <button
            type="button"
            className="qty-btn"
            aria-label={es.cart.increase(name)}
            disabled={shown >= item.available}
            onClick={() => {
              quantity.set(shown + 1);
            }}
          >
            +
          </button>
        </div>
        <button
          type="button"
          className="link-btn cart-remove"
          aria-label={es.cart.removeLabel(name)}
          aria-disabled={busy}
          onClick={() => {
            quantity.remove(true);
          }}
        >
          <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.5 10.5v6M13.5 10.5v6" />
          </svg>
          {es.cart.remove}
        </button>
      </div>
      {/* T-E7-133: why "+" is off; always mounted, so it is announced when it appears. */}
      <p className="cart-item-max" aria-live="polite">
        {item.status === 'AVAILABLE' && shown >= item.available ? es.cart.maxReached(item.available) : null}
      </p>
      <p className="cart-item-problem" role="alert">
        {!pending && <ChangeProblem item={item} change={quantity.change} />}
      </p>
    </>
  );
}

function Item({
  item,
  onFollowLink,
  onRemoved,
}: {
  item: CartItem;
  onFollowLink: () => void;
  onRemoved: (removal: Removal) => void;
}) {
  const { product } = item;
  const note = statusNote(item);
  const quantity = useItemQuantity(item, product?.name ?? es.cart.unknownProduct, onRemoved);
  return (
    <li className={item.status === 'UNAVAILABLE' ? 'cart-item unavailable' : 'cart-item'}>
      {product?.image != null ? (
        <BlurredImage
          src={product.image.src}
          srcSet={product.image.srcSet}
          sizes="66px"
          alt={es.cart.photoAlt(product.name, displayColor(product.color))}
          {...(product.image.placeholder === undefined ? {} : { placeholder: product.image.placeholder })}
        />
      ) : (
        <div className="ph" aria-hidden="true" />
      )}
      <div className="cart-item-info">
        {product === null ? (
          <p className="cart-item-name">{es.cart.unknownProduct}</p>
        ) : (
          <>
            <Link to={`/producto/${product.slug}`} className="cart-item-name" onClick={onFollowLink}>
              {product.name}
            </Link>
            <p className="cart-item-meta">{es.cart.variant(displayColor(product.color), sizeText(product.size))}</p>
          </>
        )}
        {item.status === 'AVAILABLE' && quantity.shown > 1 && item.previousUnitPriceCents === null && (
          <p className="cart-item-meta">{es.cart.each(formatMoney(item.unitPriceCents))}</p>
        )}
        {item.previousUnitPriceCents !== null && (
          <p className="cart-item-meta cart-price-change">
            <span className="visually-hidden">{es.cart.previousPrice}: </span>
            <del>{formatMoney(item.previousUnitPriceCents)}</del>{' '}
            <span className="visually-hidden">{es.cart.currentPrice}: </span>
            {formatMoney(item.unitPriceCents)}
          </p>
        )}
        {note !== null && <p className="cart-item-note">{note}</p>}
        <QuantityControl item={item} name={product?.name ?? es.cart.unknownProduct} quantity={quantity} />
      </div>
      {/* Only AVAILABLE items count in the subtotal, so only they show a line amount. T-E7-90: for the quantity shown,
          display only (R-01): the totals wait for the server's answer. */}
      {item.status === 'AVAILABLE' && (
        <p className="cart-item-price">{formatMoney(item.unitPriceCents * quantity.shown)}</p>
      )}
    </li>
  );
}

/** UC-09: some prices changed since the customer last saw them; "Entendido" acknowledges them. */
function PriceChangeNotice() {
  const acknowledge = useAcknowledgePrices();
  return (
    <div className="cart-notice">
      <p>{es.cart.pricesChanged}</p>
      <button
        type="button"
        className="link-btn"
        disabled={acknowledge.isPending}
        onClick={() => {
          acknowledge.mutate();
        }}
      >
        {es.cart.acknowledge}
      </button>
      <p className="cart-item-problem" role="alert">
        {acknowledge.isError ? es.cart.acknowledgeError : null}
      </p>
    </div>
  );
}

/** Why a coupon does not discount (UC-10): a refused code, or the status of the applied one. */
function couponReason(reason: CouponRefusal, missingCents: number): string {
  return reason === 'BELOW_MINIMUM'
    ? es.cart.couponBelowMinimum(formatMoney(missingCents))
    : es.cart.couponRefused[reason];
}

/** The answer to the last code: why it was refused, too many attempts, or a request that failed. */
function applyProblem(apply: ReturnType<typeof useApplyCoupon>): string | null {
  if (apply.isError) {
    return es.cart.couponApplyError;
  }
  switch (apply.data?.status) {
    case 'refused':
      return couponReason(apply.data.reason, apply.data.missingCents);
    case 'tooManyAttempts':
      return es.cart.couponTooManyAttempts;
    default:
      return null;
  }
}

/**
 * UC-10: the coupon field, and the applied coupon with "Quitar" and why it does not discount when it does not: it no
 * longer applies, or an automatic coupon takes more (UC-23).
 */
function CouponField({ cart }: { cart: Cart }) {
  const { coupon } = cart;
  const apply = useApplyCoupon();
  const remove = useRemoveCoupon();
  const [code, setCode] = useState('');
  const inputId = useId();
  const problemId = useId();
  const busy = apply.isPending || remove.isPending;
  const problem = applyProblem(apply);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.trim() === '' || busy) {
      return;
    }
    apply.mutate(code, {
      onSuccess: (answer) => {
        if (answer.status === 'applied') {
          setCode('');
        }
      },
    });
  }

  return (
    <div className="cart-coupon">
      {coupon !== null && (
        <>
          <div className="cart-coupon-applied">
            <p>{es.cart.coupon(coupon.code)}</p>
            <button
              type="button"
              className="link-btn"
              aria-label={es.cart.removeCouponLabel(coupon.code)}
              disabled={busy}
              onClick={() => {
                remove.mutate();
              }}
            >
              {es.cart.removeCoupon}
            </button>
          </div>
          {coupon.status !== 'APPLICABLE' && (
            <p className="cart-item-note">{couponReason(coupon.status, coupon.missingCents)}</p>
          )}
          {isCouponOutdone(cart) && <p className="cart-item-note">{es.cart.couponNotAdded(coupon.code)}</p>}
          <p className="cart-item-problem" role="alert">
            {remove.isError ? es.cart.couponRemoveError : null}
          </p>
        </>
      )}
      <form className="cart-coupon-form" onSubmit={submit}>
        <svg className="line-icon cart-coupon-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 4.5h7.5l8.5 8.5-7 7L4.5 11.5z" />
          <circle cx="8.3" cy="8.3" r="1.1" />
        </svg>
        <label htmlFor={inputId} className="visually-hidden">
          {es.cart.couponCode}
        </label>
        <input
          id={inputId}
          value={code}
          placeholder={es.cart.couponPlaceholder}
          maxLength={20}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          // Read-only rather than disabled, so the field keeps the focus while the code is sent with Enter.
          readOnly={busy}
          aria-invalid={problem !== null}
          aria-describedby={problemId}
          onChange={(event) => {
            setCode(event.target.value);
            apply.reset();
          }}
        />
        <button type="submit" className="btn btn-secondary" disabled={busy || code.trim() === ''}>
          {es.cart.applyCoupon}
        </button>
      </form>
      <p id={problemId} className="cart-item-problem" role="alert">
        {problem}
      </p>
    </div>
  );
}

/** T-E7-90: while a change of an item is on its way, the totals are the server's last ones: faded and busy. */
function Totals({ cart, changing }: { cart: Cart; changing: boolean }) {
  return (
    <dl className="cart-totals" aria-busy={changing} data-pending={changing ? '' : undefined}>
      <div className="cart-row">
        <dt>{es.cart.subtotal}</dt>
        <dd>{formatMoney(cart.subtotalCents)}</dd>
      </div>
      {cart.discountCents > 0 && (
        <div className="cart-row">
          <dt>
            {cart.appliedDiscount === null ? es.cart.discount : es.cart.discountWith(cart.appliedDiscount.code)}
          </dt>
          <dd>−{formatMoney(cart.discountCents)}</dd>
        </div>
      )}
      <div className="cart-row">
        <dt>{es.cart.shipping}</dt>
        <dd>{es.cart.shippingLater}</dd>
      </div>
      <div className="cart-row total">
        <dt>{es.cart.total}</dt>
        <dd>{formatMoney(cart.totalCents)}</dd>
      </div>
    </dl>
  );
}

/** How long the "Agregado al carrito" notice stays (E7). */
const NOTICE_MS = 4000;

/** T-E7-93: how long "Quitaste …" with "Deshacer" stays, held while the pointer or the focus is on it. */
export const UNDO_MS = 8000;

/** An item the server just removed: what "Deshacer" puts back. */
interface Removal {
  variantId: string;
  quantity: number;
  name: string;
}

/**
 * T-E7-93: "Quitaste {product}" with "Deshacer", in the header's notice. It goes after 8 s (the time held while the
 * pointer rests on it or the focus is in it), when the item is put back, or with the panel. "Deshacer" adds the same
 * variant and quantity again; a refusal says why and the notice keeps its time.
 */
function RemovalNotice({ removal, onDone }: { removal: Removal; onDone: () => void }) {
  const restore = useRestoreItem();
  const [held, setHeld] = useState(false);
  const outcome = restore.data?.status;

  useEffect(() => {
    if (held) {
      return;
    }
    const timer = setTimeout(onDone, UNDO_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [held, onDone]);

  useEffect(() => {
    if (outcome === 'added') {
      onDone();
    }
  }, [outcome, onDone]);

  const problem =
    restore.isError ? es.cart.undoFailed : outcome !== undefined && outcome !== 'added' ? es.cart.undoNoStock : null;

  return (
    <span
      className="toast-removal"
      onPointerEnter={() => {
        setHeld(true);
      }}
      onPointerLeave={() => {
        setHeld(false);
      }}
      onFocus={() => {
        setHeld(true);
      }}
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
          setHeld(false);
        }
      }}
    >
      <span className="toast-removal-text">{problem ?? es.cart.removedNotice(removal.name)}</span>
      {problem === null && (
        <button
          type="button"
          className="toast-undo"
          aria-label={es.cart.undoRemoveLabel(removal.name)}
          disabled={restore.isPending}
          onClick={() => {
            restore.mutate({ variantId: removal.variantId, quantity: removal.quantity });
          }}
        >
          {es.cart.undoRemove}
        </button>
      )}
    </span>
  );
}

/**
 * UC-08 (E7): whether "Agregado al carrito" shows. Each add from the product page shows it for 4 s again; closing the
 * panel or removing an item (T-E7-93: its notice takes the place, and must not give it back) hides it.
 */
function useAddedNotice(added: number, panelOpen: boolean): { shown: boolean; hide: () => void } {
  const [shown, setShown] = useState(false);
  // From zero, not from the adds so far: the panel loads on its first opening (CartPanelOnDemand), after the add that opened it.
  const [seenAdds, setSeenAdds] = useState(0);
  if (added !== seenAdds) {
    setSeenAdds(added);
    setShown(true);
  } else if (shown && !panelOpen) {
    setShown(false);
  }

  useEffect(() => {
    if (!shown) {
      return;
    }
    const timer = setTimeout(() => {
      setShown(false);
    }, NOTICE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [shown, seenAdds]);

  const hide = useCallback(() => {
    setShown(false);
  }, []);
  return { shown, hide };
}

/**
 * The side panel of the cart (UC-08): a modal dialog from the right edge over a dimmed page, with the items and the
 * totals as the server sent them. The dialog keeps the focus inside and closes with Escape.
 */
export function CartPanel() {
  const panel = useCartPanel();
  const cart = useCart();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const addedNotice = useAddedNotice(panel.added, panel.isOpen);
  const noticeShown = addedNotice.shown;
  const hideAdded = addedNotice.hide;
  const changing = useIsMutating({ mutationKey: CART_CHANGE_KEY }) > 0;
  // T-E7-93: the last removal, offered back; each one a new notice (its key), gone with the panel.
  const [removal, setRemoval] = useState<(Removal & { key: number }) | null>(null);
  if (removal !== null && !panel.isOpen) {
    setRemoval(null);
  }
  const onRemoved = useCallback(
    (removed: Removal) => {
      hideAdded();
      setRemoval((previous) => ({ ...removed, key: (previous?.key ?? 0) + 1 }));
    },
    [hideAdded],
  );
  const endRemoval = useCallback(() => {
    setRemoval(null);
  }, []);

  // A removed item takes its focused button with it: the focus goes to the close button, not out of the dialog.
  const itemCount = cart.data?.items.length;
  useEffect(() => {
    const element = dialog.current;
    if (element?.open === true && !element.contains(document.activeElement)) {
      closeButton.current?.focus();
    }
  }, [itemCount]);

  return (
    <PanelDialog
      ref={dialog}
      open={panel.isOpen}
      from="right"
      className="cart-panel"
      labelledBy={titleId}
      onDismiss={panel.close}
      onClosed={panel.closed}
    >
      <div className="cart-panel-inner">
        {/* T-E7-133: the store's double frame, as the ornate sheet; the content stays inside it. */}
        <span className="ornate-corner tl" aria-hidden="true" />
        <span className="ornate-corner tr" aria-hidden="true" />
        <span className="ornate-corner bl" aria-hidden="true" />
        <span className="ornate-corner br" aria-hidden="true" />
        <header className="cart-head">
          <h2>
            <span id={titleId}>{es.cart.title}</span>
            {cart.data !== undefined && cart.data.items.length > 0 && <> {es.cart.units(unitCount(cart.data))}</>}
          </h2>
          <button
            ref={closeButton}
            type="button"
            className="icon-btn"
            aria-label={es.cart.close}
            onClick={panel.close}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        {/* Inside the panel, over its title (cart.css): the modal dialog leaves the page inert. T-E7-87: no "×" of its
            own, so the header keeps a single close button; it leaves by itself or with the panel. */}
        <Toast open={noticeShown || removal !== null}>
          {/* T-E7-93: a removal takes the notice's place, "Agregado" included. */}
          {removal === null ? (
            <span data-kaomoji={es.kaomoji.added}>{es.cart.addedNotice}</span>
          ) : (
            <RemovalNotice key={removal.key} removal={removal} onDone={endRemoval} />
          )}
        </Toast>
        {cart.isPending && <NightLoader className="cart-body">{es.cart.loading}</NightLoader>}
        {cart.isError && (
          <div className="cart-body" role="alert">
            <p>{es.cart.loadError}</p>
            <button type="button" className="link-btn" onClick={() => void cart.refetch()}>
              {es.cart.retry}
            </button>
          </div>
        )}
        {cart.data !== undefined && cart.data.items.length === 0 && (
          <div className="cart-body cart-empty">
            {/* T-E7-48: the store's chibi asleep, hugging a pillow; decorative, the text says the cart is empty. Loaded
                when it shows, so prefetching the panel does not bring the chibi (T-E6-28). */}
            <LazyChibi mood="asleep" pose="cart" className="cart-empty-chibi" />
            <p className="cart-empty-title" data-kaomoji={es.kaomoji.emptyCart}>
              {es.cart.empty}
            </p>
            <p>{es.cart.emptyHint}</p>
            {/* T-E7-59: the stitched button in rose; it only closes the panel, so it stays lighter than the products. */}
            <button type="button" className="btn-stitched cart-empty-cta" onClick={panel.close}>
              {es.cart.keepShopping}{' '}
              <span className="btn-stitched-arrow" aria-hidden="true">
                →
              </span>
            </button>
            {/* T-E7-19: the place of "Productos sugeridos", which "Lo más nuevo" fills (T-E7-34). */}
            <div className="cart-suggestions">
              <NewestProducts onOpen={panel.close} />
            </div>
          </div>
        )}
        {cart.data !== undefined && cart.data.items.length > 0 && (
          <>
            <ul className="cart-body cart-items">
              {cart.data.items.map((item) => (
                <Item key={item.id} item={item} onFollowLink={panel.close} onRemoved={onRemoved} />
              ))}
            </ul>
            <footer className="cart-foot">
              {cart.data.items.some((item) => item.previousUnitPriceCents !== null) && <PriceChangeNotice />}
              <FreeShippingProgress totalCents={cart.data.totalCents} />
              <CouponField cart={cart.data} />
              <Totals cart={cart.data} changing={changing} />
              <p className="visually-hidden" aria-live="polite">
                {changing ? null : es.cart.totalNow(formatMoney(cart.data.totalCents))}
              </p>
              <button
                type="button"
                className="btn cart-checkout"
                disabled={changing || !cart.data.items.some((item) => item.status === 'AVAILABLE')}
                onClick={() => {
                  panel.close();
                  // Already there (T-E3-38): the buyer stays on the step it was.
                  if (pathname !== '/checkout') {
                    void navigate('/checkout');
                  }
                }}
              >
                {es.cart.startCheckout}
                <ArrowIcon />
              </button>
              <p className="cart-trust">
                <PadlockIcon />
                {es.cart.securePayment}
                {INSTALLMENTS_WITHOUT_INTEREST.length > 0 && ` · ${es.cart.installments(INSTALLMENTS_WITHOUT_INTEREST)}`}
              </p>
            </footer>
          </>
        )}
      </div>
    </PanelDialog>
  );
}
