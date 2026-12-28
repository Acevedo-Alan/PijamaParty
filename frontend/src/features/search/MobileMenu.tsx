import { m } from 'motion/react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { FloralDivider } from '../../components/FloralDivider.tsx';
import { PanelDialog } from '../../components/motion/PanelDialog.tsx';
import { staggered, useEntranceMotion } from '../../components/motion/useActionMotion.ts';
import { es } from '../../i18n/es.ts';
import { MenuAccountLinks, PersonIcon, SIGN_IN_PATH } from '../account/AccountLink.tsx';
import { ORDERS_PATH } from '../account/paths.ts';
import { firstName, initials, useCustomer } from '../account/useCustomer.ts';
import { EMPTY_CART, unitCount } from '../cart/cartApi.ts';
import { BagIcon } from '../cart/CartButton.tsx';
import { useCartPanel } from '../cart/CartPanelContext.tsx';
import { useCart } from '../cart/useCart.ts';
import { FAQ_PATH, SIZE_GUIDES_PATH } from '../help/FaqLink.tsx';
import { whatsAppUrl } from '../help/storeContact.ts';
import { useStoreContact } from '../help/useStoreContact.ts';
import { NO_FILTERS } from '../catalog/listingCriteria.ts';
import { useFilterCounts } from '../catalog/useFilterCounts.ts';
import { SearchIcon } from './HeaderSearch.tsx';
import { useLinkedNetworks, whatsAppIcon } from './socialNetworks.tsx';
import { StoreLogo } from './StoreLogo.tsx';
import { StoreNavigationLink, useStoreLinks, type StoreLink } from './StoreNavigation.tsx';
import { useShopCategories } from './useShopCategories.ts';

/** The menu's first level, or one of the levels that slide in over it (T-E7-39). */
type Level = 'root' | 'all' | 'account';
type SubLevel = Exclude<Level, 'root'>;

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg className="menu-chevron" viewBox="0 0 24 24" aria-hidden="true">
      <path d={direction === 'right' ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'} />
    </svg>
  );
}

/** T-E7-140: an arrow leaving a box, for what opens outside the store. */
function ExternalIcon() {
  return (
    <svg className="menu-chevron menu-external" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M13.5 5H19v5.5M19 5l-8 8M10 6H6.5A1.5 1.5 0 0 0 5 7.5v10A1.5 1.5 0 0 0 6.5 19h10a1.5 1.5 0 0 0 1.5-1.5V14" />
    </svg>
  );
}

/** A receipt with its lines, for "Mis pedidos". */
function OrdersIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 4h12v16l-3-2-3 2-3-2-3 2zM9 9h6M9 13h6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A tape measure, in line like the bag. */
function TapeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="8" width="18" height="8" rx="2" />
      <path d="M7 8v3M11 8v4M15 8v3M19 8v2" strokeLinecap="round" />
    </svg>
  );
}

/** A question mark in a circle, in line like the networks' drawings. */
const questionIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M9.6 9.7a2.4 2.4 0 1 1 3.5 2.1c-.7.4-1.1.9-1.1 1.7" />
    <path d="M12 16.4v.1" />
  </svg>
);

/** `aria-current` for a link of the menu to the page shown. */
function useCurrentPage(): (path: string) => 'page' | undefined {
  const { pathname } = useLocation();
  return (path) => (pathname === path ? 'page' : undefined);
}

interface OpenLevel {
  /** Opens a level; the button that asked is where the focus returns from it. */
  open: (level: SubLevel, opener: HTMLButtonElement) => void;
}

/**
 * The account first, then "Mi carrito" with its units and "Guía de talles", smaller than the navigation, each after its
 * icon (T-E7-37, T-E7-39). Signed out the account is "Ingresar", the sign-in page (which offers "Crear cuenta"); with a
 * session it is the customer's initials with "Hola, {name}" over "Mi cuenta", which opens its level (T-E7-145), and
 * "Mis pedidos" (T-E7-140).
 */
function Shortcuts({ onChoose, onOpenCart, open }: { onChoose: () => void; onOpenCart: () => void } & OpenLevel) {
  const count = unitCount(useCart().data ?? EMPTY_CART);
  const customer = useCustomer();
  const current = useCurrentPage();
  return (
    <section className="menu-shortcuts" aria-label={es.header.shortcuts}>
      <ul>
        {customer !== undefined && (
          <li>
            {customer === null ? (
              <Link to={SIGN_IN_PATH} aria-current={current(SIGN_IN_PATH)} onClick={onChoose}>
                <PersonIcon />
                {es.account.signInLink}
              </Link>
            ) : (
              <button
                type="button"
                onClick={(event) => {
                  open('account', event.currentTarget);
                }}
              >
                {/* T-E7-145: who is in, at a glance; the chevron stays, as the row opens the account's level. */}
                <span className="menu-shortcut-initials" aria-hidden="true">
                  {initials(customer.name)}
                </span>
                <span className="menu-shortcut-account">
                  <span>{es.account.greeting(firstName(customer.name))}</span> <small>{es.account.myAccountLink}</small>
                </span>
                <Chevron direction="right" />
              </button>
            )}
          </li>
        )}
        {customer !== undefined && customer !== null && (
          <li>
            <Link to={ORDERS_PATH} aria-current={current(ORDERS_PATH)} onClick={onChoose}>
              <OrdersIcon />
              {es.account.orders.title}
            </Link>
          </li>
        )}
        <li>
          <button type="button" aria-haspopup="dialog" aria-label={es.header.cartShortcut(count)} onClick={onOpenCart}>
            <BagIcon />
            {es.cart.title}
            {count > 0 && (
              <span className="menu-count" aria-hidden="true">
                {count}
              </span>
            )}
          </button>
        </li>
        <li>
          <Link to={SIZE_GUIDES_PATH} aria-current={current(SIZE_GUIDES_PATH)} onClick={onChoose}>
            <TapeIcon />
            {es.footer.sizeGuides}
          </Link>
        </li>
      </ul>
    </section>
  );
}

/** What each card of the help shows: the drawing, the words and the arrow, another one for what leaves the store. */
function HelpCard({ icon, external = false, children }: { icon: ReactNode; external?: boolean; children: ReactNode }) {
  return (
    <>
      {icon}
      <span>{children}</span>
      {external ? <ExternalIcon /> : <Chevron direction="right" />}
    </>
  );
}

/**
 * "¿Necesitás ayuda?" with the FAQ and, with the store's number (UC-36), WhatsApp; then the networks. T-E7-124: the
 * title in the serif over the floral divider, and every link the same card.
 */
function MenuHelp({ onChoose }: { onChoose: () => void }) {
  const titleId = useId();
  const number = useStoreContact().whatsAppNumber;
  const networks = useLinkedNetworks(false);
  const current = useCurrentPage();
  return (
    <section className="menu-help" aria-labelledby={titleId}>
      <p id={titleId} className="menu-help-title">
        {es.header.help}
      </p>
      <FloralDivider />
      <ul>
        <li>
          <Link to={FAQ_PATH} aria-current={current(FAQ_PATH)} onClick={onChoose}>
            <HelpCard icon={questionIcon}>{es.faq.title}</HelpCard>
          </Link>
        </li>
        {number !== undefined && (
          <li>
            <a
              href={whatsAppUrl(number)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={es.header.external(es.contact.whatsAppButton)}
            >
              <HelpCard icon={whatsAppIcon} external>{es.contact.whatsAppButton}</HelpCard>
            </a>
          </li>
        )}
        {networks.map(({ name, url, icon }) => (
          <li key={name}>
            <a href={url} target="_blank" rel="noopener noreferrer" aria-label={es.header.external(name)}>
              <HelpCard icon={icon} external>{name}</HelpCard>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The "Todo" level (T-E7-39): every product, as a pill with how many are published (T-E7-140; the number of the
 * filters' own counts), then the active categories by position, the one shown marked.
 */
function AllLevel({ all, onChoose }: { all: StoreLink; onChoose: () => void }) {
  const categories = useShopCategories().data ?? [];
  const current = useCurrentPage();
  const total = useFilterCounts(undefined, undefined, NO_FILTERS)?.total;
  return (
    <>
      <h3 className="menu-level-title">{all.label}</h3>
      <div className="menu-see-all">
        <StoreNavigationLink link={{ ...all, label: es.header.seeAll }} onChoose={onChoose}>
          {total !== undefined && total > 0 && (
            <>
              {' '}
              <span className="menu-total">{es.catalog.productCount(total)}</span>
            </>
          )}
        </StoreNavigationLink>
      </div>
      <FloralDivider />
      <ul className="menu-links menu-sub-links">
        {categories.map((category) => {
          const path = `/categoria/${category.slug}`;
          return (
            <li key={category.slug}>
              <Link to={path} aria-current={current(path)} onClick={onChoose}>
                {category.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** The account level (T-E7-39): the greeting and the account links, as the header's list shows them. */
function AccountLevel({ onChoose }: { onChoose: () => void }) {
  const customer = useCustomer();
  return (
    <>
      <h3 className="menu-level-title">{es.account.myAccountLink}</h3>
      {customer !== undefined && customer !== null && <MenuAccountLinks customer={customer} onChoose={onChoose} />}
    </>
  );
}

/**
 * What the open menu shows (T-E7-39): a top row with the title, or "Volver" inside a level, and the close button; then
 * the first level with the navigation, the shortcuts and the help, and the level that slides in over it from the right
 * ("Todo" with the categories, or "Mi cuenta"). It mounts with the panel, so it always opens at its first level, and
 * each navigation link comes in from the left after the other while the panel slides in (T-E7-17).
 */
function MenuContents({
  titleId,
  onClose,
  onSearch,
  onOpenCart,
}: {
  titleId: string;
  onClose: () => void;
  onSearch: () => void;
  onOpenCart: () => void;
}) {
  const entrance = useEntranceMotion('left');
  const links = useStoreLinks();
  // "Todo": the link without a filter.
  const all = links.find((link) => link.search === '');
  const hasCategories = (useShopCategories().data ?? []).length > 0;
  const [level, setLevel] = useState<Level>('root');
  // The level last opened stays in place while it slides out, so "Volver" shows it leaving.
  const [subLevel, setSubLevel] = useState<SubLevel>('all');
  const opener = useRef<HTMLButtonElement | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  // The focus moves once the level it goes to is no longer inert, after the render that changes it; "Volver" only
  // exists from that render on.
  const focusNext = useRef<'back' | HTMLElement | null>(null);

  useEffect(() => {
    const target = focusNext.current === 'back' ? back.current : focusNext.current;
    focusNext.current = null;
    target?.focus();
  }, [level]);

  function open(next: SubLevel, from: HTMLButtonElement) {
    opener.current = from;
    focusNext.current = 'back';
    setSubLevel(next);
    setLevel(next);
  }

  function goBack() {
    focusNext.current = opener.current;
    setLevel('root');
  }

  const inLevel = level !== 'root';
  return (
    <div className="menu-sheet">
      <div className="menu-head">
        <h2 id={titleId} className="visually-hidden">
          {es.header.menuTitle}
        </h2>
        {!inLevel && (
          <span className="menu-logo" aria-hidden="true">
            <StoreLogo />
          </span>
        )}
        {inLevel && (
          <button ref={back} type="button" className="menu-back" aria-label={es.header.backLabel} onClick={goBack}>
            <Chevron direction="left" />
            {es.header.back}
          </button>
        )}
        <button type="button" className="menu-close" aria-label={es.header.closeMenu} onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="menu-levels" data-level={level}>
        <div className="menu-level menu-level-root" inert={inLevel}>
          {/* T-E7-140: what looks like a field opens the store's search once the menu has closed. */}
          <button type="button" className="menu-search" aria-label={es.search.open} aria-haspopup="dialog" onClick={onSearch}>
            <SearchIcon />
            {es.search.placeholder}
          </button>
          <nav aria-label={es.header.navigation}>
            <ul className="menu-links">
              {links.map((link, index) => (
                <m.li key={link.label} {...staggered(entrance, index)}>
                  {link === all && hasCategories ? (
                    <button
                      type="button"
                      className="menu-drill"
                      onClick={(event) => {
                        open('all', event.currentTarget);
                      }}
                    >
                      {link.label}
                      <Chevron direction="right" />
                    </button>
                  ) : (
                    <StoreNavigationLink link={link} onChoose={onClose} />
                  )}
                </m.li>
              ))}
            </ul>
          </nav>
          <Shortcuts onChoose={onClose} onOpenCart={onOpenCart} open={open} />
          <MenuHelp onChoose={onClose} />
        </div>
        <div className="menu-level menu-level-sub" inert={!inLevel}>
          {subLevel === 'account' && <AccountLevel onChoose={onClose} />}
          {subLevel === 'all' && all !== undefined && <AllLevel all={all} onChoose={onClose} />}
        </div>
      </div>
    </div>
  );
}

/**
 * The phone menu below 860 px (UC-31, T-E7-39): a full-height panel that slides in from the left, edge to edge, with
 * levels that slide in from the right. As a modal dialog it keeps the focus inside; Escape, a tap outside or a chosen
 * link closes it, and the focus goes back to the menu button. "Mi carrito" and the search open once the menu has
 * closed, so closing them returns the focus to the menu button too.
 */
export function MobileMenu({ onSearch }: { onSearch: () => void }) {
  const [isOpen, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const afterClose = useRef<(() => void) | null>(null);
  const cartPanel = useCartPanel();
  const titleId = useId();

  function close() {
    setOpen(false);
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="icon-btn menu-toggle"
        aria-label={es.header.openMenu}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 6h18M3 12h18M3 18h18" strokeLinecap="round" />
        </svg>
      </button>
      <PanelDialog
        open={isOpen}
        from="left"
        className="menu-panel"
        labelledBy={titleId}
        onDismiss={close}
        onClosed={() => {
          button.current?.focus();
          const next = afterClose.current;
          afterClose.current = null;
          next?.();
        }}
      >
        <MenuContents
          titleId={titleId}
          onClose={close}
          onSearch={() => {
            afterClose.current = onSearch;
            close();
          }}
          onOpenCart={() => {
            afterClose.current = cartPanel.open;
            close();
          }}
        />
      </PanelDialog>
    </>
  );
}
