import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { fetchMyOrder, MY_ORDERS_KEY, myOrderKey, type MyOrderSummary } from './myOrdersApi.ts';

/** A card reads its order a little before it is on screen. */
const AHEAD = '200px';

/**
 * T-E7-127: what the list of orders does not carry (its items with their photos and the tracking number), read from
 * the order's own detail, which only answers to its customer (UC-22), once the card is about to be seen. The detail
 * page shares the query, so opening it is immediate. Without an answer the card stays as it is. When it says another
 * status than the list, the list is read again: the card shows only the list's (T-E7-151).
 */
export function useOrderDetail({ id, status }: MyOrderSummary) {
  const queryClient = useQueryClient();
  const card = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || card.current === null) {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSeen(true);
        }
      },
      { rootMargin: AHEAD },
    );
    observer.observe(card.current);
    return () => {
      observer.disconnect();
    };
  }, [seen]);
  const detail = useQuery({
    queryKey: myOrderKey(id),
    queryFn: ({ signal }) => fetchMyOrder(id, signal),
    enabled: seen,
    staleTime: 60_000,
  });
  const order = detail.data?.status === 'found' ? detail.data.order : undefined;
  const moved = order !== undefined && order.status !== status;
  useEffect(() => {
    if (moved) {
      void queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY });
    }
  }, [moved, queryClient]);
  return {
    card,
    order,
    failed: detail.isError || (detail.data !== undefined && detail.data.status !== 'found'),
  };
}
