import { Filigree } from '../../components/OrnateCard.tsx';
import { es } from '../../i18n/es.ts';
import { whatsAppUrl } from './storeContact.ts';
import { useStoreContact } from './useStoreContact.ts';
import { WhatsAppGlyph } from './WhatsAppGlyph.tsx';
import './help.css';

/**
 * T-E7-103, T-E7-104: the closing of the FAQ and of the withdrawal page, so they do not end flat: the filigree, "¿Te
 * quedó alguna otra duda?" and the WhatsApp pill. Only with the store's WhatsApp number (UC-36); without it, nothing.
 */
export function HelpClosing() {
  const whatsAppNumber = useStoreContact().whatsAppNumber;
  if (whatsAppNumber === undefined) {
    return null;
  }
  return (
    <section className="faq-closing" aria-label={es.faq.closing}>
      <Filigree />
      <p>{es.faq.closing}</p>
      <a className="btn contact-whatsapp" href={whatsAppUrl(whatsAppNumber)} target="_blank" rel="noopener noreferrer">
        <WhatsAppGlyph />
        {es.contact.whatsApp}
      </a>
    </section>
  );
}
