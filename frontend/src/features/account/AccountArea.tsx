import type { ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { PageEntrance } from '../../components/motion/PageEntrance.tsx';
import { es } from '../../i18n/es.ts';
import type { Customer } from './accountApi.ts';
import { ACCOUNT_PATH, ORDERS_PATH, PROFILE_PATH } from './paths.ts';
import { isLeaving, isSigningOut, useSignOutButton, useSignOutFlow } from './signOutFlow.tsx';
import { accountNavIcons } from './accountNavIcons.tsx';
import { initials, useCustomer } from './useCustomer.ts';
import './account.css';
import './accountHome.css';

export { initials } from './useCustomer.ts';

const messages = es.account.area;

const icons = accountNavIcons;

function AreaLink({ to, end = false, icon, children }: { to: string; end?: boolean; icon: ReactNode; children: string }) {
  // T-E7-66: while signing out the sections fade and stop answering; "Salir" keeps the focus.
  const busy = isSigningOut(useSignOutFlow().step);
  return (
    <li inert={busy}>
      <NavLink to={to} end={end} className="account-nav-link">
        {icon}
        {children}
      </NavLink>
    </li>
  );
}

/**
 * T-E7-60: the account area's navigation. On a computer a sidebar with the customer's initials, name and email, the
 * three sections (the current one marked: NavLink sets aria-current="page"; an order's detail marks "Pedidos") and
 * "Salir"; on a phone the three sections share one row, all in sight (T-E7-142), and "Salir" is at the end of "Perfil".
 */
function AccountNav({ customer }: { customer: Customer | undefined }) {
  const { busy, start } = useSignOutButton();

  return (
    <nav className="account-nav" aria-label={messages.navigation} data-signing-out={busy ? '' : undefined}>
      {/* Always there, so the sidebar does not grow when the customer arrives. */}
      <div className="account-nav-who">
        {customer !== undefined && (
          <>
            <span className="account-initials" aria-hidden="true">
              {initials(customer.name)}
            </span>
            <p className="account-nav-name">{customer.name}</p>
            <p className="account-nav-email">{customer.email}</p>
          </>
        )}
      </div>
      <ul className="account-nav-links">
        <AreaLink to={ACCOUNT_PATH} end icon={icons.summary}>
          {messages.summary}
        </AreaLink>
        <AreaLink to={ORDERS_PATH} icon={icons.orders}>
          {messages.orders}
        </AreaLink>
        <AreaLink to={PROFILE_PATH} icon={icons.person}>
          {messages.profile}
        </AreaLink>
        <li className="account-nav-exit">
          <button
            type="button"
            className="account-nav-link account-nav-sign-out"
            aria-disabled={busy || undefined}
            onClick={start}
          >
            {icons.signOut}
            {busy ? es.account.signingOut : es.account.signOut}
          </button>
        </li>
      </ul>
    </nav>
  );
}

/**
 * T-E7-60: the layout of the account pages (the summary, "Mis pedidos" and an order's detail, and
 * "Perfil"): the navigation, then the page. Each page still sends a visitor who is not signed in to sign in,
 * and the deleted account home: the area only waits for the customer to show who it is.
 */
export function AccountArea() {
  const customer = useCustomer();
  const { pathname } = useLocation();
  // T-E7-152: once the session ended the account is forgotten, so nothing of it shows until the store goes home.
  const leaving = isLeaving(useSignOutFlow().step);
  // The navigation sits beside the page's main content, not in it: <main> holds only the page. The area stays when
  // the section changes (StoreLayout keys it once for all its paths); only the new section enters.
  return (
    // An order's detail has its own way back (T-E7-64): on a phone it shows in place of the pills.
    <div className="wrap account-area" data-order-detail={pathname.startsWith(`${ORDERS_PATH}/`) ? '' : undefined}>
      {customer !== null && <AccountNav customer={customer} />}
      <main className="account-area-content" data-leaving={leaving ? '' : undefined}>
        {!leaving && (
          <PageEntrance key={pathname}>
            <Outlet />
          </PageEntrance>
        )}
      </main>
    </div>
  );
}
