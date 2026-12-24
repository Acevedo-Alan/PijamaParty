import { Link } from 'react-router';
import { es } from '../../i18n/es.ts';
import { ConsentFooterLink } from '../analytics/ConsentBanner.tsx';
import { usePaymentProviders } from '../checkout/useCheckout.ts';
import {
  COOKIES_PATH,
  FaqLink,
  HOW_TO_BUY_PATH,
  PRIVACY_PATH,
  RETURNS_POLICY_PATH,
  SIZE_GUIDES_PATH,
  TERMS_PATH,
} from '../help/FaqLink.tsx';
import { mapsUrl, whatsAppUrl } from '../help/storeContact.ts';
import { useStoreContact } from '../help/useStoreContact.ts';
import { WithdrawalLink } from '../withdrawal/WithdrawalLink.tsx';
import { FooterNight } from './FooterNight.tsx';
import { StoreNavigation } from './StoreNavigation.tsx';
import './footer.css';

const messages = es.footer;

/** Outline drawings of a phone, an envelope, a clock and a pin, before each contact (T-E7-24, T-E7-26). */
const phoneIcon = (
  <svg className="footer-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 4.5h3.2l1.6 4-2 1.3a10.5 10.5 0 0 0 6.4 6.4l1.3-2 4 1.6V19a1.5 1.5 0 0 1-1.6 1.5A15.5 15.5 0 0 1 3.5 6.1 1.5 1.5 0 0 1 5 4.5Z" />
  </svg>
);

const emailIcon = (
  <svg className="footer-icon" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="5.5" width="18" height="13" rx="2" />
    <path d="m3.5 7 8.5 6 8.5-6" />
  </svg>
);

const clockIcon = (
  <svg className="footer-icon" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);

const pinIcon = (
  <svg className="footer-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
    <circle cx="12" cy="10" r="2.3" />
  </svg>
);

/** Outline drawings of the networks, not their logos; the link's name is the network's. */
const instagramIcon = (
  <svg className="footer-icon" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.2" cy="6.8" r="0.6" />
  </svg>
);

const whatsAppIcon = (
  <svg className="footer-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 20l1.2-4.1A8.5 8.5 0 1 1 8.2 18.9L4 20Z" />
    <path d="M9.2 8.6c.2-.5.7-.6 1-.2l.8 1.2c.2.3.1.6-.1.9l-.5.6c.7 1.3 1.6 2.1 2.9 2.7l.6-.6c.3-.3.6-.3.9-.1l1.2.8c.4.3.4.8 0 1.1-.9.8-2 1-3.2.5-2.3-1-3.8-2.6-4.5-4.6-.2-.6 0-1.1.9-2.3Z" />
  </svg>
);

const facebookIcon = (
  <svg className="footer-icon" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M13 20.5V12h2.5M13 12V9.8c0-1 .6-1.6 1.6-1.6h1.4M10.5 12H13" />
  </svg>
);

const tiktokIcon = (
  <svg className="footer-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M13 3.5v11.5a3.5 3.5 0 1 1-3.5-3.5" />
    <path d="M13 3.5c.4 2.6 2.3 4.4 5 4.6" />
  </svg>
);

/** "5493424000000" as "+54 9 3424000000": the country code and the mobile 9 apart, the rest as the business sent it. */
function displayWhatsApp(number: string): string {
  return `+${number.slice(0, 2)} ${number.slice(2, 3)} ${number.slice(3)}`;
}

/**
 * The WhatsApp number, the email, the opening hours and the address, as set in "Datos de la tienda" (UC-36, T-E7-24,
 * T-E7-26); without any of them, no column.
 */
function ContactColumn() {
  const { email, whatsAppNumber, openingHours, address } = useStoreContact();
  if (email === undefined && whatsAppNumber === undefined && openingHours === undefined && address === undefined) {
    return null;
  }
  return (
    <section className="footer-column footer-contact-column" aria-labelledby="footer-contact">
      <h2 id="footer-contact">{messages.contact}</h2>
      <ul className="footer-links">
        {whatsAppNumber !== undefined && (
          <li>
            <a href={whatsAppUrl(whatsAppNumber)} target="_blank" rel="noopener noreferrer">
              {phoneIcon}
              {displayWhatsApp(whatsAppNumber)}
            </a>
          </li>
        )}
        {email !== undefined && (
          <li>
            <a href={`mailto:${email}`}>
              {emailIcon}
              {email}
            </a>
          </li>
        )}
        {openingHours !== undefined && (
          <li className="footer-text">
            {clockIcon}
            {openingHours}
          </li>
        )}
        {address !== undefined && (
          <li>
            <a href={mapsUrl(address)} target="_blank" rel="noopener noreferrer" title={messages.maps}>
              {pinIcon}
              {address}
            </a>
          </li>
        )}
      </ul>
    </section>
  );
}

interface SocialNetwork {
  name: string;
  url: string | undefined;
  icon: React.JSX.Element;
}

/**
 * Instagram, Facebook and TikTok, only those with a link in "Datos de la tienda" (UC-36, T-E7-40); the network's name
 * is the link's.
 */
function useLinkedNetworks(withWhatsApp: boolean): (SocialNetwork & { url: string })[] {
  const { instagramUrl, facebookUrl, tiktokUrl, whatsAppNumber } = useStoreContact();
  return [
    { name: messages.instagram, url: instagramUrl, icon: instagramIcon },
    {
      name: messages.whatsApp,
      url: withWhatsApp && whatsAppNumber !== undefined ? whatsAppUrl(whatsAppNumber) : undefined,
      icon: whatsAppIcon,
    },
    { name: messages.facebook, url: facebookUrl, icon: facebookIcon },
    { name: messages.tiktok, url: tiktokUrl, icon: tiktokIcon },
  ].flatMap((network) => (network.url === undefined ? [] : [{ ...network, url: network.url }]));
}

/**
 * The linked networks as icon links in a row, in a list of the given class (the footer's or the phone menu's). On hover
 * or keyboard focus a pink circle blooms from the center behind the icon (`social-link`, T-E7-40).
 */
export function SocialIconLinks({
  className,
  withWhatsApp = false,
  withLabel = false,
}: {
  className: string;
  withWhatsApp?: boolean;
  /** The network's name beside its icon (the phone menu, T-E7-109). */
  withLabel?: boolean;
}) {
  const links = useLinkedNetworks(withWhatsApp);
  if (links.length === 0) {
    return null;
  }
  return (
    <ul className={className}>
      {links.map((link) => (
        <li key={link.name}>
          <a
            className="social-link"
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={link.name}
            title={link.name}
          >
            {link.icon}
            {withLabel && <span>{link.name}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The linked networks as round icon buttons under their title (T-E7-24); without any, no block (T-E7-40). */
function SocialLinks() {
  if (useLinkedNetworks(true).length === 0) {
    return null;
  }
  return (
    <section className="footer-social-block" aria-labelledby="footer-social">
      <h2 id="footer-social">{messages.social}</h2>
      <SocialIconLinks className="footer-social" withWhatsApp />
    </section>
  );
}

/** The enabled providers (T-E3b-04) as icons in a row; while unknown, or when they cannot be read, nothing. */
function PaymentProviders() {
  const providers = usePaymentProviders().data ?? [];
  if (providers.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="footer-payments">
      <h2 id="footer-payments">{messages.payments}</h2>
      <ul className="footer-payments">
        {providers.map((provider) => {
          const name = es.checkout.providers[provider].name;
          return (
            <li key={provider} title={name} translate="no">
              {name}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The payment providers, then the carrier, which is always there (T-E7-26). */
function PaymentsColumn() {
  return (
    <div className="footer-column footer-payments-column">
      <PaymentProviders />
      <section aria-labelledby="footer-shipping">
        <h2 id="footer-shipping">{messages.shipping}</h2>
        <ul className="footer-payments">
          <li title={messages.carrier} translate="no">
            {messages.carrier}
          </li>
        </ul>
      </section>
    </div>
  );
}

/** "30000000007" as "30-00000000-7". */
function displayTaxId(digits: string): string {
  return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`;
}

/** A link of the footer to an official page, in a new tab. */
function OfficialLink({ href, children }: { href: string; children: string }) {
  return (
    <li>
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    </li>
  );
}

/**
 * Who sells and the consumer pages (T-E6-30, RNF-30.2, RNF-30.3), as set in "Datos de la tienda" (UC-36). An empty
 * value leaves out its whole line, label included; a block without any value is not there.
 */
function SellerBlock() {
  const { legalName, taxId, vatCondition, legalAddress, dataFiscalUrl, consumerDefenseUrl, federalClaimsUrl } =
    useStoreContact();
  const texts = [
    legalName,
    taxId === undefined ? undefined : messages.taxId(displayTaxId(taxId)),
    vatCondition === undefined ? undefined : messages.vatCondition(vatCondition),
    legalAddress === undefined ? undefined : messages.legalAddress(legalAddress),
  ].filter((text) => text !== undefined);
  const seller = texts.length > 0 || dataFiscalUrl !== undefined;
  const consumers = consumerDefenseUrl !== undefined || federalClaimsUrl !== undefined;
  if (!seller && !consumers) {
    return null;
  }
  return (
    <div className="footer-legal">
      {seller && (
        <section className="footer-column" aria-labelledby="footer-seller">
          <h2 id="footer-seller">{messages.seller}</h2>
          <ul className="footer-links">
            {texts.map((text) => (
              <li key={text} className="footer-legal-text">
                {text}
              </li>
            ))}
            {dataFiscalUrl !== undefined && <OfficialLink href={dataFiscalUrl}>{messages.dataFiscal}</OfficialLink>}
          </ul>
        </section>
      )}
      {consumers && (
        <section className="footer-column" aria-labelledby="footer-consumers">
          <h2 id="footer-consumers">{messages.consumers}</h2>
          <ul className="footer-links">
            {consumerDefenseUrl !== undefined && (
              <OfficialLink href={consumerDefenseUrl}>{messages.consumerDefense}</OfficialLink>
            )}
            {federalClaimsUrl !== undefined && (
              <OfficialLink href={federalClaimsUrl}>{messages.federalClaims}</OfficialLink>
            )}
          </ul>
        </section>
      )}
    </div>
  );
}

/** The store's block before the columns (T-E7-25): the tagline and the networks. */
function StoreBlock() {
  return (
    <div className="footer-brand">
      <p className="footer-tagline">{messages.tagline}</p>
      <SocialLinks />
    </div>
  );
}

/**
 * The footer of every public page (UC-31, T-E7-20, T-E7-24, T-E7-25): the store's block, then Tienda, Ayuda y
 * legales (the withdrawal button last; UC-29, RNF-30.1), Contacto and Medios de pago; below them the seller data and the
 * consumer pages (T-E6-30) and, after a line, the
 * link to change the analytics choice (RNF-25) and the copyright. The privacy policy of T-E6-06 joins Ayuda y legales once it exists.
 */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <FooterNight />
      <div className="site-footer-inner">
        <StoreBlock />
        <section className="footer-column" aria-labelledby="footer-shop">
          <h2 id="footer-shop">{messages.shop}</h2>
          <StoreNavigation className="footer-links" />
        </section>
        <section className="footer-column" aria-labelledby="footer-help">
          <h2 id="footer-help">{messages.help}</h2>
          <ul className="footer-links">
            <li>
              <FaqLink />
            </li>
            <li>
              <Link to={HOW_TO_BUY_PATH}>{messages.howToBuy}</Link>
            </li>
            <li>
              <Link to={SIZE_GUIDES_PATH}>{messages.sizeGuides}</Link>
            </li>
            <li>
              <Link to={RETURNS_POLICY_PATH}>{messages.returns}</Link>
            </li>
            <li>
              <Link to={TERMS_PATH}>{messages.terms}</Link>
            </li>
            <li>
              <Link to={PRIVACY_PATH}>{messages.privacy}</Link>
            </li>
            <li>
              <Link to={COOKIES_PATH}>{messages.cookiesPolicy}</Link>
            </li>
            <li>
              <WithdrawalLink />
            </li>
          </ul>
        </section>
        <ContactColumn />
        <PaymentsColumn />
        <SellerBlock />
        <div className="footer-bottom">
          <ConsentFooterLink />
          <p>{messages.copyright(new Date().getFullYear(), es.store.name)}</p>
        </div>
      </div>
    </footer>
  );
}
