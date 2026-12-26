import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { fetchMyOrder, myOrderKey } from './myOrdersApi.ts';

/** A card reads its order a little before it is on screen. */
const AHEAD = '200px';

/**
 * T-E7-127: what the list of orders does not carry (its items with their photos and the tracking number), read from
 * the order's own detail, which only answers to its customer (UC-22), once the card is about to be seen. The detail
 * page shares the query, so opening it is immediate. Without an answer the card stays as it is.
 */
export function useOrderDetail(id: string) {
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
  return {
    card,
    order: detail.data?.status === 'found' ? detail.data.order : undefined,
    failed: detail.isError || (detail.data !== undefined && detail.data.status !== 'found'),
  };
}
