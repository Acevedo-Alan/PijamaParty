import { useEffect, useRef, type ReactNode } from 'react';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { useCartPanel } from '../cart/CartPanelContext.tsx';
import { displayColor, displayProductName } from '../catalog/displayText.ts';
import { sizeText } from '../catalog/sizeText.ts';
import type { MyOrderItem } from './myOrdersApi.ts';
import { useReorder, type AddedItem, type MissingItem, type ReorderAnswer } from './useReorder.ts';

const messages = es.account.orders.reorder;

/** "Pijama Luna (Rosa · Talle M)". */
function variantText(item: MyOrderItem): string {
  return `${displayProductName(item.productName)} (${es.checkout.itemDetail(displayColor(item.color), sizeText(item.size))})`;
}

function addedText({ item, quantity, unitPriceCents }: AddedItem): string {
  const text = messages.went(variantText(item), quantity);
  return unitPriceCents === item.unitPriceCents
    ? text
    : `${text} ${messages.newPrice(formatMoney(item.unitPriceCents), formatMoney(unitPriceCents))}`;
}

function missingText({ item, added, reason }: MissingItem): string {
  const product = variantText(item);
  if (reason === 'failed') {
    return messages.failed(product);
  }
  return added > 0 ? messages.partly(product, added, item.quantity) : messages.noStock(product);
}

/** The items to the cart (T-E7-143). The page then says what went and what did not, before the cart (T-E7-151). */
export function useReorderAction(items: readonly MyOrderItem[]) {
  const { mutate, isPending, data } = useReorder();
  return {
    pending: isPending,
    answer: data,
    // The button stays focusable while it works (aria-disabled).
    reorder: () => {
      if (!isPending) {
        mutate(items);
      }
    },
  };
}

/** What went to the cart, with any new price, and what did not; it takes the focus. Then the way to the cart. */
export function ReorderNotice({ answer }: { answer: ReorderAnswer | undefined }) {
  const panel = useCartPanel();
  const notice = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (answer !== undefined) {
      notice.current?.focus();
    }
  }, [answer]);

  return (
    <>
      <div ref={notice} className="reorder-notice" role="status" tabIndex={-1}>
        {answer !== undefined && answer.added.length > 0 && (
          <>
            <p>{messages.someAdded}</p>
            <ul>
              {answer.added.map((each) => (
                <li key={each.item.sku}>{addedText(each)}</li>
              ))}
            </ul>
          </>
        )}
        {answer !== undefined && answer.missing.length > 0 && (
          <>
            <p>{answer.added.length > 0 ? messages.someMissing : messages.noneAdded}</p>
            <ul>
              {answer.missing.map((each) => (
                <li key={each.item.sku}>{missingText(each)}</li>
              ))}
            </ul>
          </>
        )}
      </div>
      {answer !== undefined && answer.added.length > 0 && (
        <button type="button" className="btn reorder-see-cart" onClick={panel.open}>
          {messages.seeCart}
        </button>
      )}
    </>
  );
}

interface ReorderProps {
  items: readonly MyOrderItem[];
  /** Not the main thing to do with the order now. */
  secondary?: boolean;
  /** Beside the button. */
  children?: ReactNode;
}

/** "Volver a comprar" of an order's detail (T-E7-143). */
export function Reorder({ items, secondary = false, children }: ReorderProps) {
  const { answer, pending, reorder } = useReorderAction(items);
  return (
    <div className="reorder">
      <div className="reorder-actions">
        <button
          type="button"
          className={secondary ? 'btn btn-secondary' : 'btn'}
          aria-disabled={pending || undefined}
          onClick={reorder}
        >
          {pending ? messages.adding : messages.action}
        </button>
        {children}
      </div>
      <ReorderNotice answer={answer} />
    </div>
  );
}
