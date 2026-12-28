import { Suspense, useId, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import { useNavigate } from 'react-router';
import { es } from '../../i18n/es.ts';
import { searchText } from '../catalog/listingCriteria.ts';
import { rememberSearch } from './recentSearches.ts';
import type { Suggestion } from './searchApi.ts';
import { LazySearchPanel } from './searchPanelLoader.ts';
import { searchPath } from './searchPath.ts';
import { isSearchable, useSuggestions } from './useSuggestions.ts';

/**
 * Inside the search dialog (UC-26, T-E1-35): the field, an ARIA combobox over the products found, and the panel under
 * it. The arrows move through the products, Enter opens the highlighted one or else the results page, and Escape
 * closes the dialog. The field is part of the page, so a phone opens its keyboard at once.
 */
export function SearchScreen({ initialText, onClose }: { initialText: string; onClose: () => void }) {
  const [text, setText] = useState(initialText);
  const [highlighted, setHighlighted] = useState(-1);
  const suggestions = useSuggestions(text);
  const navigate = useNavigate();
  const field = useRef<HTMLInputElement>(null);
  const listId = useId();
  const items = suggestions.status === 'found' ? suggestions.items : [];
  const active = items[highlighted];

  function leave(searched?: string) {
    if (searched !== undefined) {
      rememberSearch(searched);
    }
    onClose();
  }

  function pick(item: Suggestion) {
    leave(searchText(text));
    void navigate(`/producto/${item.slug}`);
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchText(text);
    if (active !== undefined) {
      pick(active);
    } else if (isSearchable(query)) {
      leave(query);
      void navigate(searchPath(query));
    }
  }

  function type(next: string) {
    setText(next);
    setHighlighted(-1);
  }

  function move(event: KeyboardEvent<HTMLInputElement>) {
    const count = items.length;
    if (event.key === 'Escape') {
      // Browsers empty a search field first, and only the next Escape would close the dialog.
      event.preventDefault();
      onClose();
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && count > 0) {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setHighlighted((current) => (current < 0 ? (step === 1 ? 0 : count - 1) : (current + step + count) % count));
    }
  }

  return (
    <div className="search-screen-body">
      <div className="search-screen-bar">
        <form role="search" className="search-box" onSubmit={submit}>
          <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="5.5" />
            <path d="M16 16l4 4" strokeLinecap="round" />
          </svg>
          <input
            ref={field}
            type="search"
            role="combobox"
            aria-label={es.search.label}
            aria-autocomplete="list"
            aria-expanded={items.length > 0}
            aria-controls={items.length > 0 ? listId : undefined}
            aria-activedescendant={active === undefined ? undefined : `${listId}-${String(highlighted)}`}
            placeholder={es.search.placeholder}
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="off"
            maxLength={400}
            // The dialog opens to type at once.
            autoFocus
            value={text}
            onChange={(event) => {
              type(event.target.value);
            }}
            onKeyDown={move}
          />
          {text !== '' && (
            <button
              type="button"
              className="search-clear"
              aria-label={es.search.clear}
              onClick={() => {
                type('');
                field.current?.focus();
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 7l10 10M17 7L7 17" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </form>
        <button type="button" className="icon-btn search-screen-close" aria-label={es.search.close} onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <p className="visually-hidden" role="status">
        {suggestions.status === 'found' && es.search.found(items.length)}
      </p>
      <div className="search-screen-scroll">
        <Suspense fallback={null}>
          <LazySearchPanel
            text={text}
            suggestions={suggestions}
            listId={listId}
            highlighted={highlighted}
            onPick={pick}
            onLeave={leave}
          />
        </Suspense>
      </div>
    </div>
  );
}
