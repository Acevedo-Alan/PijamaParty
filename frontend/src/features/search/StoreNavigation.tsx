import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { SHOW_LISTING } from '../catalog/HomePage.tsx';
import { parseCriteria } from '../catalog/listingCriteria.ts';
import { filtersQuery, STORE_LINKS } from '../catalog/storeLinks.ts';
import { useHasProducts } from '../catalog/useFilterOptions.ts';

export interface StoreLink {
  label: string;
  /** The page of an audience, or the home page with the link's filter. */
  pathname: string;
  search: string;
  /** It matches the filters of the home page shown. */
  current: boolean;
}

/**
 * The links of the store navigation, so the header and the phone menu can each lay them out (UC-31), without the
 * audiences that have no published products (T-E1-32).
 */
export function useStoreLinks(): StoreLink[] {
  const { pathname, search } = useLocation();
  const page = pathname.replace(/(.)\/$/, '$1');
  const shown = page === '/' ? filtersQuery(parseCriteria(new URLSearchParams(search)).filters) : null;
  const hasProducts = useHasProducts();
  return STORE_LINKS.filter(({ filters }) => filters.audiences.every(hasProducts)).map(({ label, filters, page: ownPage }) => {
    if (ownPage !== undefined) {
      return { label, pathname: ownPage, search: '', current: ownPage === page };
    }
    const query = filtersQuery(filters);
    return { label, pathname: '/', search: query, current: query === shown };
  });
}

/**
 * One link of the store navigation: it opens its page, or the home listing with its filter, and is marked as the current page
 * when that listing is shown.
 */
export function StoreNavigationLink({
  link,
  onChoose,
  children,
}: {
  link: StoreLink;
  onChoose?: (() => void) | undefined;
  /** After the label. */
  children?: ReactNode;
}) {
  return (
    <Link
      to={{ pathname: link.pathname, search: link.search }}
      state={link.search === '' ? undefined : SHOW_LISTING}
      aria-current={link.current ? 'page' : undefined}
      onClick={onChoose}
    >
      {link.label}
      {children}
    </Link>
  );
}

/** "Todo": the whole shop, without a filter. */
export function isWholeShop({ pathname, search }: StoreLink): boolean {
  return pathname === '/' && search === '';
}

/** The store navigation of the header (UC-31); the phone menu lays out the same links with its entrance. */
export function StoreNavigation({ className }: { className: string }) {
  return (
    <ul className={className}>
      {useStoreLinks().map((link) => (
        <li key={link.label}>
          <StoreNavigationLink link={link} />
        </li>
      ))}
    </ul>
  );
}
