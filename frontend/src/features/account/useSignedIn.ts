import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { announceCartChange } from '../cart/otherTabs.ts';
import { CART_KEY } from '../cart/useCart.ts';
import type { Customer } from './accountApi.ts';
import { CUSTOMER_KEY } from './useCustomer.ts';
import { useWelcome } from './welcome.tsx';

/** What the store does once a customer signed in with its password (UC-19): the header, the cart, the page and the greeting. */
export function useSignedIn() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { greet } = useWelcome();
  return (customer: Customer, path: string) => {
    queryClient.setQueryData(CUSTOMER_KEY, customer);
    // Signed in, the header shows the account's cart, which the guest cart joined (T-E4-04).
    void queryClient.invalidateQueries({ queryKey: CART_KEY });
    announceCartChange();
    void navigate(path, { replace: true });
    // T-E7-72: so the customer sees it got in, under the header of the page it goes back to.
    greet(customer.name);
  };
}
