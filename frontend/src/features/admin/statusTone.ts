import type { StatusTone } from '../../components/ui/StatusBadge.tsx';
import type { OrderStatus, PaymentStatus } from './ordersApi.ts';
import type { StockLevel } from './stockView.ts';

/** T-E8-50: the tone of every state of the back office, in one place. */
export const ORDER_TONE: Record<OrderStatus, StatusTone> = {
  AWAITING_PAYMENT: 'wait',
  PAID: 'good',
  PREPARING: 'wait',
  SHIPPED: 'good',
  DELIVERED: 'good',
  EXPIRED: 'off',
  CANCELLED: 'off',
};

/** T-E3-40: what the provider said of a payment. */
export const PAYMENT_TONE: Record<PaymentStatus, StatusTone> = {
  APPROVED: 'good',
  PENDING: 'wait',
  REJECTED: 'bad',
  CHARGED_BACK: 'bad',
  PARTIALLY_REFUNDED: 'off',
  REFUNDED: 'off',
  OTHER: 'off',
};

export const REVIEW_TONE = { PENDING: 'wait', APPROVED: 'good', REJECTED: 'off' } as const satisfies Record<string, StatusTone>;

export const WITHDRAWAL_TONE = { RECEIVED: 'wait', RESOLVED: 'good' } as const satisfies Record<string, StatusTone>;

export const STOCK_TONE: Record<StockLevel, StatusTone> = { OUT: 'bad', LOW: 'wait', OK: 'good' };

/** Published or hidden, active or not. */
export function shownTone(shown: boolean): StatusTone {
  return shown ? 'good' : 'off';
}

/** What ended without a sale steps back in a list. */
export function isClosed(status: OrderStatus): boolean {
  return ORDER_TONE[status] === 'off';
}
