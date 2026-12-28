import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { searchText } from '../catalog/listingCriteria.ts';
import { newestPageQuery } from '../catalog/newestPage.ts';
import { POPULAR_SEARCHES } from './popularSearches.ts';
import { forgetAllSearches, forgetSearch, readRecentSearches, sameSearch } from './recentSearches.ts';
import type { Suggestion } from './searchApi.ts';
import { productPath } from '../catalog/productTransition.ts';
import { searchPath } from './searchPath.ts';
import { StoreNavigationLink, useStoreLinks } from './StoreNavigation.tsx';
import type { Suggestions } from './useSuggestions.ts';
import './searchPanel.css';

const messages = es.search;
/** The box of each photo, in CSS px: also its `width` and `height`, so nothing moves when it arrives. */
const PHOTO_SIZE = 56;
const SKELETON_ROWS = 4;
/** T-E1-38: the newest products in the row under the sections, and the box of their photos. */
const NEWEST_SHOWN = 6;
const NEWEST_PHOTO = { width: 112, height: 140 };

export interface SearchPanelProps {
  text: string;
  suggestions: Suggestions;
  listId: string;
  highlighted: number;
  /** A product was chosen. */
  onPick: (item: Suggestion) => void;
  /** Before following a link; with the text that was searched, if it was. */
  onLeave: (searched?: string) => void;
}

/** Drawn small beside each link of the store: a bow, a moon, a star and a sun; by its order in the header. */
const LINK_ICONS: Record<string, ReactNode> = {
  [es.header.audiences.WOMEN]: (
    <path d="M12 11.5C9.5 8 5 7 4.5 9.5s0 5.5 1 6 4.5-1.5 6.5-4Zm0 0c2.5-3.5 7-4.5 7.5-2s0 5.5-1 6-4.5-1.5-6.5-4Zm-1 1.5-2 5.5M13 13l2 5.5" />
  ),
  [es.header.audiences.MEN]: <path d="M19 14.5A8 8 0 1 1 10 4.8a6.5 6.5 0 0 0 9 9.7Z" />,
  [es.header.audiences.KIDS]: <path d="m12 4 2.4 5 5.4.7-4 3.8 1 5.4L12 16.300l-4.8 2.6 1-5.4-4-3.8 5.4-.7Z" />,
  [es.header.season]: (
    <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v2m0 14v2m9-9h-2M5 12H3m15.4-6.4L17 7M7 17l-1.4 1.4m12.8 0L17 17M7 7 5.6 5.6" />
  ),
};

/** A text ready to be searched, as a chip. */
function SearchChip({ text, onLeave }: { text: string; onLeave: SearchPanelProps['onLeave'] }) {
  return (
    <Link
      className="search-chip"
      to={searchPath(text)}
      onClick={() => {
        onLeave(text);
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="6" />
        <path d="M15.5 15.5 20 20" />
      </svg>
      {text}
    </Link>
  );
}

/** The popular searches but those already above, among the visitor's own (T-E1-38). */
function PopularSearches({ recent, onLeave }: Pick<SearchPanelProps, 'onLeave'> & { recent: readonly string[] }) {
  const popular = POPULAR_SEARCHES.filter((text) => !recent.some((other) => sameSearch(other, text)));
  if (popular.length === 0) {
    return null;
  }
  return (
    <section>
      <h2>{messages.popular}</h2>
      <ul className="search-chips">
        {popular.map((text) => (
          <li key={text}>
            <SearchChip text={text} onLeave={onLeave} />
          </li>
        ))}
      </ul>
    </section>
  );
}

interface RecentSearchesProps extends Pick<SearchPanelProps, 'onLeave'> {
  recent: readonly string[];
  onChange: (recent: string[]) => void;
}

function RecentSearches({ recent, onChange, onLeave }: RecentSearchesProps) {
  if (recent.length === 0) {
    return null;
  }
  return (
    <section>
      <div className="search-heading">
        <h2>{messages.recent}</h2>
        <button
          type="button"
          className="search-forget-all"
          onClick={() => {
            onChange(forgetAllSearches());
          }}
        >
          {messages.forgetAll}
        </button>
      </div>
      <ul className="search-recent">
        {recent.map((text) => (
          <li key={text}>
            <Link
              to={searchPath(text)}
              onClick={() => {
                onLeave(text);
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 7v5l3 2M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5" />
              </svg>
              <span>{text}</span>
            </Link>
            <button
              type="button"
              aria-label={messages.forget(text)}
              onClick={() => {
                onChange(forgetSearch(text));
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 7l10 10M17 7L7 17" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The links of the header (UC-31) but "Todo", so an audience without products does not appear here either. */
function StoreSections({ onLeave }: Pick<SearchPanelProps, 'onLeave'>) {
  const links = useStoreLinks().filter(({ search }) => search !== '');
  return (
    <nav aria-label={messages.sections}>
      <h2>{messages.sections}</h2>
      <ul className="search-sections">
        {links.map((link) => (
          <li key={link.label}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {LINK_ICONS[link.label]}
            </svg>
            <StoreNavigationLink
              // The short name keeps every card of the grid on one line.
              link={link.label === es.header.season ? { ...link, label: es.header.seasonShort } : link}
              onChoose={() => {
                onLeave();
              }}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * "Lo más nuevo" (T-E1-38): the first products with stock of the listing's newest page (UC-01), in a row that scrolls
 * sideways. Asked for once the panel is open. Last in the panel and with its room kept, so nothing moves when they
 * arrive; without products, or if they fail, there is no row.
 */
function NewestRow({ onLeave }: Pick<SearchPanelProps, 'onLeave'>) {
  const listing = useQuery(newestPageQuery(undefined));
  const newest =
    listing.data?.status === 'listed' ? listing.data.items.filter((item) => !item.soldOut).slice(0, NEWEST_SHOWN) : [];
  if (!listing.isPending && newest.length === 0) {
    return null;
  }
  return (
    <section>
      <h2>{es.catalog.newest}</h2>
      <ul className="search-newest" aria-busy={listing.isPending}>
        {newest.map((item) => (
          <li key={item.slug}>
            <Link
              to={productPath(item.slug)}
              onClick={() => {
                onLeave();
              }}
            >
              <span className="search-newest-photo">
                {item.image !== null && (
                  <img src={item.image.src} srcSet={item.image.srcSet} sizes={`${String(NEWEST_PHOTO.width)}px`} {...NEWEST_PHOTO} alt="" loading="lazy" decoding="async" />
                )}
              </span>
              <span className="search-newest-name">{item.name}</span>
              <span className="search-newest-price">
                {item.priceVaries && <small>{es.catalog.fromPrice} </small>}
                {formatMoney(item.fromPriceCents)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FoundProduct({ item }: { item: Suggestion }) {
  return (
    <>
      <span className="search-photo">
        {item.image === null ? (
          <LazyChibi mood="idle" className="search-photo-chibi" />
        ) : (
          <img
            src={item.image.src}
            srcSet={item.image.srcSet}
            sizes={`${String(PHOTO_SIZE)}px`}
            width={PHOTO_SIZE}
            height={PHOTO_SIZE}
            alt=""
            loading="lazy"
            decoding="async"
          />
        )}
      </span>
      <span className="search-name">{item.name}</span>
      <span className="search-price">
        {item.priceVaries && <small>{es.catalog.fromPrice} </small>}
        {formatMoney(item.fromPriceCents)}
      </span>
      {item.soldOut && <span className="search-sold-out">{messages.soldOut}</span>}
    </>
  );
}

function Results({ items, text, listId, highlighted, onPick, onLeave }: Omit<SearchPanelProps, 'suggestions'> & { items: Suggestion[] }) {
  const query = searchText(text) ?? '';
  return (
    <>
      <ul id={listId} role="listbox" aria-label={messages.suggestions} className="search-results">
        {items.map((item, index) => (
          <li
            key={item.slug}
            id={`${listId}-${String(index)}`}
            role="option"
            aria-selected={index === highlighted}
            // Keeps the focus in the field, where the arrows and Enter work.
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={() => {
              onPick(item);
            }}
          >
            <FoundProduct item={item} />
          </li>
        ))}
      </ul>
      <Link
        className="search-all"
        to={searchPath(query)}
        onClick={() => {
          onLeave(query);
        }}
      >
        {messages.allResults}
      </Link>
    </>
  );
}

/** Rows of the size of the products, while the first ones are looked for. */
function ResultsSkeleton() {
  return (
    <ul className="search-results search-skeleton" aria-hidden="true">
      {Array.from({ length: SKELETON_ROWS }, (_, row) => (
        <li key={row}>
          <span className="search-photo" />
          <span className="search-skeleton-line" />
        </li>
      ))}
    </ul>
  );
}

/**
 * What is under the search field (T-E1-35, T-E1-38): before typing, the recent searches, the popular ones, the sections
 * of the store and the newest products; then up to 6 products with price and stock, or that there are none, with somewhere else to go.
 */
export function SearchPanel({ text, suggestions, listId, highlighted, onPick, onLeave }: SearchPanelProps) {
  const [recent, setRecent] = useState(readRecentSearches);
  const idle = suggestions.status === 'idle';
  if (suggestions.status === 'loading') {
    return <ResultsSkeleton />;
  }
  if (suggestions.status === 'error') {
    return (
      <div className="search-message" role="alert">
        <p>{messages.loadError}</p>
        <button type="button" className="btn btn-secondary" onClick={suggestions.retry}>
          {messages.retry}
        </button>
      </div>
    );
  }
  if (suggestions.status === 'found' && suggestions.items.length > 0) {
    return (
      <Results
        items={suggestions.items}
        text={text}
        listId={listId}
        highlighted={highlighted}
        onPick={onPick}
        onLeave={onLeave}
      />
    );
  }
  return (
    <div className="search-start">
      {suggestions.status === 'found' && (
        <div className="search-message">
          <LazyChibi mood="puzzled" pose="search" className="search-message-chibi" />
          <p className="search-message-title">{messages.nothing(suggestions.text)}</p>
          <p>{messages.nothingHint}</p>
        </div>
      )}
      {idle && <RecentSearches recent={recent} onChange={setRecent} onLeave={onLeave} />}
      <PopularSearches recent={idle ? recent : []} onLeave={onLeave} />
      <StoreSections onLeave={onLeave} />
      {idle && <NewestRow onLeave={onLeave} />}
    </div>
  );
}
