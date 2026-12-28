import { useQuery } from '@tanstack/react-query';
import { fetchMyOrders, MY_ORDERS_KEY } from './myOrdersApi.ts';
import { useCustomer } from './useCustomer.ts';

/** Whether the signed-in customer has that order among its latest ones; false until known, and for a guest (T-E7-149). */
export function useIsMyOrder(number: number, enabled: boolean): boolean {
  const customer = useCustomer();
  const signedIn = customer !== undefined && customer !== null;
  const orders = useQuery({
    queryKey: [...MY_ORDERS_KEY, 'latest'] as const,
    queryFn: ({ signal }) => fetchMyOrders(0, signal),
    enabled: enabled && signedIn,
  });
  return signedIn && orders.data?.orders.some((order) => order.number === number) === true;
}
