import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  acknowledgePrices,
  addToCart,
  applyCoupon,
  changeQuantity,
  fetchCart,
  removeCoupon,
  removeItem,
  type Cart,
} from './cartApi.ts';
import { CART_KEY } from './cartKey.ts';
import { useCartPanel } from './CartPanelContext.tsx';
import { announceCartChange } from './otherTabs.ts';

export { CART_KEY } from './cartKey.ts';

/** The cart a change answered with: shown here, and read again by the browser's other tabs (T-E2-14). */
export function showChangedCart(queryClient: QueryClient, cart: Cart): void {
  queryClient.setQueryData(CART_KEY, cart);
  announceCartChange();
}

/** The visitor's cart as the server prices it (UC-08, UC-09). */
export function useCart() {
  return useQuery({ queryKey: CART_KEY, queryFn: ({ signal }) => fetchCart(signal) });
}

/**
 * UC-08: adds units of a variant; on success the answer is the new cart and the panel shows it (E7 motion: the panel
 * waits for the add button's tick).
 */
export function useAddToCart() {
  const queryClient = useQueryClient();
  const panel = useCartPanel();
  return useMutation({
    mutationFn: ({ variantId, quantity }: { variantId: string; quantity: number }) =>
      addToCart(variantId, quantity),
    onSuccess: (answer, { variantId }) => {
      if (answer.status === 'added') {
        showChangedCart(queryClient, answer.cart);
        panel.showAdded(variantId);
      }
    },
  });
}

/**
 * T-E7-93: puts back an item just removed, the same variant and quantity, through UC-08's add (the server prices it
 * and checks the stock again). Unlike an add from the product page, it opens nothing and shows no "Agregado".
 */
export function useRestoreItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ variantId, quantity }: { variantId: string; quantity: number }) => addToCart(variantId, quantity),
    onSuccess: (answer) => {
      if (answer.status === 'added') {
        showChangedCart(queryClient, answer.cart);
      }
    },
  });
}

/** A new quantity for an item (0 removes it), or null to remove it with DELETE. */
export type ItemChange = { quantity: number } | null;

/** The key of every item change: while one is on its way, the cart's totals are not final (T-E7-90). */
export const CART_CHANGE_KEY = ['cart', 'change'] as const;

/**
 * UC-09: changes or removes one item. The answer is the new cart; when the stock or the cart changed elsewhere the
 * cart is read again, so the panel shows the current state. T-E7-90: the changes of one item share a scope, so they
 * reach the server one after the other, in the order they were pressed, and a later answer never comes before an
 * earlier one.
 */
export function useChangeItem(itemId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: [...CART_CHANGE_KEY, itemId],
    scope: { id: `cart-item-${itemId}` },
    mutationFn: (change: ItemChange) =>
      change === null ? removeItem(itemId) : changeQuantity(itemId, change.quantity),
    onSuccess: (answer) => {
      if (answer.status === 'changed') {
        showChangedCart(queryClient, answer.cart);
      } else {
        void queryClient.invalidateQueries({ queryKey: CART_KEY });
      }
    },
  });
}

/** UC-09: the customer saw the changed prices; the answer is the cart without the announcements. */
export function useAcknowledgePrices() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: acknowledgePrices,
    onSuccess: (cart) => {
      showChangedCart(queryClient, cart);
    },
  });
}

/** UC-10: applies a code, replacing any coupon; a cart emptied elsewhere is read again. */
export function useApplyCoupon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: applyCoupon,
    onSuccess: (answer) => {
      if (answer.status === 'applied') {
        showChangedCart(queryClient, answer.cart);
      } else if (answer.status === 'emptyCart') {
        void queryClient.invalidateQueries({ queryKey: CART_KEY });
      }
    },
  });
}

/** UC-10: removes the applied coupon; the answer is the cart without it. */
export function useRemoveCoupon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: removeCoupon,
    onSuccess: (cart) => {
      showChangedCart(queryClient, cart);
    },
  });
}
