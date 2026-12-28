import { Ellipsis } from 'lucide-react';
import { createContext, use, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from './Button.tsx';
import { cn } from './cn.ts';

const CloseContext = createContext<(refocus: boolean) => void>(() => undefined);
const ITEM = '[role="menuitem"]';

interface MenuProps {
  /** What the button's menu is about, e.g. "Más acciones de Pijamas". */
  label: string;
  children: ReactNode;
}

/**
 * The "⋯" of a row or a card: its less frequent actions (T-E8-45), as the ARIA menu button pattern asks. It opens with
 * the focus on its first entry; the arrows, Inicio and Fin move, Escape closes it back on the button, and a press
 * outside or tabbing away closes it. It opens upward when it would not fit below.
 */
export function Menu({ label, children }: MenuProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [upward, setUpward] = useState(false);

  function close(refocus: boolean) {
    setOpen(false);
    if (refocus) {
      button.current?.focus();
    }
  }

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const menu = list.current;
    if (menu !== null) {
      const { bottom, height } = menu.getBoundingClientRect();
      setUpward(bottom > window.innerHeight && (button.current?.getBoundingClientRect().top ?? 0) > height + 70);
      menu.querySelector<HTMLElement>(ITEM)?.focus({ preventScroll: true });
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && box.current?.contains(event.target) !== true) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  function onKeyDown(event: KeyboardEvent) {
    const items = Array.from(list.current?.querySelectorAll<HTMLElement>(ITEM) ?? []);
    const at = items.findIndex((item) => item === document.activeElement);
    const step: Partial<Record<string, number>> = {
      ArrowDown: (at + 1) % items.length,
      ArrowUp: (at - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    const next = step[event.key];
    if (next !== undefined) {
      event.preventDefault();
      items[next]?.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    }
  }

  return (
    <div
      ref={box}
      className="relative inline-flex"
      onBlur={(event) => {
        if (open && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <Button
        ref={button}
        variant="ghost"
        size="icon"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          setUpward(false);
          setOpen(!open);
        }}
      >
        <Ellipsis aria-hidden="true" />
      </Button>
      {open && (
        <div
          ref={list}
          id={id}
          role="menu"
          tabIndex={-1}
          aria-label={label}
          className={cn(
            'absolute right-0 z-20 flex min-w-52 flex-col rounded-lg border border-border bg-card p-1 shadow-overlay',
            upward ? 'bottom-full mb-1' : 'top-full mt-1',
          )}
          onKeyDown={onKeyDown}
        >
          <CloseContext value={close}>{children}</CloseContext>
        </div>
      )}
    </div>
  );
}

const ENTRY =
  'flex! min-h-11 w-full flex-col items-start! justify-center! rounded-md border-0 bg-transparent px-3 py-1.5 text-left text-sm font-medium no-underline! ' +
  'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring';

interface MenuItemProps {
  onSelect: () => void;
  /** Why it cannot be chosen now: it stays, dimmed, and says it. */
  disabledReason?: string | undefined;
  disabled?: boolean;
  danger?: boolean;
  /** The action moves the focus itself (it opens a field or a dialog), so the button does not take it back. */
  movesFocus?: boolean;
  children: ReactNode;
}

export function MenuItem({ onSelect, disabledReason, disabled = false, danger = false, movesFocus = false, children }: MenuItemProps) {
  const close = use(CloseContext);
  const off = disabled || disabledReason !== undefined;
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      // Not `disabled`: the focus reaches it, so a screen reader says why it is off.
      aria-disabled={off}
      className={cn(
        ENTRY,
        off ? 'cursor-not-allowed text-muted-foreground' : danger ? 'cursor-pointer text-destructive-strong hover:bg-destructive-soft' : 'cursor-pointer text-foreground hover:bg-muted',
      )}
      onClick={() => {
        if (!off) {
          close(!movesFocus);
          onSelect();
        }
      }}
    >
      {children}
      {disabledReason !== undefined && <span className="text-xs font-normal">{disabledReason}</span>}
    </button>
  );
}

export function MenuLink({ to, state, children }: { to: string; state?: unknown; children: ReactNode }) {
  const close = use(CloseContext);
  return (
    <Link
      to={to}
      state={state}
      role="menuitem"
      tabIndex={-1}
      className={cn(ENTRY, 'text-foreground hover:bg-muted')}
      onClick={() => {
        close(false);
      }}
    >
      {children}
    </Link>
  );
}

/** A thin line that sets the last entry apart. */
export function MenuSeparator() {
  return <div role="separator" className="my-1 h-px bg-border" />;
}
