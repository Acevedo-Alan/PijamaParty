import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { m, type Transition } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgetMotionPreference, preferReducedMotion } from '../../test/reducedMotion.ts';
import { Collapsible } from '../Collapsible.tsx';
import { MotionProvider, useMotionReady } from './MotionProvider.tsx';
import { PanelDialog } from './PanelDialog.tsx';
import { staggered, useEntranceMotion } from './useActionMotion.ts';
import { TOAST_MS, ToastStack } from './Toast.tsx';
import { ToastProvider, useToasts } from './ToastContext.tsx';

function ReadyMark() {
  return useMotionReady() ? <span data-testid="motion-ready" /> : null;
}

/** Renders inside the app's MotionProvider and waits until its animation features have loaded. */
async function renderAnimated(ui: ReactNode) {
  const view = render(
    <MotionProvider>
      <ReadyMark />
      {ui}
    </MotionProvider>,
  );
  await screen.findByTestId('motion-ready');
  return view;
}

function Panel({ from = 'right', onClosed }: { from?: 'left' | 'right'; onClosed?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Abrir
      </button>
      <PanelDialog
        open={open}
        from={from}
        className="test-panel"
        labelledBy="panel-title"
        onDismiss={() => {
          setOpen(false);
        }}
        {...(onClosed === undefined ? {} : { onClosed })}
      >
        <h2 id="panel-title">Panel</h2>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
          }}
        >
          Cerrar
        </button>
      </PanelDialog>
    </>
  );
}

const undo = vi.fn();

function ShowNotice({ kind = 'removed' }: { kind?: 'removed' | 'info' }) {
  const { show } = useToasts();
  return (
    <button
      type="button"
      onClick={() => {
        show({ kind, text: 'Sacaste Pijama Luna del carrito', ...(kind === 'info' ? {} : { action: { label: 'Deshacer', onPress: undo } }) });
      }}
    >
      Mostrar
    </button>
  );
}

/** A notice opened by a button, as after an action: by then Motion has loaded. */
function Notice({ kind }: { kind?: 'removed' | 'info' }) {
  return (
    <ToastProvider>
      <ShowNotice {...(kind === undefined ? {} : { kind })} />
      <ToastStack />
    </ToastProvider>
  );
}

// fireEvent, not userEvent: the styles are read in the same tick, before Motion's first frame moves them.
const showNotice = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Mostrar' }));
  return screen.getByText('Sacaste Pijama Luna del carrito').parentElement;
};

const openPanel = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
  return screen.getByRole('dialog', { name: 'Panel' });
};

describe('side panels (E7 motion)', () => {
  afterEach(() => {
    forgetMotionPreference();
  });

  it('given Motion not loaded yet, when a panel opens, then it shows in place, unanimated', () => {
    render(<Panel />);

    const dialog = openPanel();

    expect(dialog).toHaveAttribute('open');
    expect(dialog.style.transform).toMatch(/^(none)?$/);
    expect(dialog.style.opacity).not.toBe('0');
  });

  it('given motion allowed, when the panels open, then each slides from its own edge', async () => {
    preferReducedMotion(false);
    await renderAnimated(<Panel />);

    expect(openPanel().style.transform).toBe('translateX(100%)');
  });

  it('given motion allowed, when a left panel opens, then it slides from the left edge', async () => {
    preferReducedMotion(false);
    await renderAnimated(<Panel from="left" />);

    expect(openPanel().style.transform).toBe('translateX(-100%)');
  });

  it('given reduced motion, when a panel opens, then it only fades in and nothing translates', async () => {
    preferReducedMotion(true);
    await renderAnimated(<Panel />);

    const dialog = openPanel();

    expect(dialog.style.transform).toMatch(/^(none)?$/);
    expect(dialog.style.opacity).toBe('0');
  });

  it('given an open panel, when closed, then the overlay fades while it slides and the dialog closes at the end', async () => {
    preferReducedMotion(false);
    const onClosed = vi.fn();
    await renderAnimated(<Panel onClosed={onClosed} />);
    const dialog = openPanel();

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    expect(dialog).toHaveClass('closing');
    expect(onClosed).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(onClosed).toHaveBeenCalledOnce();
    });
    expect(dialog).not.toHaveAttribute('open');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('given a browser that sends "close" once the panel has left the page, when it closes, then who opened it is still told, once (T-E7-140)', async () => {
    const onClosed = vi.fn();
    vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function close(this: HTMLDialogElement) {
      this.removeAttribute('open');
      setTimeout(() => this.dispatchEvent(new Event('close')), 20);
    });
    render(<Panel onClosed={onClosed} />);
    openPanel();

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    await waitFor(() => {
      expect(onClosed).toHaveBeenCalledOnce();
    });
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(onClosed).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });

  it('given an open panel, when Escape is pressed, then the panel slides out instead of closing at once', async () => {
    render(<Panel />);
    const dialog = openPanel();
    const cancel = new Event('cancel', { cancelable: true });

    fireEvent(dialog, cancel);

    expect(cancel.defaultPrevented).toBe(true);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});

describe('notice (E7 motion)', () => {
  afterEach(() => {
    forgetMotionPreference();
  });

  it('given a notice with an action, when shown, then screen readers get it and its only button is the action, which also closes it (T-E7-157)', async () => {
    undo.mockClear();
    render(<Notice />);

    const notice = showNotice();

    expect(notice?.parentElement).toHaveAttribute('aria-live', 'polite');
    expect(within(notice as HTMLElement).getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(undo).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(notice).not.toBeInTheDocument();
    });
  });

  it('given a notice, when its time passes, then it leaves; resting the pointer on it stops the time and does not start it over (T-E7-157)', () => {
    vi.useFakeTimers();
    render(<Notice />);
    const notice = showNotice() as HTMLElement;
    const pass = (ms: number) => {
      act(() => {
        vi.advanceTimersByTime(ms);
      });
    };

    pass(TOAST_MS - 1000);
    fireEvent.pointerEnter(notice);
    expect(notice).toHaveAttribute('data-held');
    pass(TOAST_MS * 2);
    expect(notice).toBeInTheDocument();
    fireEvent.pointerLeave(notice);
    pass(900);
    expect(notice).toBeInTheDocument();
    pass(200);
    vi.useRealTimers();

    return waitFor(() => {
      expect(notice).not.toBeInTheDocument();
    });
  });

  it('given a notice, when Escape is pressed on it or a finger swipes it sideways, then it leaves; a small drag brings it back (T-E7-157)', async () => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    render(<Notice />);
    fireEvent.keyDown(within(showNotice() as HTMLElement).getByRole('button'), { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByText('Sacaste Pijama Luna del carrito')).not.toBeInTheDocument();
    });

    const notice = showNotice() as HTMLElement;
    const drag = (dx: number) => {
      const touch = { pointerId: 3, pointerType: 'touch', isPrimary: true };
      fireEvent.pointerDown(notice, { ...touch, clientX: 100 });
      fireEvent.pointerMove(notice, { ...touch, clientX: 100 + dx });
      fireEvent.pointerUp(notice, { ...touch, clientX: 100 + dx });
    };
    drag(12);
    expect(notice.style.translate).toBe('');
    drag(140);
    await waitFor(() => {
      expect(notice).not.toBeInTheDocument();
    });
  });

  it('given a notice without an action, when shown, then it has no countdown (T-E7-157)', () => {
    render(<Notice kind="info" />);

    expect(showNotice()?.querySelector('.toast-thread')).toBeNull();
  });

  it('given motion allowed, when the notice appears, then it comes up from below', async () => {
    preferReducedMotion(false);
    await renderAnimated(<Notice />);

    const notice = showNotice();

    expect(notice?.style.transform).toBe('translateY(28px)');
    expect(notice?.style.opacity).toBe('0');
  });

  it('given reduced motion, when the notice appears, then it only fades in', async () => {
    preferReducedMotion(true);
    await renderAnimated(<Notice />);

    const notice = showNotice();

    expect(notice?.style.transform).toMatch(/^(none)?$/);
    expect(notice?.style.opacity).toBe('0');
  });

  it('given no notice, when the page shows, then its region waits empty', () => {
    render(<Notice />);

    expect(document.querySelector('.toast-region')).toBeEmptyDOMElement();
  });
});

describe('collapsible section (E7 motion)', () => {
  it('given a closed section, when its title is pressed, then it opens and its content can be reached', async () => {
    render(
      <Collapsible title="Composición">
        <a href="/faq">Cambios y devoluciones</a>
      </Collapsible>,
    );
    const toggle = screen.getByRole('button', { name: 'Composición' });
    const panel = document.getElementById(toggle.getAttribute('aria-controls') ?? '');

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveAttribute('inert');
    expect(screen.queryByRole('link', { name: 'Cambios y devoluciones' })).not.toBeInTheDocument();

    await userEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(panel).not.toHaveAttribute('inert');
    expect(screen.getByRole('link', { name: 'Cambios y devoluciones' })).toBeVisible();

    await userEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveAttribute('inert');
  });
});

/** Three items that join the page on a button press, as cards after "Ver más" or the links of the opened menu. */
function Entering({ from }: { from?: 'below' | 'left' }) {
  const [shown, setShown] = useState(false);
  const entrance = useEntranceMotion(from);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setShown(true);
        }}
      >
        Sumar
      </button>
      {shown && (
        <ul>
          {['Uno', 'Dos', 'Tres'].map((label, index) => (
            <m.li key={label} {...staggered(entrance, index)}>
              {label}
            </m.li>
          ))}
        </ul>
      )}
    </>
  );
}

const addItems = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Sumar' }));
  return screen.getByText('Uno');
};

describe('entrances (T-E7-17)', () => {
  afterEach(forgetMotionPreference);

  it('given Motion not loaded yet, when items join the page, then they show in place', () => {
    render(<Entering />);

    const item = addItems();

    expect(item.style.transform).toMatch(/^(none)?$/);
    expect(item.style.opacity).not.toBe('0');
  });

  it('given motion allowed, when items join the page, then they rise 12 px and fade in', async () => {
    preferReducedMotion(false);
    await renderAnimated(<Entering />);

    const item = addItems();

    expect(item.style.transform).toBe('translateY(12px)');
    expect(item.style.opacity).toBe('0');
  });

  it('given motion allowed, when the menu links come in, then they come from the left', async () => {
    preferReducedMotion(false);
    await renderAnimated(<Entering from="left" />);

    expect(addItems().style.transform).toBe('translateX(-12px)');
  });

  it('given reduced motion, when items join the page, then they only fade in', async () => {
    preferReducedMotion(true);
    await renderAnimated(<Entering />);

    const item = addItems();

    expect(item.style.transform).toMatch(/^(none)?$/);
    expect(item.style.opacity).toBe('0');
  });

  it('given a staggered entrance, when its items are counted, then each starts 40 ms later, at most 6 steps', () => {
    const motion: { transition: Transition } = { transition: { duration: 0.24 } };

    expect([0, 1, 2, 6, 20].map((step) => staggered(motion, step).transition.delay)).toEqual([
      0, 0.04, 0.08, 0.24, 0.24,
    ]);
    expect(staggered(motion, 3).transition.duration).toBe(0.24);
  });
});
