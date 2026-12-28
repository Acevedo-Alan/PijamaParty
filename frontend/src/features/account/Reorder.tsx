import { useEffect, useRef } from 'react';
import { es } from '../../i18n/es.ts';
import { useCartPanel } from '../cart/CartPanelContext.tsx';
import { displayColor, displayProductName } from '../catalog/displayText.ts';
import { sizeText } from '../catalog/sizeText.ts';
import type { MyOrderItem } from './myOrdersApi.ts';
import { useReorder, type MissingItem } from './useReorder.ts';

const messages = es.account.orders.reorder;

function missingText({ item, added, reason }: MissingItem): string {
  const variant = es.checkout.itemDetail(displayColor(item.color), sizeText(item.size));
  const product = `${displayProductName(item.productName)} (${variant})`;
  if (reason === 'failed') {
    return messages.failed(product);
  }
  return added > 0 ? messages.partly(product, added, item.quantity) : messages.noStock(product);
}

/**
 * "Volver a comprar" (T-E7-143): with everything in the cart its panel opens, as after any add; otherwise the page
 * stays, names what did not go and offers the cart.
 */
export function Reorder({ items }: { items: readonly MyOrderItem[] }) {
  const reorder = useReorder();
  const panel = useCartPanel();
  const notice = useRef<HTMLDivElement>(null);
  const answer = reorder.data;
  const incomplete = answer !== undefined && answer.missing.length > 0;

  useEffect(() => {
    if (incomplete) {
      notice.current?.focus();
    }
  }, [incomplete, answer]);

  return (
    <div className="reorder">
      <button
        type="button"
        className="btn"
        // Still focusable while it works, so the cart's panel gives the focus back to it.
        aria-disabled={reorder.isPending || undefined}
        onClick={() => {
          if (reorder.isPending) {
            return;
          }
          reorder.mutate(items, {
            onSuccess: ({ missing }) => {
              if (missing.length === 0) {
                panel.showAdded();
              }
            },
          });
        }}
      >
        {reorder.isPending ? messages.adding : messages.action}
      </button>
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
    </div>
  );
}
