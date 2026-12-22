import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { CART_KEY } from './cartKey.ts';

/** A random mark, new with each change of the cart: it says that the cart changed, never what it holds. */
const KEY = 'pp-cart-changed';

/** The mark this tab already knows: its own changes, and those of other tabs it read the cart again for. */
let known: string | null = null;

function mark(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** T-E2-14: the server changed this browser's cart, so its other tabs read it again. */
export function announceCartChange(): void {
  const next = crypto.randomUUID();
  known = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Storage blocked: the other tabs read the cart again when they are reloaded, as before.
  }
}

/**
 * T-E2-14: reads the cart again when another tab changed it: at once in a tab that is awake, or as soon as it shows
 * again when the phone had put it to sleep and it missed the event.
 */
export function useCartOfOtherTabs(): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    known = mark();
    const check = () => {
      const current = mark();
      if (current !== null && current !== known) {
        known = current;
        void queryClient.invalidateQueries({ queryKey: CART_KEY, exact: true });
      }
    };
    window.addEventListener('storage', check);
    window.addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.removeEventListener('storage', check);
      window.removeEventListener('pageshow', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [queryClient]);
}
