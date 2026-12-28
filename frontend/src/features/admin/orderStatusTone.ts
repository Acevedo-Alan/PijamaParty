import type { VariantProps } from 'class-variance-authority';
import type { badgeVariants } from '../../components/ui/Badge.tsx';
import type { OrderStatus } from './ordersApi.ts';

/** A status's tone: what waits on the store stands out, what is done or closed is quiet. */
export const ORDER_STATUS_TONE: Record<OrderStatus, VariantProps<typeof badgeVariants>['tone']> = {
  AWAITING_PAYMENT: 'neutral',
  PAID: 'accent',
  PREPARING: 'warning',
  SHIPPED: 'info',
  DELIVERED: 'success',
  CANCELLED: 'danger',
  EXPIRED: 'neutral',
};
