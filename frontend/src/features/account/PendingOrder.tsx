import { Link } from 'react-router';
import { es } from '../../i18n/es.ts';
import { ReservationNotice } from '../orders/ReservationNotice.tsx';
import type { MyOrderItem } from './myOrdersApi.ts';
import { ReorderNotice, useReorderAction } from './Reorder.tsx';
import type { PendingPayment } from './usePendingPayment.ts';

const messages = es.account.orders;

/** The way to the last order placed in this tab: it opens its page without its token in the account (T-E3-11). */
const LAST_ORDER_PATH = '/checkout/result';

function RebuildButton({ number, items }: { number: number; items: readonly MyOrderItem[] }) {
  const { answer, pending, reorder } = useReorderAction(items);
  const text = pending ? messages.reorder.adding : messages.rebuild;
  return (
    <>
      <button
        type="button"
        className="btn btn-secondary order-card-pill"
        aria-label={`${text} · ${es.tracking.title(number)}`}
        aria-disabled={pending || undefined}
        onClick={reorder}
      >
        {text}
      </button>
      <ReorderNotice answer={answer} />
    </>
  );
}

/** T-E7-150: the reservation is over: it says so, and its items can go to the cart again once they are read. */
export function ReservationOver({ number, items }: { number: number; items: readonly MyOrderItem[] | undefined }) {
  return (
    <>
      <p className="order-card-note">{messages.expiredNote}</p>
      {items !== undefined && <RebuildButton number={number} items={items} />}
    </>
  );
}

/** T-E7-150: an order awaiting payment: the time left and "Completar pago", or why it cannot be paid from here. */
export function PendingOrder({
  number,
  items,
  payment,
}: {
  number: number;
  items: readonly MyOrderItem[] | undefined;
  payment: PendingPayment;
}) {
  switch (payment.state) {
    case 'unknown':
      return <p className="order-card-note">{messages.payFromEmail}</p>;
    case 'over':
      return <ReservationOver number={number} items={items} />;
    case 'payable':
      return (
        <>
          <ReservationNotice token={payment.token} expiresAt={payment.expiresAt} className="order-card-reservation" />
          <Link to={LAST_ORDER_PATH} className="btn order-card-pill" aria-label={`${messages.pay} · ${es.tracking.title(number)}`}>
            {messages.pay}
          </Link>
        </>
      );
  }
}
