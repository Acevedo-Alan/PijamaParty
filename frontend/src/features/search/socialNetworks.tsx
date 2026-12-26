import { es } from '../../i18n/es.ts';
import { whatsAppUrl } from '../help/storeContact.ts';
import { useStoreContact } from '../help/useStoreContact.ts';

const messages = es.footer;

/** Outline drawings of the networks, not their logos; the link's name is the network's. */
const instagramIcon = (
  <svg className="footer-icon" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.2" cy="6.8" r="0.6" />
  </svg>
);

export const whatsAppIcon = (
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

interface SocialNetwork {
  name: string;
  url: string | undefined;
  icon: React.JSX.Element;
}

/**
 * Instagram, Facebook and TikTok, only those with a link in "Datos de la tienda" (UC-36, T-E7-40); the network's name
 * is the link's.
 */
export function useLinkedNetworks(withWhatsApp: boolean): (SocialNetwork & { url: string })[] {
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
