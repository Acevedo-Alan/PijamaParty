import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { keptTrackingToken } from '../checkout/trackingTokenStore.ts';
import type { OrderStatus } from '../orders/orderTrackingApi.ts';
import { useTrackedOrder } from '../orders/useTrackedOrder.ts';
import { MY_ORDERS_KEY } from './myOrdersApi.ts';

/**
 * Whether an order awaiting payment can be paid from the account (T-E7-150):
 * - `unknown`: this tab did not place it, so there is no way to its payment page: the email has it (UC-22).
 * - `payable`: its stock is still reserved, until `expiresAt`.
 * - `over`: the server says its reservation ended.
 */
export type PendingPayment =
  | { state: 'unknown' }
  | { state: 'payable'; token: string; expiresAt: Date }
  | { state: 'over' };

const UNKNOWN: PendingPayment = { state: 'unknown' };

/**
 * The account's API does not carry the reservation, nor a way to pay. The tab that placed the order keeps the way to it
 * (T-E3-06), and that order's own answer (UC-14) says until when it is reserved. Without that, nothing is asked.
 */
export function usePendingPayment(order: { number: number; status: OrderStatus } | undefined): PendingPayment {
  const queryClient = useQueryClient();
  const awaiting = order?.status === 'AWAITING_PAYMENT';
  const token = awaiting ? keptTrackingToken() : null;
  const answer = useTrackedOrder(token ?? '', false, token !== null).data;
  const tracked = token !== null && answer?.status === 'found' && answer.order.number === order?.number ? answer.order : undefined;
  // Paid, cancelled or expired since the list was read: the list is read again.
  const moved = tracked !== undefined && tracked.status !== 'AWAITING_PAYMENT';
  useEffect(() => {
    if (moved) {
      void queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY });
    }
  }, [moved, queryClient]);

  if (token === null || tracked === undefined || moved) {
    return UNKNOWN;
  }
  return tracked.canRetryPayment
    ? { state: 'payable', token, expiresAt: tracked.reservationExpiresAt }
    : { state: 'over' };
}
