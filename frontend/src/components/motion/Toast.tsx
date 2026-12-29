import { AnimatePresence, m } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { duration, ease } from '../../styles/motion.ts';
import { useToasts, type ShownToast, type ToastKind } from './ToastContext.tsx';
import { useActionMotion } from './useActionMotion.ts';
import './Toast.css';

/** How long a notice stays: as long as "Deshacer" can be pressed; an error, a little longer. */
export const TOAST_MS = 6000;
export const TOAST_ERROR_MS = 10_000;

/** Past this many characters, a notice's text takes its whole width and the button goes under it, so it fits two lines. */
const LONG_TEXT = 46;

/** A finger that drags a notice this far sideways, or flicks it, sends it away. */
const SWIPE_AWAY_PX = 80;
const DECIDE_PX = 8;

const DRAWINGS: Record<ToastKind, string> = {
  removed: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.5 10.5v6M13.5 10.5v6',
  added: 'M5 8h14l-1 12H6zM9 8V6.5a3 3 0 0 1 6 0V8',
  error: 'M12 4.5L21 19.5H3zM12 10v4.5M12 17v.2',
  info: 'M12 3.5a8.5 8.5 0 1 1 0 17a8.5 8.5 0 0 1 0-17M12 11v5M12 8v.2',
};

/** The time left, which stops while the pointer or the focus is on the notice and then goes on from there. */
function useCountdown(ms: number, held: boolean, onEnd: () => void) {
  const left = useRef(ms);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  }, [onEnd]);
  useEffect(() => {
    if (held) {
      return undefined;
    }
    const started = performance.now();
    const timer = setTimeout(() => {
      end.current();
    }, left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(0, left.current - (performance.now() - started));
    };
  }, [held]);
}

/** Sideways, either way, with a finger. The events stop here, so the panel under the notice does not follow them too. */
function useSwipeAway(onAway: () => void) {
  const start = useRef<{ x: number; time: number } | null>(null);
  const move = (element: HTMLElement, dx: number, animate = false) => {
    element.style.transition = animate ? 'translate var(--dur-base) var(--ease-out)' : 'none';
    element.style.translate = dx === 0 ? '' : `${String(dx)}px 0`;
  };
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      event.stopPropagation();
      start.current = event.pointerType === 'mouse' || !event.isPrimary ? null : { x: event.clientX, time: event.timeStamp };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      event.stopPropagation();
      const dx = event.clientX - (start.current?.x ?? event.clientX);
      if (Math.abs(dx) >= DECIDE_PX) {
        event.currentTarget.setPointerCapture(event.pointerId);
        move(event.currentTarget, dx);
      }
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      event.stopPropagation();
      const from = start.current;
      start.current = null;
      if (from === null) {
        return;
      }
      const dx = event.clientX - from.x;
      const flick = Math.abs(dx) > DECIDE_PX * 3 && Math.abs(dx) / Math.max(1, event.timeStamp - from.time) > 0.5;
      if (Math.abs(dx) > SWIPE_AWAY_PX || flick) {
        onAway();
      } else {
        move(event.currentTarget, 0, true);
      }
    },
    onPointerCancel(event: PointerEvent<HTMLElement>) {
      event.stopPropagation();
      start.current = null;
      move(event.currentTarget, 0, true);
    },
  };
}

function ToastCard({ toast, onDismiss }: { toast: ShownToast; onDismiss: (id: number, hadFocus: boolean) => void }) {
  const { kind, text, image, action } = toast;
  const card = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const held = hovered || focused;
  const ms = kind === 'error' ? TOAST_ERROR_MS : TOAST_MS;
  const dismiss = () => {
    onDismiss(toast.id, card.current?.contains(document.activeElement) === true);
  };
  useCountdown(ms, held, dismiss);
  const swipe = useSwipeAway(dismiss);
  const motion = useActionMotion({
    hidden: { y: 28, opacity: 0 },
    shown: { y: 0, opacity: 1 },
    transition: { duration: duration.panel, ease: ease.pop },
  });

  return (
    <m.div
      {...motion}
      {...swipe}
      ref={card}
      className={`toast ${kind}${text.length > LONG_TEXT ? ' long' : ''}`}
      data-held={held ? '' : undefined}
      onPointerEnter={() => {
        setHovered(true);
      }}
      onPointerLeave={() => {
        setHovered(false);
      }}
      onFocus={() => {
        setFocused(true);
      }}
      onBlur={(event) => {
        setFocused(event.currentTarget.contains(event.relatedTarget));
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          // Only the notice: the panel around it stays open.
          event.preventDefault();
          event.stopPropagation();
          dismiss();
        }
      }}
    >
      {image === undefined ? (
        <svg className="toast-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d={DRAWINGS[kind]} />
        </svg>
      ) : (
        <img className="toast-photo" src={image.src} srcSet={image.srcSet} sizes="40px" alt="" />
      )}
      <p className="toast-text">{text}</p>
      {action !== undefined && (
        <button
          type="button"
          className="toast-action"
          aria-label={action.accessibleName}
          onClick={() => {
            dismiss();
            action.onPress();
          }}
        >
          {action.label}
        </button>
      )}
      {action !== undefined && (
        <span className="toast-thread" aria-hidden="true" style={{ '--toast-ms': `${String(ms)}ms` } as CSSProperties}>
          <span />
        </span>
      )}
    </m.div>
  );
}

/**
 * The store's notices (T-E7-157): stitched cream cards at the bottom of the open panel, or of the page, never over a
 * header. They come up in answer to an action and leave by themselves, with Escape or swiped sideways; the time waits
 * while the pointer or the focus is on them. The region stays on the page, so screen readers announce what enters it.
 */
export function ToastStack({ className, onFocusLost }: { className?: string; onFocusLost?: () => void }) {
  const { toasts, dismiss } = useToasts();
  return (
    <div className={className === undefined ? 'toast-region' : `toast-region ${className}`} aria-live="polite">
      <AnimatePresence>
        {toasts.map((toast) => (
          <ToastCard
            key={toast.id}
            toast={toast}
            onDismiss={(id, hadFocus) => {
              dismiss(id);
              if (hadFocus) {
                onFocusLost?.();
              }
            }}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
