import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useSearchParams } from 'react-router';
import { es } from '../../i18n/es.ts';
import { SIZE_GUIDES_PATH } from '../help/FaqLink.tsx';
import { whatsAppUrl } from '../help/storeContact.ts';
import { useStoreContact } from '../help/useStoreContact.ts';
import { WhatsAppGlyph } from '../help/WhatsAppGlyph.tsx';
import { accountIcons } from './accountIcons.tsx';
import type { Customer } from './accountApi.ts';
import { ADDRESSES_KEY, fetchAddresses } from './addressBookApi.ts';
import { Group } from './Group.tsx';
import { MyOrderCard } from './OrderCard.tsx';
import type { MyOrderSummary } from './myOrdersApi.ts';
import { ORDERS_PATH, PROFILE_PATH } from './paths.ts';
import { ProfileProgressCard } from './ProfileProgressCard.tsx';
import { profileProgress } from './profileSteps.ts';
import { ToSignIn } from './ToSignIn.tsx';
import { useCurrentOrders, type CurrentOrder } from './useCurrentOrders.ts';
import { firstName, useCustomer } from './useCustomer.ts';
import { useMyOrders } from './useMyOrders.ts';
import { WelcomeCard } from './WelcomeCard.tsx';
import './account.css';
import './accountHome.css';

const messages = es.account.summary;

/** "Tu último pedido" (T-E7-142): the card of "Mis pedidos" for the newest one, with the same query as that page. */
function LastOrder({ currentOf }: { currentOf: (order: MyOrderSummary) => CurrentOrder }) {
  const orders = useMyOrders();
  const first = orders.data?.pages[0];
  if (first === null) {
    return <ToSignIn />;
  }
  const newest = first?.orders[0];
  return (
    <Group.Section
      title={messages.lastOrder}
      action={
        <Link to={ORDERS_PATH} className="group-caption-link" aria-label={messages.allOrders}>
          {messages.seeAll} <span aria-hidden="true">→</span>
        </Link>
      }
    >
      {newest !== undefined ? (
        <MyOrderCard order={newest} current={currentOf(newest)} named />
      ) : (
        <Group.Card>
          {orders.isPending && (
            <p className="group-row group-missing" role="status">
              {messages.loading}
            </p>
          )}
          {orders.isError && first === undefined && (
            <div className="group-row address-load-error" role="alert">
              <p>{messages.ordersError}</p>
              <button type="button" className="btn btn-secondary" onClick={() => void orders.refetch()}>
                {messages.retry}
              </button>
            </div>
          )}
          {first !== undefined && (
            // The chibi sleeps in the welcome, just above.
            <div className="account-empty">
              <p>{es.account.orders.empty}</p>
              <Link className="btn" to="/">
                {es.account.orders.goShopping}
              </Link>
            </div>
          )}
        </Group.Card>
      )}
    </Group.Section>
  );
}

/** T-E7-150: what the area's navigation does not have; WhatsApp only with the store's number (UC-36). */
function Shortcuts() {
  const whatsApp = useStoreContact().whatsAppNumber;
  return (
    <Group.Section title={messages.shortcuts}>
      <ul className="account-shortcuts">
        <li>
          <Link to="/">
            {accountIcons.bag}
            {messages.keepShopping}
          </Link>
        </li>
        <li>
          <Link to={SIZE_GUIDES_PATH}>
            {accountIcons.ruler}
            {messages.sizeGuides}
          </Link>
        </li>
        {whatsApp !== undefined && (
          <li>
            <a href={whatsAppUrl(whatsApp)} target="_blank" rel="noopener noreferrer">
              <WhatsAppGlyph />
              {messages.whatsApp}
            </a>
          </li>
        )}
      </ul>
    </Group.Section>
  );
}

/**
 * The profile in one row that opens it (T-E7-142), after "Completá tu perfil" (T-E7-127) while something is missing.
 * If the addresses cannot be read, only the row shows, and nothing is said of how complete it is.
 */
function Profile({ customer }: { customer: Customer }) {
  const addresses = useQuery({ queryKey: ADDRESSES_KEY, queryFn: ({ signal }) => fetchAddresses(signal) });
  if (addresses.data === null) {
    return <ToSignIn />;
  }
  const progress = addresses.data === undefined ? undefined : profileProgress(customer, addresses.data);
  const complete = progress !== undefined && progress.done === progress.total;
  return (
    <>
      {progress !== undefined && !complete && <ProfileProgressCard progress={progress} />}
      <Group.Section title={messages.yourProfile}>
        <Group.Card>
          <Group.RowLink to={PROFILE_PATH}>
            <span className="summary-profile">
              <span className="summary-profile-name">{customer.name}</span>
              <span className="summary-profile-note">{complete ? messages.profile.complete : customer.email}</span>
            </span>
          </Group.RowLink>
        </Group.Card>
      </Group.Section>
    </>
  );
}

/**
 * T-E7-61, T-E7-142: the summary at /cuenta, what a customer comes for first: its last order, the ways to the rest
 * and its profile in one row, each block loading and failing on its own. The backend still sends the browser back to
 * /cuenta?social=… after linking an account or confirming with it (UC-27, UC-28): that goes on to "Perfil", where its
 * notice shows.
 */
export function AccountSummaryPage() {
  const customer = useCustomer();
  const first = useMyOrders().data?.pages[0];
  const newest = first?.orders[0];
  // Once for the page: the welcome and the card say the same of it (T-E7-151).
  const currentOf = useCurrentOrders(newest === undefined ? undefined : [newest]);
  const [searchParams] = useSearchParams();
  const social = searchParams.get('social');
  if (social !== null) {
    return <Navigate to={`${PROFILE_PATH}?${new URLSearchParams({ social }).toString()}`} replace />;
  }
  if (customer === null) {
    return <ToSignIn />;
  }
  // The orders start at once, beside the customer's own request: they need nothing of its answer, and send a visitor
  // who is not signed in to sign in by themselves.
  return (
    <div className="account-page account-summary">
      <title>{`${es.account.myAccountLink} | ${es.store.name}`}</title>
      <WelcomeCard
        name={customer === undefined ? undefined : firstName(customer.name)}
        newest={first === undefined || first === null ? undefined : newest === undefined ? null : { number: newest.number, current: currentOf(newest) }}
      />
      <LastOrder currentOf={currentOf} />
      <Shortcuts />
      {customer !== undefined && <Profile customer={customer} />}
    </div>
  );
}
