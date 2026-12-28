import type { ReactNode } from 'react';
import { es } from '../../i18n/es.ts';
import { formatDate } from '../../i18n/formatDate.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { displayProductName } from '../catalog/displayText.ts';
import { sizeText } from '../catalog/sizeText.ts';
import { isPaid, PAID_STEPS, type PaidStatus } from '../orders/OrderConfirmation.tsx';
import type { OrderStatus } from '../orders/orderTrackingApi.ts';
import { accountIcons } from './accountIcons.tsx';
import { ORDERS_PATH } from './AccountLink.tsx';
import { Group } from './Group.tsx';
import { CORREO_TRACKING_URL, type MyOrderItem, type MyOrderSummary } from './myOrdersApi.ts';
import { PendingOrder, ReservationOver } from './PendingOrder.tsx';
import { ReorderNotice, useReorderAction } from './Reorder.tsx';
import { TrackingNumber } from './TrackingNumber.tsx';
import { useOrderDetail } from './useOrderDetail.ts';
import { usePendingPayment } from './usePendingPayment.ts';

const messages = es.account.orders;

/** The dot before a status: rose on its way, green delivered, peach awaiting payment, grey closed (T-E7-64). */
function StatusDot({ status }: { status: OrderStatus }) {
  return <span className={`order-dot order-dot-${status.toLowerCase()}`} aria-hidden="true" />;
}

/** The status as a badge (T-E7-127), with its dot. */
export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className="order-badge" data-status={status}>
      <StatusDot status={status} />
      {es.tracking.statuses[status]}
    </span>
  );
}

/** How many photos a card shows; the last place says how many more there are. */
const PHOTOS_SHOWN = 4;
const PHOTO_SIZE = 56;

/** Of the last order: this many photos, then how many more, beside its first product (T-E7-150). */
const LAST_ORDER_PHOTOS = 3;

function firstPhotos(items: MyOrderItem[]): MyOrderItem[] {
  return items.length > PHOTOS_SHOWN ? items.slice(0, PHOTOS_SHOWN - 1) : items;
}

/** The photos of the order's products, or empty places of the same size until they arrive (T-E7-127). */
function Photos({ items, pick = firstPhotos }: { items: MyOrderItem[] | undefined; pick?: typeof firstPhotos }) {
  if (items === undefined) {
    return <div className="order-photos" aria-hidden="true"><span className="order-photo" /></div>;
  }
  const shown = pick(items);
  const more = items.length - shown.length;
  return (
    <ul className="order-photos" aria-label={messages.photos}>
      {shown.map((item) => (
        <li key={item.sku} className="order-photo">
          {item.image === null ? (
            <span className="visually-hidden">{item.productName}</span>
          ) : (
            <img
              src={item.image.src}
              srcSet={item.image.srcSet}
              sizes={`${String(PHOTO_SIZE)}px`}
              width={PHOTO_SIZE}
              height={PHOTO_SIZE}
              alt={es.cart.photoAlt(item.productName, item.color)}
              loading="lazy"
              decoding="async"
            />
          )}
        </li>
      ))}
      {more > 0 && (
        <li className="order-photo order-photo-more">
          <span aria-hidden="true">+{more}</span>
          <span className="visually-hidden">{messages.morePhotos(more)}</span>
        </li>
      )}
    </ul>
  );
}

/** T-E7-150: the last order's photos beside its first product, its size and how many; then how many more products. */
function Products({ items }: { items: MyOrderItem[] | undefined }) {
  const first = items?.[0];
  return (
    <div className="order-products">
      <Photos items={items} pick={(all) => all.slice(0, LAST_ORDER_PHOTOS)} />
      <div className="order-products-text">
        {items !== undefined && first !== undefined && (
          <>
            <p className="order-products-name">{displayProductName(first.productName)}</p>
            <p>{`${sizeText(first.size)} · ${es.checkout.itemQuantity(first.quantity)}`}</p>
            {items.length > 1 && <p>{messages.moreProducts(items.length - 1)}</p>}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * "Pedido #1003" and its total, then the status, the date and, once the detail is read, how many garments it has:
 * "Enviado", "10/11/2026 · 3 prendas" (T-E7-147).
 */
function Header({ order, items }: { order: MyOrderSummary; items: MyOrderItem[] | undefined }) {
  const garments = items?.reduce((count, { quantity }) => count + quantity, 0);
  return (
    <div className="order-card-header">
      <h2 className="order-card-number">{es.tracking.title(order.number)}</h2>
      <p className="order-card-total">{formatMoney(order.totalCents)}</p>
      <p className="order-card-status">
        <StatusBadge status={order.status} />
        <span>
          {formatDate(order.createdAt)}
          {garments !== undefined && ` · ${messages.garments(garments)}`}
        </span>
      </p>
    </div>
  );
}

/** Which of the four steps a paid order is at, from 1. */
function stepOf(status: PaidStatus): number {
  return PAID_STEPS.indexOf(status) + 1;
}

/**
 * The timeline of a paid order (T-E7-64, T-E7-127): its four steps, the reached ones filled, in rose on the way and
 * green once delivered, then what happens now (T-E7-147), in the
 * store's voice; the steps, as text, say the real status (T-E7-150). A step has its check once it is done: all the reached ones but "Preparando" while it lasts.
 */
function Progress({ status }: { status: PaidStatus }) {
  const step = stepOf(status);
  const delivered = status === 'DELIVERED';
  return (
    <div className={delivered ? 'order-progress is-delivered' : 'order-progress'}>
      <ol className="order-timeline" aria-label={es.tracking.paid.progress}>
        {PAID_STEPS.map((each, index) => (
          <li
            key={each}
            className={index < step ? 'is-reached' : undefined}
            aria-current={index === step - 1 ? 'step' : undefined}
          >
            <span className="order-timeline-mark" aria-hidden="true">
              {index < step - 1 || (index === step - 1 && status !== 'PREPARING') ? accountIcons.check : null}
            </span>
            {messages.steps[each]}
            {index < step - 1 && <span className="visually-hidden"> ({messages.stepDone})</span>}
          </li>
        ))}
      </ol>
      <p className="order-progress-caption">{messages.now[status]}</p>
    </div>
  );
}

function detailPath(order: MyOrderSummary): string {
  return `${ORDERS_PATH}/${order.id}`;
}

/**
 * T-E7-147: the last row of a closed order's card: "Ver detalle" and, quieter, "Volver a pedir" (T-E7-143), which
 * needs the items of the detail; without them only the link shows.
 */
function ClosedActions({ order, items }: { order: MyOrderSummary; items: MyOrderItem[] }) {
  const { answer, pending, reorder } = useReorderAction(items);
  const name = es.tracking.title(order.number);
  return (
    <>
      <div className="order-card-actions">
        <DetailLink order={order} />
        <button
          type="button"
          className="group-row group-action order-card-reorder"
          aria-label={`${pending ? messages.reorder.adding : messages.reorder.short} · ${name}`}
          aria-disabled={pending || undefined}
          onClick={reorder}
        >
          {pending ? messages.reorder.adding : messages.reorder.short}
        </button>
      </div>
      <ReorderNotice answer={answer} />
    </>
  );
}

function DetailLink({ order }: { order: MyOrderSummary }) {
  return (
    <Group.ActionLink
      to={detailPath(order)}
      icon="parcel"
      aria-label={`${messages.viewDetail} · ${es.tracking.title(order.number)}`}
    >
      {messages.viewDetail}
    </Group.ActionLink>
  );
}

interface CardProps {
  order: MyOrderSummary;
  closed?: boolean;
  /** "Volver a pedir" beside "Ver detalle". */
  reorder?: boolean;
  /** The products' name, size and quantity beside their photos (T-E7-150). */
  named?: boolean;
  /** What its family of status shows, given the items once they are read. */
  children?: (items: MyOrderItem[] | undefined) => ReactNode;
}

function Card({ order, closed = false, reorder = false, named = false, children }: CardProps) {
  const { card, order: detail, failed } = useOrderDetail(order.id);
  const number = detail?.shipmentTrackingNumber ?? null;
  return (
    <article className={closed ? 'order-card is-closed' : 'order-card'} ref={card}>
      <Group.Card>
        <div className="group-row order-card-body">
          <Header order={order} items={detail?.items} />
          {!failed && (named ? <Products items={detail?.items} /> : <Photos items={detail?.items} />)}
          {children?.(detail?.items)}
        </div>
        {/* While it travels: the number to copy into Correo's page, whose address does not take it. Its row is there
            before the number, so nothing moves when it arrives. */}
        {order.status === 'SHIPPED' && (
          <>
            {(detail === undefined ? !failed : number !== null) && (
              <Group.Field label={messages.trackingNumber}>
                {number === null ? '…' : <TrackingNumber number={number} />}
              </Group.Field>
            )}
            <Group.ActionLink
              to={CORREO_TRACKING_URL}
              target="_blank"
              rel="noopener noreferrer"
              icon="external"
              aria-label={`${messages.trackAtCorreo} · ${es.tracking.title(order.number)}`}
            >
              {messages.trackAtCorreo}
            </Group.ActionLink>
          </>
        )}
        {reorder && detail !== undefined ? <ClosedActions order={order} items={detail.items} /> : <DetailLink order={order} />}
      </Group.Card>
    </article>
  );
}

type FamilyProps = Pick<CardProps, 'order' | 'named'>;

/** Paid, in preparation, shipped or delivered: with its bar. */
function PaidOrderCard({ status, ...card }: FamilyProps & { status: PaidStatus }) {
  return <Card {...card}>{() => <Progress status={status} />}</Card>;
}

/** Awaiting payment: no bar; "Completar pago" where there is a way to it, or the email's link (UC-22, T-E7-150). */
function PendingOrderCard(card: FamilyProps) {
  const payment = usePendingPayment(card.order);
  return (
    <Card {...card}>{(items) => <PendingOrder number={card.order.number} items={items} payment={payment} />}</Card>
  );
}

/** Not paid in time: quieter (T-E7-147), and its items can be ordered again (T-E7-150). */
function ExpiredOrderCard(card: FamilyProps) {
  return (
    <Card {...card} closed>
      {(items) => <ReservationOver number={card.order.number} items={items} />}
    </Card>
  );
}

/** Cancelled: no timeline, only what happened, in a quieter card (T-E7-147). */
function CancelledOrderCard(card: FamilyProps) {
  return (
    <Card {...card} closed reorder>
      {() => <p className="order-card-note">{messages.cancelledNote}</p>}
    </Card>
  );
}

/** The card of the order's family of status. */
export function MyOrderCard(card: FamilyProps) {
  const { status } = card.order;
  if (isPaid(status)) {
    return <PaidOrderCard {...card} status={status} />;
  }
  switch (status) {
    case 'AWAITING_PAYMENT':
      return <PendingOrderCard {...card} />;
    case 'EXPIRED':
      return <ExpiredOrderCard {...card} />;
    default:
      return <CancelledOrderCard {...card} />;
  }
}

/** "Tu último pedido" of the summary: the same card, its products named (T-E7-150). */
export function LastOrderCard({ order }: { order: MyOrderSummary }) {
  return <MyOrderCard order={order} named />;
}

export const OrderCard = { Header, Progress, StatusBadge, StatusDot };
