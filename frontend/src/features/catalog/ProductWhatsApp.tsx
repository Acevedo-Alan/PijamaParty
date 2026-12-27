import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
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
  const link = `${window.location.origin}/producto/${slug}`;
  const message = es.product.whatsAppAskMessage(name, size, color, formatMoney(priceCents), link);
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
