import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { keptTrackingToken } from '../checkout/trackingTokenStore.ts';
import { orderState, type OrderState } from '../orders/orderState.ts';
import type { OrderStatus } from '../orders/orderTrackingApi.ts';
import { useTrackedOrder } from '../orders/useTrackedOrder.ts';
import { MY_ORDERS_KEY } from './myOrdersApi.ts';

interface Order {
  number: number;
  status: OrderStatus;
}

/** An order as every part of a page shows it. */
export interface CurrentOrder {
  status: OrderStatus;
  state: OrderState;
  /** Until when it can be paid from here; null when it cannot. */
  payable: { token: string; expiresAt: Date } | null;
}

/**
 * T-E7-150, T-E7-151: the state of the account's orders. The account's API carries neither the reservation nor a way
 * to pay, but the tab that placed an order keeps the way to it (T-E3-06), and that order's own answer (UC-14) says
 * both, and is newer than the list. It is asked only while such an order awaits payment, and never without `ask`,
 * which only uses what is already known.
 */
export function useCurrentOrders(orders: readonly Order[] | undefined, ask = true): (order: Order) => CurrentOrder {
  const queryClient = useQueryClient();
  const token = orders?.some(({ status }) => status === 'AWAITING_PAYMENT') === true ? keptTrackingToken() : null;
  const answer = useTrackedOrder(token ?? '', false, ask && token !== null).data;
  const tracked = token !== null && answer?.status === 'found' ? answer.order : undefined;

  // Paid, cancelled or expired since the list was read: the list is read again.
  const moved =
    tracked !== undefined &&
    orders?.some(({ number, status }) => number === tracked.number && status !== tracked.status) === true;
  useEffect(() => {
    if (moved) {
      void queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY });
    }
  }, [moved, queryClient]);

  return ({ number, status }) => {
    if (token === null || tracked?.number !== number || status !== 'AWAITING_PAYMENT') {
      return { status, state: orderState(status), payable: null };
    }
    return {
      status: tracked.status,
      state: orderState(tracked.status, tracked.canRetryPayment ? 'on' : 'over'),
      payable: tracked.canRetryPayment ? { token, expiresAt: tracked.reservationExpiresAt } : null,
    };
  };
}
