import { es } from '../../i18n/es.ts';
import { RETURNS_POLICY_PATH } from '../help/FaqLink.tsx';
import { whatsAppUrl } from '../help/storeContact.ts';
import { useStoreContact } from '../help/useStoreContact.ts';
import { WhatsAppGlyph } from '../help/WhatsAppGlyph.tsx';
import { WITHDRAWAL_PATH } from '../withdrawal/WithdrawalLink.tsx';
import { Group } from './Group.tsx';

const messages = es.account.orders.help;

/**
 * "¿Necesitás ayuda?" of an order (T-E7-143): WhatsApp with the order's number written, only with the store's number
 * (UC-36), and for a paid order its ways back: the returns policy and the withdrawal (UC-29).
 */
export function OrderHelp({ number, paid }: { number: number; paid: boolean }) {
  const whatsApp = useStoreContact().whatsAppNumber;
  if (whatsApp === undefined && !paid) {
    return null;
  }
  return (
    <Group.Section title={messages.title}>
      <Group.Card>
        {whatsApp !== undefined && (
          <a
            className="group-row group-action order-help-whatsapp"
            href={`${whatsAppUrl(whatsApp)}?text=${encodeURIComponent(messages.message(number))}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="group-icon">
              <WhatsAppGlyph />
            </span>
            <span className="group-label">{messages.whatsApp}</span>
          </a>
        )}
        {paid && (
          <>
            <Group.ActionLink to={RETURNS_POLICY_PATH} icon="parcel">
              {messages.returns}
            </Group.ActionLink>
            <Group.ActionLink to={WITHDRAWAL_PATH} icon="mail">
              {messages.withdrawal}
            </Group.ActionLink>
          </>
        )}
      </Group.Card>
    </Group.Section>
  );
}
