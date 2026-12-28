import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, Navigate, useSearchParams } from 'react-router';
import { es } from '../../i18n/es.ts';
import { AccountEmpty } from './AccountEmpty.tsx';
import type { Customer } from './accountApi.ts';
import { SIGN_IN_PATH } from './AccountLink.tsx';
import { ADDRESSES_KEY, fetchAddresses } from './addressBookApi.ts';
import { Group } from './Group.tsx';
import { fetchMyOrders, MY_ORDERS_KEY } from './myOrdersApi.ts';
import { MyOrderCard } from './OrderCard.tsx';
import { ORDERS_PATH, PROFILE_BLOCKS, PROFILE_PATH, profilePath } from './paths.ts';
import { ProfileProgressCard } from './ProfileProgressCard.tsx';
import { profileProgress } from './profileSteps.ts';
import { firstName, useCustomer } from './useCustomer.ts';
import { WelcomeCard } from './WelcomeCard.tsx';
import './account.css';
import './accountHome.css';

const messages = es.account.summary;

/** "Tu último pedido" (T-E7-142): the card of "Mis pedidos" for the newest one, with the same query as that page. */
function LastOrder() {
  const orders = useInfiniteQuery({
    queryKey: MY_ORDERS_KEY,
    queryFn: ({ pageParam, signal }) => fetchMyOrders(pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last?.hasMore === true ? all.length : undefined),
  });
  const first = orders.data?.pages[0];
  if (first === null) {
    return <Navigate to={SIGN_IN_PATH} replace />;
  }
  const newest = first?.orders[0];
  return (
    <Group.Section title={messages.lastOrder}>
      {newest !== undefined ? (
        <MyOrderCard order={newest} />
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
            <AccountEmpty pose="orders" text={es.account.orders.empty}>
              <Link className="btn" to="/">
                {es.account.orders.goShopping}
              </Link>
            </AccountEmpty>
          )}
        </Group.Card>
      )}
    </Group.Section>
  );
}

function Shortcuts() {
  return (
    <Group.Section title={messages.shortcuts}>
      <Group.Card>
        <Group.ActionLink to={ORDERS_PATH} icon="parcel">
          {messages.allOrders}
        </Group.ActionLink>
        <Group.ActionLink to={profilePath(PROFILE_BLOCKS.addresses)} icon="pin">
          {messages.addresses}
        </Group.ActionLink>
        <Group.ActionLink to={profilePath(PROFILE_BLOCKS.access)} icon="key">
          {messages.access}
        </Group.ActionLink>
      </Group.Card>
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
    return <Navigate to={SIGN_IN_PATH} replace />;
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
  const [searchParams] = useSearchParams();
  const social = searchParams.get('social');
  if (social !== null) {
    return <Navigate to={`${PROFILE_PATH}?${new URLSearchParams({ social }).toString()}`} replace />;
  }
  if (customer === null) {
    return <Navigate to={SIGN_IN_PATH} replace />;
  }
  // The orders start at once, beside the customer's own request: they need nothing of its answer, and send a visitor
  // who is not signed in to sign in by themselves.
  return (
    <div className="account-page account-summary">
      <title>{`${es.account.myAccountLink} | ${es.store.name}`}</title>
      <WelcomeCard
        title={customer === undefined ? es.account.myAccountLink : es.account.greeting(firstName(customer.name))}
      >
        {messages.intro}
      </WelcomeCard>
      <LastOrder />
      <Shortcuts />
      {customer !== undefined && <Profile customer={customer} />}
    </div>
  );
}
