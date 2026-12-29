import { es } from '../../i18n/es.ts';
import { formatPrice } from '../../i18n/formatMoney.ts';
import { whatsAppUrl } from '../help/storeContact.ts';
import { WHATSAPP_REPLY_TIME_SHOWN } from '../help/whatsAppReplyTime.ts';
import { WhatsAppGlyph } from '../help/WhatsAppGlyph.tsx';
import { useStoreContact, useStoreContactPending } from '../help/useStoreContact.ts';

interface ProductWhatsAppProps {
  name: string;
  slug: string;
  size: string;
  /** Null when the product has no color to name (T-E1-31). */
  color: string | null;
  priceCents: number;
}

/** The product's public address, as the messages carry it. */
function productLink(slug: string): string {
  return `${window.location.origin}/producto/${slug}`;
}

/**
 * UC-03: "Consultar por WhatsApp" under the add button, for a picked variant with stock (the parent decides when).
 * A question to the business, not another way to buy: the message names the product, the picks, the price and the
 * product's address, nothing about the visitor (R-05). T-E7-126: a cream button with a rose edge, WhatsApp's green only
 * in its drawing, icon and words centered (T-E7-135), quieter than the add button. Nothing without the store's number (UC-36).
 */
export function ProductWhatsApp({ name, slug, size, color, priceCents }: ProductWhatsAppProps) {
  const number = useStoreContact().whatsAppNumber;
  const pending = useStoreContactPending();
  if (number === undefined) {
    // Its room while the number loads, so what follows does not move (T-E7-135).
    return pending ? <div className="pdp-whatsapp waiting" aria-hidden="true" /> : null;
  }
  const message = es.product.whatsAppAskMessage(name, size, color, formatPrice(priceCents), productLink(slug));
  return (
    <a
      className="pdp-whatsapp"
      href={`${whatsAppUrl(number)}?text=${encodeURIComponent(message)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={es.product.whatsAppAskLabel}
    >
      <span className="pdp-whatsapp-icon" aria-hidden="true">
        <WhatsAppGlyph />
      </span>
      <span className="pdp-whatsapp-text">
        {es.product.whatsAppAsk}
        {WHATSAPP_REPLY_TIME_SHOWN && <small>{es.product.whatsAppReplyTime}</small>}
      </span>
    </a>
  );
}

/**
 * T-E7-137: the one action of a product without stock in any size, in place of the quantity and the add button: asks the
 * business whether it will be back. It promises nothing. Nothing without the store's number (UC-36).
 */
export function RestockWhatsApp({ name, slug }: Pick<ProductWhatsAppProps, 'name' | 'slug'>) {
  const number = useStoreContact().whatsAppNumber;
  const pending = useStoreContactPending();
  if (number === undefined) {
    return pending ? <div className="pdp-restock waiting" aria-hidden="true" /> : null;
  }
  const message = es.product.restockAskMessage(name, productLink(slug));
  return (
    <a
      className="btn pdp-restock"
      href={`${whatsAppUrl(number)}?text=${encodeURIComponent(message)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={es.product.restockAskLabel}
    >
      <WhatsAppGlyph />
      {es.product.restockAsk}
    </a>
  );
}
