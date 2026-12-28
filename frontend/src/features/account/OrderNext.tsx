import { Link } from 'react-router';
import { es } from '../../i18n/es.ts';
import { ReservationNotice } from '../orders/ReservationNotice.tsx';
import type { MyOrderItem } from './myOrdersApi.ts';
import { ReorderNotice, useReorderAction } from './Reorder.tsx';
import type { CurrentOrder } from './useCurrentOrders.ts';

const messages = es.account.orders;

/** The way to the last order placed in this tab: it opens its page without its token in the account (T-E3-11). */
const LAST_ORDER_PATH = '/checkout/result';

export function PayLink({ number, className }: { number: number; className: string }) {
  return (
    <Link to={LAST_ORDER_PATH} className={className} aria-label={`${messages.pay} · ${es.tracking.title(number)}`}>
      {messages.pay}
    </Link>
  );
}

/** What happened, with "Volver a armar el pedido" at its right on a computer (T-E7-151), then what went to the cart. */
function Rebuild({ number, items, text }: { number: number; items: readonly MyOrderItem[] | undefined; text: string }) {
  const { answer, pending, reorder } = useReorderAction(items ?? []);
  const action = pending ? messages.reorder.adding : messages.rebuild;
  return (
    <>
      <div className="order-next">
        <p className="order-card-note">{text}</p>
        {items !== undefined && (
          <button
            type="button"
            className="btn order-card-pill"
            aria-label={`${action} · ${es.tracking.title(number)}`}
            aria-disabled={pending || undefined}
            onClick={reorder}
          >
            {action}
          </button>
        )}
      </div>
      <ReorderNotice answer={answer} />
    </>
  );
}

/** T-E7-150, T-E7-151: what an order that is not paid says and offers, by its state's action. */
export function OrderNext({
  number,
  current: { state, payable },
  items,
}: {
  number: number;
  current: CurrentOrder;
  items: readonly MyOrderItem[] | undefined;
}) {
  if (payable !== null) {
    return (
      <div className="order-next">
        <div>
          <ReservationNotice {...payable} className="order-card-reservation" />
          <p className="order-card-note">{state.explanation}</p>
        </div>
        <PayLink number={number} className="btn order-card-pill" />
      </div>
    );
  }
  if (state.action === 'rebuild') {
    return <Rebuild number={number} items={items} text={state.explanation} />;
  }
  return <p className="order-card-note">{state.explanation}</p>;
}
