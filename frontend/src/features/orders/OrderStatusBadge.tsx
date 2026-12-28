import type { OrderState } from './orderState.ts';
import './orderStatusBadge.css';

/** An order's state as a pill with its dot (T-E7-151): the same in the summary, the list, the detail and /pedido. */
export function OrderStatusBadge({ state }: { state: OrderState }) {
  return (
    <span className="order-badge" data-tone={state.tone}>
      {state.label}
    </span>
  );
}
