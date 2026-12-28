import { es } from '../../i18n/es.ts';
import type { OrderStatus } from './orderTrackingApi.ts';

const { statuses } = es.tracking;
const messages = es.account.orders;

/**
 * What is known of the reservation of an order awaiting payment: `on`, `over`, or `unknown` where the page has no way
 * to its payment (the account's API does not carry it).
 */
export type ReservationState = 'unknown' | 'on' | 'over';

/** The next thing the customer can do with the order. */
export type OrderAction = 'pay' | 'payFromEmail' | 'rebuild' | 'track' | 'reorder' | null;

/** Where "Mis pedidos" puts it. */
export type OrderGroup = 'ongoing' | 'delivered' | 'expired' | 'cancelled';

export interface OrderState {
  label: string;
  /** The badge's color: awaiting, on its way, settled or closed. */
  tone: 'pending' | 'moving' | 'done' | 'closed';
  /** One sentence of what it means for the customer. */
  explanation: string;
  action: OrderAction;
  group: OrderGroup;
}

const SETTLED: Record<Exclude<OrderStatus, 'AWAITING_PAYMENT'>, OrderState> = {
  PAID: { label: statuses.PAID, tone: 'done', explanation: messages.now.PAID, action: null, group: 'ongoing' },
  PREPARING: {
    label: statuses.PREPARING,
    tone: 'moving',
    explanation: messages.now.PREPARING,
    action: null,
    group: 'ongoing',
  },
  SHIPPED: {
    label: statuses.SHIPPED,
    tone: 'moving',
    explanation: messages.now.SHIPPED,
    action: 'track',
    group: 'ongoing',
  },
  DELIVERED: {
    label: statuses.DELIVERED,
    tone: 'done',
    explanation: messages.now.DELIVERED,
    action: 'reorder',
    group: 'delivered',
  },
  CANCELLED: {
    label: statuses.CANCELLED,
    tone: 'closed',
    explanation: messages.cancelledNote,
    action: 'reorder',
    group: 'cancelled',
  },
  // The server expires the order and releases its stock in one step (UC-16).
  EXPIRED: {
    label: statuses.EXPIRED,
    tone: 'closed',
    explanation: messages.expiredNote,
    action: 'rebuild',
    group: 'expired',
  },
};

const AWAITING: Record<ReservationState, OrderState> = {
  unknown: {
    label: statuses.AWAITING_PAYMENT,
    tone: 'pending',
    explanation: messages.payFromEmail,
    action: 'payFromEmail',
    group: 'ongoing',
  },
  on: {
    label: statuses.AWAITING_PAYMENT,
    tone: 'pending',
    explanation: messages.payInTime,
    action: 'pay',
    group: 'ongoing',
  },
  // The time is up, but the server has not expired the order yet (up to a minute), so its stock is not back.
  over: { ...SETTLED.EXPIRED, explanation: messages.overdueNote },
};

/**
 * T-E7-151: the one place that says what an order's state is called, how it looks, what it means and what comes next.
 * Every page of the store that shows an order asks here, so none can say two different things of it.
 */
export function orderState(status: OrderStatus, reservation: ReservationState = 'unknown'): OrderState {
  return status === 'AWAITING_PAYMENT' ? AWAITING[reservation] : SETTLED[status];
}
