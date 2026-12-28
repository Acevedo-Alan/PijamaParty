import { useInfiniteQuery } from '@tanstack/react-query';
import { fetchMyOrders, MY_ORDERS_KEY } from './myOrdersApi.ts';

/** The customer's orders, newest first, a page at a time (UC-22); every place that shows them shares the request. */
export function useMyOrders(enabled = true) {
  return useInfiniteQuery({
    queryKey: MY_ORDERS_KEY,
    queryFn: ({ pageParam, signal }) => fetchMyOrders(pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last?.hasMore === true ? all.length : undefined),
    enabled,
  });
}
