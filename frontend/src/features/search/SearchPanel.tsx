import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { searchText } from '../catalog/listingCriteria.ts';
import { POPULAR_SEARCHES } from './popularSearches.ts';
import { forgetAllSearches, forgetSearch, readRecentSearches } from './recentSearches.ts';
import type { Suggestion } from './searchApi.ts';
import { searchPath } from './searchPath.ts';
import { StoreNavigationLink, useStoreLinks } from './StoreNavigation.tsx';
import type { Suggestions } from './useSuggestions.ts';
import './searchPanel.css';

const messages = es.search;
/** The box of each photo, in CSS px: also its `width` and `height`, so nothing moves when it arrives. */
const PHOTO_SIZE = 56;
const SKELETON_ROWS = 4;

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
      {text}
    </Link>
  );
}

function PopularSearches({ onLeave }: Pick<SearchPanelProps, 'onLeave'>) {
  return (
    <section>
      <h2>{messages.popular}</h2>
      <ul className="search-chips">
        {POPULAR_SEARCHES.map((text) => (
          <li key={text}>
            <SearchChip text={text} onLeave={onLeave} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function RecentSearches({ onLeave }: Pick<SearchPanelProps, 'onLeave'>) {
  const [recent, setRecent] = useState(readRecentSearches);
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
            setRecent(forgetAllSearches());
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
                setRecent(forgetSearch(text));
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
              link={link}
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
 * What is under the search field (T-E1-35): before typing, popular and recent searches and the sections of the store;
 * then up to 6 products with price and stock, or that there are none, with somewhere else to go.
 */
export function SearchPanel({ text, suggestions, listId, highlighted, onPick, onLeave }: SearchPanelProps) {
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
      {suggestions.status === 'idle' && <RecentSearches onLeave={onLeave} />}
      <PopularSearches onLeave={onLeave} />
      <StoreSections onLeave={onLeave} />
    </div>
  );
}
