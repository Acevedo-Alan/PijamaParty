import { useId, useState, type ReactNode } from 'react';
import { BlurredImage } from '../../components/BlurredImage.tsx';
import { FloralDivider } from '../../components/FloralDivider.tsx';
import { OrnateCard } from '../../components/OrnateCard.tsx';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import type { ListingImage } from '../catalog/catalogApi.ts';
import './checkout.css';

interface SummarySheetProps {
  title: string;
  totalCents: number;
  /** Beside the title, such as the way back to the cart. */
  action?: ReactNode;
  children: ReactNode;
}

/**
 * The summary of a purchase on the store's ornate sheet, shared by the checkout and the order's page (T-E7-149): the
 * second column on a computer; below 900 px folded under a button with the total (T-E7-132).
 */
export function SummarySheet({ title, totalCents, action, children }: SummarySheetProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <aside className="checkout-summary" aria-label={title}>
      <button
        type="button"
        className="checkout-summary-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span>{open ? es.checkout.hideSummary : es.checkout.showSummary(formatMoney(totalCents))}</span>
        <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9.5l6 6 6-6" />
        </svg>
      </button>
      <div id={panelId} className="checkout-summary-panel" data-open={open ? '' : undefined}>
        <OrnateCard>
          <div className="checkout-summary-head">
            <h2>{title}</h2>
            {action}
          </div>
          <FloralDivider />
          {children}
        </OrnateCard>
      </div>
    </aside>
  );
}

interface SummaryLineProps {
  name: string;
  image: ListingImage | null;
  photoAlt: string;
  /** The color and the size; null when the product is no longer known. */
  detail: string | null;
  quantity: number;
  amountCents: number;
}

/** A product of the summary: its photo, its picks and, on the quantity's line, its amount (T-E7-45). */
export function SummaryLine({ name, image, photoAlt, detail, quantity, amountCents }: SummaryLineProps) {
  return (
    <li className="checkout-summary-item">
      {image !== null ? (
        <BlurredImage
          src={image.src}
          srcSet={image.srcSet}
          sizes="64px"
          alt={photoAlt}
          {...(image.placeholder === undefined ? {} : { placeholder: image.placeholder })}
        />
      ) : (
        <div className="ph" aria-hidden="true" />
      )}
      <div>
        <p className="checkout-summary-name">{name}</p>
        {detail !== null && <p className="checkout-summary-detail">{detail}</p>}
        <div className="checkout-summary-line">
          <p className="checkout-summary-detail">{es.checkout.itemQuantity(quantity)}</p>
          <p className="checkout-summary-amount">{formatMoney(amountCents)}</p>
        </div>
      </div>
    </li>
  );
}

interface SummaryAmountsProps {
  subtotalCents: number;
  discountCents: number;
  /** The code of the coupon that discounts, if it has one. */
  discountCode: string | null;
  /** Null until the province is known. */
  shippingCents: number | null;
  totalCents: number;
}

/** The amounts as the server sent them; nothing is added up here. */
export function SummaryAmounts({ subtotalCents, discountCents, discountCode, shippingCents, totalCents }: SummaryAmountsProps) {
  return (
    <dl className="checkout-amounts">
      <div>
        <dt>{es.checkout.subtotal}</dt>
        <dd>{formatMoney(subtotalCents)}</dd>
      </div>
      {discountCents > 0 && (
        <div>
          <dt>{discountCode === null ? es.checkout.discount : es.checkout.discountWith(discountCode)}</dt>
          <dd>−{formatMoney(discountCents)}</dd>
        </div>
      )}
      <div>
        <dt>{es.checkout.shipping}</dt>
        <dd>
          {shippingCents === null ? (
            es.checkout.shippingPending
          ) : shippingCents === 0 ? (
            <span className="checkout-free">{es.checkout.free}</span>
          ) : (
            formatMoney(shippingCents)
          )}
        </dd>
      </div>
      <div className="checkout-total">
        <dt>{es.checkout.total}</dt>
        <dd>{formatMoney(totalCents)}</dd>
      </div>
    </dl>
  );
}
