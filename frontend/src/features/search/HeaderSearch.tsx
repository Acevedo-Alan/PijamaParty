import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useLocation } from 'react-router';
import { useBackdropPress } from '../../components/motion/useBackdropPress.ts';
import { useVisibleViewport } from '../../components/useVisibleViewport.ts';
import { es } from '../../i18n/es.ts';
import { searchText } from '../catalog/listingCriteria.ts';
import { SearchScreen } from './SearchScreen.tsx';
import { loadSearchPanel } from './searchPanelLoader.ts';

/** The text of the results page shown, so the search repeats it; empty on any other page. */
function useShownText(): string {
  const { pathname, search } = useLocation();
  return pathname === '/buscar' ? (searchText(new URLSearchParams(search).get('q')) ?? '') : '';
}

export interface HeaderSearchHandle {
  open: () => void;
}

function reachFor() {
  void loadSearchPanel();
}

/**
 * The header search (UC-26, T-E1-35): what looks like a field from 960 px, and an icon below that, open the same
 * dialog, over the whole screen on a phone. Both buttons are rendered and CSS shows one. The dialog keeps the focus
 * inside and gives it back to the button; what is under its field is downloaded when the visitor reaches for it.
 * `ref` opens it from elsewhere in the header: the phone menu's own field (T-E7-140).
 */
export function HeaderSearch({ ref }: { ref?: Ref<HeaderSearchHandle> }) {
  const shownText = useShownText();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useVisibleViewport(dialog, open);

  function show() {
    void loadSearchPanel();
    setOpen(true);
    dialog.current?.showModal();
  }

  useImperativeHandle(ref, () => ({ open: show }));

  function close() {
    dialog.current?.close();
  }

  // T-E7-87: selecting the typed text and slipping onto the dim does not close it.
  const backdropPress = useBackdropPress(close);
  const reach = { onPointerEnter: reachFor, onFocus: reachFor };

  return (
    <div className="header-search">
      <button type="button" className="search-field" aria-label={es.search.open} aria-haspopup="dialog" onClick={show} {...reach}>
        <SearchIcon />
        <span className={shownText === '' ? 'search-field-hint' : undefined}>
          {shownText === '' ? es.search.placeholder : shownText}
        </span>
      </button>
      <button
        type="button"
        className="icon-btn search-trigger"
        aria-label={es.search.open}
        aria-haspopup="dialog"
        onClick={show}
        {...reach}
      >
        <SearchIcon />
      </button>
      <dialog
        ref={dialog}
        className="search-screen"
        aria-label={es.search.title}
        onClose={() => {
          setOpen(false);
        }}
        {...backdropPress}
      >
        {open && <SearchScreen initialText={shownText} onClose={close} />}
      </dialog>
    </div>
  );
}

export function SearchIcon() {
  return (
    <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="5.5" />
      <path d="M16 16l4 4" strokeLinecap="round" />
    </svg>
  );
}
