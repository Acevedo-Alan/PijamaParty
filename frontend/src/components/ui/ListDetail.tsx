import { useEffect, useRef, type ComponentProps, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from './cn.ts';

const ROW = '[data-list-row]';

interface ListDetailProps {
  /** Which row is open, as its ListDetailRow's `rowKey`; null for none. */
  selected: string | null;
  /** Closes the detail: Escape, and what the page's "Volver" does. */
  onClose: () => void;
  /** Names the detail for screen readers, e.g. "Ficha del cliente". */
  detailLabel: string;
  /** The left side: the screen's title, its filters and its rows. */
  list: ReactNode;
  /** The right side: the open row's card, or an empty state while none is open. */
  detail: ReactNode;
  /** The list has more columns than its card needs: it takes the wider side while no row is open. */
  wideList?: boolean;
}

/**
 * A list and the card of its open row (T-E8-44), for any back-office screen that has both. From 1024 px side by side,
 * the card staying on screen while the list scrolls; below, one at a time, each on the whole screen. Which row is open
 * belongs to the address, so the page passes it in and "Atrás" works by itself. The up and down arrows move between the
 * rows, Enter opens one (each is a link) and Escape closes the card, the focus back on its row.
 */
export function ListDetail({ selected, onClose, detailLabel, list, detail, wideList = false }: ListDetailProps) {
  const listBox = useRef<HTMLDivElement>(null);
  const detailBox = useRef<HTMLElement>(null);
  const before = useRef(selected);

  useEffect(() => {
    const previous = before.current;
    before.current = selected;
    const box = listBox.current;
    if (previous === selected || box === null) {
      return;
    }
    if (selected === null) {
      const row = Array.from(box.querySelectorAll<HTMLElement>(ROW)).find((candidate) => candidate.dataset.listRow === previous);
      row?.focus();
      return;
    }
    // On a phone the card took the list's place: the focus and the top of the screen go to it.
    if (getComputedStyle(box).display === 'none') {
      window.scrollTo({ top: 0, behavior: 'instant' });
      detailBox.current?.focus({ preventScroll: true });
    } else if (detailBox.current !== null) {
      detailBox.current.scrollTop = 0;
    }
  }, [selected]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // An open menu or dialog, or a search field with text, uses the key itself.
    if (event.defaultPrevented || !(event.target instanceof HTMLElement) || !event.currentTarget.contains(event.target)) {
      return;
    }
    if (event.key === 'Escape') {
      if (selected !== null && !event.target.matches('input, select, textarea')) {
        onClose();
      }
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }
    const rows = Array.from(listBox.current?.querySelectorAll<HTMLElement>(ROW) ?? []);
    const at = rows.findIndex((row) => row === event.target);
    if (at !== -1) {
      event.preventDefault();
      rows[event.key === 'ArrowDown' ? at + 1 : at - 1]?.focus();
    }
  }

  return (
    <div
      className={cn(
        'grid items-start gap-4',
        wideList && selected === null
          ? 'min-[1024px]:grid-cols-[minmax(0,1fr)_208px]'
          : 'min-[1024px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]',
      )}
      onKeyDown={onKeyDown}
    >
      <div ref={listBox} className={cn('flex min-w-0 flex-col gap-4', selected !== null && 'max-[1023px]:hidden')}>
        {list}
      </div>
      <section
        ref={detailBox}
        aria-label={detailLabel}
        tabIndex={-1}
        className={cn(
          'min-w-0 outline-none min-[1024px]:sticky min-[1024px]:top-[calc(var(--admin-header-height)+17px)]',
          'min-[1024px]:max-h-[calc(100dvh-var(--admin-header-height)-34px)] min-[1024px]:overflow-y-auto min-[1024px]:overscroll-contain',
          selected === null && 'max-[1023px]:hidden',
        )}
      >
        {detail}
      </section>
    </div>
  );
}

/** The rows' list: one card, thin lines between the rows. */
export function ListDetailRows({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      className={cn('m-0 list-none overflow-hidden rounded-xl border border-border bg-card p-0 shadow-card', className)}
      {...props}
    />
  );
}

interface ListDetailRowProps {
  rowKey: string;
  open: boolean;
  to: ComponentProps<typeof Link>['to'];
  onOpen?: ComponentProps<typeof Link>['onClick'];
  className?: string;
  children: ReactNode;
}

/** A row, a link to itself open: the whole of it answers, and it can be opened in another tab. */
export function ListDetailRow({ rowKey, open, to, onOpen, className, children }: ListDetailRowProps) {
  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        to={to}
        {...(onOpen === undefined ? {} : { onClick: onOpen })}
        preventScrollReset
        data-list-row={rowKey}
        {...(open ? { 'aria-current': true } : {})}
        className={cn(
          'flex! min-h-14 w-full items-center gap-3 border-l-[3px] border-transparent px-3 py-2.5 text-foreground no-underline! transition-colors duration-[var(--dur-fast)]',
          'hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring',
          open && 'border-l-primary! bg-accent hover:bg-accent',
          className,
        )}
      >
        {children}
      </Link>
    </li>
  );
}
