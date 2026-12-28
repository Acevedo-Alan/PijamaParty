import { es } from '../../i18n/es.ts';
import { formatDate } from '../../i18n/formatDate.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { displayProductName } from '../catalog/displayText.ts';
import { sizeText } from '../catalog/sizeText.ts';
import { isPaid } from '../orders/OrderConfirmation.tsx';
import { OrderStatusBadge } from '../orders/OrderStatusBadge.tsx';
import type { OrderState } from '../orders/orderState.ts';
import { ORDERS_PATH } from './AccountLink.tsx';
import { Group } from './Group.tsx';
import { CORREO_TRACKING_URL, type MyOrderItem, type MyOrderSummary } from './myOrdersApi.ts';
import { OrderNext } from './OrderNext.tsx';
import { Timeline } from './OrderTimeline.tsx';
import { ReorderNotice, useReorderAction } from './Reorder.tsx';
import { TrackingNumber } from './TrackingNumber.tsx';
import type { CurrentOrder } from './useCurrentOrders.ts';
import { useOrderDetail } from './useOrderDetail.ts';

const messages = es.account.orders;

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
function Header({ order, state, items }: { order: MyOrderSummary; state: OrderState; items: MyOrderItem[] | undefined }) {
  const garments = items?.reduce((count, { quantity }) => count + quantity, 0);
  return (
    <div className="order-card-header">
      <h2 className="order-card-number">{es.tracking.title(order.number)}</h2>
      <p className="order-card-total">{formatMoney(order.totalCents)}</p>
      <p className="order-card-status">
        <OrderStatusBadge state={state} />
        <span>
          {formatDate(order.createdAt)}
          {garments !== undefined && ` · ${messages.garments(garments)}`}
        </span>
      </p>
    </div>
  );
}

function detailPath(order: MyOrderSummary): string {
  return `${ORDERS_PATH}/${order.id}`;
}

/**
 * T-E7-147, T-E7-151: the last row of a delivered or cancelled order's card: "Ver detalle" and, quieter, "Volver a pedir" (T-E7-143), which
 * needs the items of the detail; without them only the link shows.
 */
function ReorderActions({ order, items }: { order: MyOrderSummary; items: MyOrderItem[] }) {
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
  current: CurrentOrder;
  /** The products' name, size and quantity beside their photos (T-E7-150). */
  named?: boolean;
}

/**
 * An order as "Mis pedidos" and the summary show it (T-E7-64), everything said by its one state (T-E7-151). A closed
 * one is quieter (T-E7-147).
 */
export function MyOrderCard({ order, current, named = false }: CardProps) {
  const { status, state } = current;
  const { card, order: detail, failed } = useOrderDetail(order);
  const number = detail?.shipmentTrackingNumber ?? null;
  return (
    <article className={state.tone === 'closed' ? 'order-card is-closed' : 'order-card'} ref={card}>
      <Group.Card>
        <div className="group-row order-card-body">
          <Header order={order} state={state} items={detail?.items} />
          {!failed && (named ? <Products items={detail?.items} /> : <Photos items={detail?.items} />)}
          {isPaid(status) && <Timeline status={status} />}
          <OrderNext number={order.number} current={current} items={detail?.items} />
        </div>
        {/* While it travels: the number to copy into Correo's page, whose address does not take it. Its row is there
            before the number, so nothing moves when it arrives. */}
        {state.action === 'track' && (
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
        {state.action === 'reorder' && detail !== undefined ? (
          <ReorderActions order={order} items={detail.items} />
        ) : (
          <DetailLink order={order} />
        )}
      </Group.Card>
    </article>
  );
}
