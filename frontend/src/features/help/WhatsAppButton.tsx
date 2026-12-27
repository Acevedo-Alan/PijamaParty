import { useLocation } from 'react-router';
import { es } from '../../i18n/es.ts';
import { whatsAppUrl } from './storeContact.ts';
import { WhatsAppGlyph } from './WhatsAppGlyph.tsx';
import { useStoreContact } from './useStoreContact.ts';
import './whatsAppButton.css';

/**
 * Where the button could cover what buys, pays or holds the customer's own data (T-E7-27, T-E7-138): the product page,
 * which has its own WhatsApp button and the fixed bar, the checkout, an order with its payment, and the account.
 */
const HIDDEN_PREFIXES = ['/producto', '/checkout', '/pedido', '/cuenta'];

function isHidden(pathname: string): boolean {
  return HIDDEN_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * The round WhatsApp button fixed at the bottom right of the store (UC-31, T-E7-27): the chat with the business, in a
 * new tab. Not on the pages above, and nowhere without the store's number (UC-36); the back office has another layout,
 * without it. The CSS hides it while a panel (the cart, the menu, the filters) or the cookie notice is open (T-E7-138).
 */
export function WhatsAppButton() {
  const { pathname } = useLocation();
  const number = useStoreContact().whatsAppNumber;
  if (number === undefined || isHidden(pathname)) {
    return null;
  }
  return (
    <a
      className="whatsapp-button"
      href={whatsAppUrl(number)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={es.contact.whatsAppButtonLabel}
      title={es.contact.whatsAppButtonLabel}
    >
      <WhatsAppGlyph />
    </a>
  );
}
