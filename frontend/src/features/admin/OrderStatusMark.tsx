import { cn } from '../../components/ui/cn.ts';
import { es } from '../../i18n/es.ts';
import type { OrderStatus } from './ordersApi.ts';

/** Each status's dot: hollow while it waits for its payment, a ring for what ended without a sale, filled for the rest. */
const DOT: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: 'border-2 border-warning bg-transparent',
  PAID: 'bg-primary',
  PREPARING: 'bg-warning',
  SHIPPED: 'bg-info',
  DELIVERED: 'bg-success',
  EXPIRED: 'border-2 border-input bg-transparent',
  CANCELLED: 'bg-destructive',
};

/** An order's status as a dot and its name (T-E8-46): the name says it, the dot helps to scan. */
export function OrderStatusMark({ status, className }: { status: OrderStatus; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap', className)}>
      <span aria-hidden="true" className={cn('inline-block size-2.5 shrink-0 rounded-full', DOT[status])} />
      {es.tracking.statuses[status]}
    </span>
  );
}
