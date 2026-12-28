import { useMutation, useQueryClient } from '@tanstack/react-query';
import { trackAddToCart } from '../analytics/cartEvents.ts';
import { addToCart } from '../cart/cartApi.ts';
import { showChangedCart } from '../cart/useCart.ts';
import type { MyOrderItem } from './myOrdersApi.ts';
import { findOrderProduct, type OrderProduct } from './orderProducts.ts';

/** What of an item did not go to the cart: all of it, or the units the stock did not reach. */
export interface MissingItem {
  item: MyOrderItem;
  /** The units that did go; 0 for none. */
  added: number;
  /** The shop has no stock of it (or no longer sells it), or the request failed. */
  reason: 'noStock' | 'failed';
}

/** What of an item went to the cart, at today's price. */
export interface AddedItem {
  item: MyOrderItem;
  quantity: number;
  unitPriceCents: number;
}

export interface ReorderAnswer {
  /** The items that went to the cart, whole or in part. */
  added: AddedItem[];
  missing: MissingItem[];
}

type Found = { item: MyOrderItem; product: OrderProduct | null } | { item: MyOrderItem; failed: true };

async function find(item: MyOrderItem): Promise<Found> {
  try {
    return { item, product: await findOrderProduct(item) };
  } catch {
    return { item, failed: true };
  }
}

/**
 * "Volver a comprar" (T-E7-143, UC-22): each item of the order goes through UC-08's add, at today's price and up to
 * today's stock, one after the other so the cart keeps the order's order. One that cannot go does not stop the others.
 */
export function useReorder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (items: readonly MyOrderItem[]): Promise<ReorderAnswer> => {
      const answer: ReorderAnswer = { added: [], missing: [] };
      for (const found of await Promise.all(items.map(find))) {
        const { item } = found;
        if ('failed' in found) {
          answer.missing.push({ item, added: 0, reason: 'failed' });
          continue;
        }
        const variant = found.product?.variant;
        const quantity = Math.min(item.quantity, variant?.available ?? 0);
        if (variant === undefined || quantity < 1) {
          answer.missing.push({ item, added: 0, reason: 'noStock' });
          continue;
        }
        try {
          const added = await addToCart(variant.id, quantity);
          if (added.status !== 'added') {
            answer.missing.push({ item, added: 0, reason: 'noStock' });
            continue;
          }
          showChangedCart(queryClient, added.cart);
          const unitPriceCents =
            added.cart.items.find((each) => each.variantId === variant.id)?.unitPriceCents ?? variant.priceCents;
          answer.added.push({ item, quantity, unitPriceCents });
          if (quantity < item.quantity) {
            answer.missing.push({ item, added: quantity, reason: 'noStock' });
          }
          // RNF-25: one add_to_cart per successful add, at the server's price.
          trackAddToCart({
            sku: item.sku,
            name: item.productName,
            size: item.size,
            color: item.color,
            unitPriceCents,
            quantity,
          });
        } catch {
          answer.missing.push({ item, added: 0, reason: 'failed' });
        }
      }
      return answer;
    },
  });
}
