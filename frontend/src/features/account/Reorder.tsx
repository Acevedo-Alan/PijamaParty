import { useEffect, useRef } from 'react';
import { es } from '../../i18n/es.ts';
import { useCartPanel } from '../cart/CartPanelContext.tsx';
import { displayColor, displayProductName } from '../catalog/displayText.ts';
import { sizeText } from '../catalog/sizeText.ts';
import type { MyOrderItem } from './myOrdersApi.ts';
import { useReorder, type MissingItem, type ReorderAnswer } from './useReorder.ts';

const messages = es.account.orders.reorder;

function missingText({ item, added, reason }: MissingItem): string {
  const variant = es.checkout.itemDetail(displayColor(item.color), sizeText(item.size));
  const product = `${displayProductName(item.productName)} (${variant})`;
  if (reason === 'failed') {
    return messages.failed(product);
  }
  return added > 0 ? messages.partly(product, added, item.quantity) : messages.noStock(product);
}

/** The items to the cart (T-E7-143): with everything in it its panel opens, as after any add. */
export function useReorderAction(items: readonly MyOrderItem[]) {
  const { mutate, isPending, data } = useReorder();
  const panel = useCartPanel();
  return {
    pending: isPending,
    answer: data,
    // The button stays focusable while it works (aria-disabled), so the cart's panel gives the focus back to it.
    reorder: () => {
      if (isPending) {
        return;
      }
      mutate(items, {
        onSuccess: ({ missing }) => {
          if (missing.length === 0) {
            panel.showAdded();
          }
        },
      });
    },
  };
}

/** What did not go to the cart, which takes the focus, and the way to the cart if something did. */
export function ReorderNotice({ answer }: { answer: ReorderAnswer | undefined }) {
  const panel = useCartPanel();
  const notice = useRef<HTMLDivElement>(null);
  const incomplete = answer !== undefined && answer.missing.length > 0;

  useEffect(() => {
    if (incomplete) {
      notice.current?.focus();
    }
  }, [incomplete, answer]);

  return (
    <>
      <div ref={notice} className="reorder-notice" role="status" tabIndex={-1}>
        {incomplete && (
          <>
            <p>{answer.added > 0 ? messages.someAdded : messages.noneAdded}</p>
            <ul>
              {answer.missing.map((each) => (
                <li key={each.item.sku}>{missingText(each)}</li>
              ))}
            </ul>
          </>
        )}
      </div>
      {incomplete && answer.added > 0 && (
        <button type="button" className="btn btn-secondary" onClick={panel.open}>
          {messages.seeCart}
        </button>
      )}
    </>
  );
}

/** "Volver a comprar" of an order's detail (T-E7-143). */
export function Reorder({ items }: { items: readonly MyOrderItem[] }) {
  const { answer, pending, reorder } = useReorderAction(items);
  return (
    <div className="reorder">
      <button type="button" className="btn" aria-disabled={pending || undefined} onClick={reorder}>
        {pending ? messages.adding : messages.action}
      </button>
      <ReorderNotice answer={answer} />
    </div>
  );
}
