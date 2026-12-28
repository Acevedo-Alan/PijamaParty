import { Link } from 'react-router';
import { BlurredImage } from '../../components/BlurredImage.tsx';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import type { ListingImage } from '../catalog/catalogApi.ts';
import { displayColor, displayProductName } from '../catalog/displayText.ts';
import { sizeText } from '../catalog/sizeText.ts';
import './orders.css';

export interface OrderItemLine {
  sku: string;
  productName: string;
  size: string;
  color: string;
  quantity: number;
  lineTotalCents: number;
  /** The photo, or null for the placeholder. */
  image: ListingImage | null;
  /** The product's page, when it is known; the name links to it. */
  href?: string;
}

/** An order's items (UC-22): names and sizes read as in the catalog, whatever case they were stored in (T-E7-151). */
export function OrderItems({ items }: { items: readonly OrderItemLine[] }) {
  return (
    <ul className="tracking-items">
      {items.map((item) => {
        const name = displayProductName(item.productName);
        return (
          <li key={item.sku} className="with-photo">
            {item.image === null ? (
              <div className="ph tracking-item-photo" aria-hidden="true" />
            ) : (
              <BlurredImage
                className="tracking-item-photo"
                src={item.image.src}
                srcSet={item.image.srcSet}
                sizes="56px"
                alt={es.cart.photoAlt(name, displayColor(item.color))}
                {...(item.image.placeholder === undefined ? {} : { placeholder: item.image.placeholder })}
              />
            )}
            <span className="tracking-item-name">
              {item.href === undefined ? name : <Link to={item.href}>{name}</Link>}
            </span>
            <span className="tracking-item-detail">
              {`${es.checkout.itemDetail(displayColor(item.color), sizeText(item.size))} · ${es.tracking.units(item.quantity)}`}
            </span>
            <span className="tracking-item-amount">{formatMoney(item.lineTotalCents)}</span>
          </li>
        );
      })}
    </ul>
  );
}

interface AmountsProps {
  subtotalCents: number;
  discountCents: number;
  couponCode: string | null;
  shippingCents: number;
  totalCents: number;
}

export function OrderAmounts({ subtotalCents, discountCents, couponCode, shippingCents, totalCents }: AmountsProps) {
  return (
    <dl className="tracking-amounts">
      <div>
        <dt>{es.tracking.subtotal}</dt>
        <dd>{formatMoney(subtotalCents)}</dd>
      </div>
      {discountCents > 0 && (
        <div>
          <dt>{couponCode === null ? es.tracking.discount : es.tracking.discountWith(couponCode)}</dt>
          <dd>−{formatMoney(discountCents)}</dd>
        </div>
      )}
      <div>
        <dt>{es.tracking.shipping}</dt>
        <dd>{shippingCents === 0 ? es.tracking.free : formatMoney(shippingCents)}</dd>
      </div>
      <div className="tracking-total">
        <dt>{es.tracking.total}</dt>
        <dd>{formatMoney(totalCents)}</dd>
      </div>
    </dl>
  );
}
