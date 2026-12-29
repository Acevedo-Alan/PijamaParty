import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { es } from '../i18n/es.ts';
import { PanelDialog } from './motion/PanelDialog.tsx';
import { useMediaQuery } from './useMediaQuery.ts';
import './StoreSelect.css';

/** Below it, the options rise from the bottom of the screen as a sheet. */
const SHEET_QUERY = '(max-width: 859px)';
/** Letters typed this close together search as one word. */
const TYPING_MS = 600;
/** The height the open menu needs under its field, or it opens upwards. */
const MENU_PX = 340;

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface StoreSelectProps<T extends string> {
  /** For the field's <label>. */
  id: string;
  /** The same words as the field's label: the title of the sheet. */
  title: string;
  options: readonly SelectOption<T>[];
  /** '' while nothing is chosen. */
  value: T | '';
  onChange: (value: T) => void;
  placeholder?: string;
  invalid?: boolean;
  required?: boolean;
  describedBy?: string | undefined;
  /** Lets the browser fill the field with a saved address: its name and its autocomplete token. */
  autofill?: { name: string; token: string };
}

function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * A select in the store's look (T-E7-159): a field that opens its options in a stitched menu under it or, on a phone,
 * in a sheet from the bottom. The select-only combobox of the WAI-ARIA patterns: the focus stays on the field (on the
 * list, in the sheet) and the arrows, Home, End or typed letters move through the options, Enter chooses and Escape
 * closes.
 */
export function StoreSelect<T extends string>({
  id,
  title,
  options,
  value,
  onChange,
  placeholder = '',
  invalid = false,
  required = false,
  describedBy,
  autofill,
}: StoreSelectProps<T>) {
  const listId = useId();
  const titleId = useId();
  const field = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const sheet = useMediaQuery(SHEET_QUERY);
  const [open, setOpen] = useState(false);
  const [upwards, setUpwards] = useState(false);
  const [active, setActive] = useState(0);
  const chosen = options.findIndex((option) => option.value === value);

  // The list belongs to a sheet that mounts with it: it takes the focus there, and the active option stays in sight.
  useEffect(() => {
    if (open && sheet) {
      list.current?.focus({ preventScroll: true });
    }
  }, [open, sheet]);
  useEffect(() => {
    if (open) {
      list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, active]);

  function show(at = Math.max(0, chosen)) {
    const box = field.current?.getBoundingClientRect();
    setUpwards(box !== undefined && window.innerHeight - box.bottom < MENU_PX && box.top > MENU_PX);
    setActive(at);
    setOpen(true);
  }

  function choose(index: number) {
    const option = options[index];
    setOpen(false);
    if (option !== undefined && option.value !== value) {
      onChange(option.value);
    }
  }

  /** The next option that starts with what was typed. */
  function search(letter: string) {
    const now = performance.now();
    const text = now - typed.current.at < TYPING_MS ? typed.current.text + plain(letter) : plain(letter);
    typed.current = { text, at: now };
    const from = open ? active : Math.max(0, chosen);
    // One letter goes past the current option; more letters keep it while it still matches.
    const order = options.map((_, index) => (from + index + (text.length === 1 ? 1 : 0)) % options.length);
    const found = order.find((index) => plain(options[index]?.label ?? '').startsWith(text));
    if (open) {
      setActive(found ?? active);
    } else {
      show(found);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    const last = options.length - 1;
    const letter = event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (letter) {
      event.preventDefault();
      search(event.key);
      return;
    }
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        show();
      }
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        setActive(Math.min(last, active + 1));
        break;
      case 'ArrowUp':
        setActive(Math.max(0, active - 1));
        break;
      case 'Home':
        setActive(0);
        break;
      case 'End':
        setActive(last);
        break;
      case 'Enter':
      case ' ':
        choose(active);
        break;
      case 'Tab':
        // The menu's focus never left the field, so it goes on to the next one with the option chosen, as natively.
        choose(active);
        return;
      case 'Escape':
        // Only the options: a panel around the field stays open.
        event.stopPropagation();
        setOpen(false);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  const optionId = (index: number) => `${listId}-${String(index)}`;
  const items = (
    <ul
      ref={list}
      id={listId}
      role="listbox"
      className="store-select-list"
      aria-label={title}
      tabIndex={sheet ? 0 : -1}
      aria-activedescendant={sheet ? optionId(active) : undefined}
      onKeyDown={sheet ? onKeyDown : undefined}
      // The focus stays where the keys are heard.
      onMouseDown={(event) => {
        event.preventDefault();
      }}
    >
      {options.map((option, index) => (
        <li
          key={option.value}
          id={optionId(index)}
          role="option"
          aria-selected={index === chosen}
          className={index === active ? 'store-select-option active' : 'store-select-option'}
          onPointerMove={(event) => {
            if (event.pointerType === 'mouse' && index !== active) {
              setActive(index);
            }
          }}
          onClick={() => {
            choose(index);
          }}
        >
          <span>{option.label}</span>
          <svg className="store-select-check" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </li>
      ))}
    </ul>
  );

  return (
    <div
      className="store-select"
      // Heard here and not by a panel around the field, which would follow the finger in the sheet.
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      onBlur={(event) => {
        if (!sheet && !event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={field}
        id={id}
        type="button"
        role="combobox"
        className={chosen < 0 ? 'store-select-field empty' : 'store-select-field'}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && !sheet ? optionId(active) : undefined}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        aria-describedby={describedBy}
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            show();
          }
        }}
        onKeyDown={onKeyDown}
      >
        {options[chosen]?.label ?? placeholder}
      </button>
      {autofill !== undefined && <Autofill {...autofill} options={options} value={value} onChange={onChange} field={field} />}
      {sheet ? (
        <PanelDialog
          open={open}
          from="bottom"
          className="store-select-sheet"
          labelledBy={titleId}
          onDismiss={() => {
            setOpen(false);
          }}
          onClosed={() => {
            field.current?.focus();
          }}
        >
          <div className="store-select-head">
            <h2 id={titleId}>{title}</h2>
            <button
              type="button"
              className="icon-btn"
              aria-label={es.select.close}
              onClick={() => {
                setOpen(false);
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          {items}
        </PanelDialog>
      ) : (
        open && <div className={upwards ? 'store-select-menu upwards' : 'store-select-menu'}>{items}</div>
      )}
    </div>
  );
}

/** A native select nobody sees nor reaches, only for the browser to fill it with a saved address. */
function Autofill<T extends string>({
  name,
  token,
  options,
  value,
  onChange,
  field,
}: Pick<StoreSelectProps<T>, 'options' | 'value' | 'onChange'> & {
  name: string;
  token: string;
  field: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <select
      className="store-select-autofill"
      name={name}
      autoComplete={token}
      tabIndex={-1}
      aria-hidden="true"
      value={value}
      onFocus={() => {
        field.current?.focus();
      }}
      onChange={(event) => {
        const option = options.find((each) => each.value === event.target.value);
        if (option !== undefined) {
          onChange(option.value);
        }
      }}
    >
      <option value="" />
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
