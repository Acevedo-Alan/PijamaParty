import { useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { es } from '../../i18n/es.ts';
import { HeaderAccount } from '../account/AccountLink.tsx';
import { SignOutNotice } from '../account/signOutFlow.tsx';
import { WelcomeNotice } from '../account/welcome.tsx';
import { CartButton } from '../cart/CartButton.tsx';
import { AnnouncementTicker } from './AnnouncementTicker.tsx';
import { HeaderSearch, type HeaderSearchHandle } from './HeaderSearch.tsx';
import { MobileMenu } from './MobileMenu.tsx';
import { isPurchasePath } from './purchasePaths.ts';
import { StoreLogo } from './StoreLogo.tsx';
import { StoreNavigation } from './StoreNavigation.tsx';
import { useHeaderScroll } from './useHeaderScroll.ts';

/**
 * The header of every public page (UC-31): the announcement ticker (T-E7-39), the logo, the navigation (from 860 px; below,
 * in the phone menu), the search (UC-26), the account entry (UC-19) and the cart button (UC-08). On a phone it hides
 * while the visitor scrolls down and comes back when they scroll up (T-E7-15); once the page has scrolled, its
 * background turns translucent (T-E7-16), and from 860 px it becomes a floating pill (T-E7-30). On the checkout and
 * the order page it keeps only the logo, the account and the cart, so the buyer does not leave the purchase by accident.
 */
export function SiteHeader() {
  const header = useRef<HTMLElement>(null);
  const search = useRef<HeaderSearchHandle>(null);
  const { scrolled, hidden } = useHeaderScroll(header);
  const purchase = isPurchasePath(useLocation().pathname);

  return (
    <>
      <AnnouncementTicker />
      <header
        className="site"
        ref={header}
        data-scrolled={scrolled || undefined}
        data-hidden={hidden || undefined}
      >
        <div className="wrap header-row">
          {!purchase && (
            <MobileMenu
              onSearch={() => {
                search.current?.open();
              }}
            />
          )}
          <Link to="/" className="logo">
            <StoreLogo />
          </Link>
          {!purchase && (
            <nav className="header-nav" aria-label={es.header.navigation}>
              <StoreNavigation className="nav-links" />
            </nav>
          )}
          <div className="header-tools">
            {!purchase && <HeaderSearch ref={search} />}
            <HeaderAccount />
            <CartButton />
          </div>
        </div>
        {/* T-E7-66: the goodbye after "Salir", centered under the header. */}
        <SignOutNotice />
        {/* T-E7-72: and the welcome once the customer signs in. */}
        <WelcomeNotice />
      </header>
    </>
  );
}
