import { useRef, type PointerEvent } from 'react';

/** How far a finger moves before the gesture is read as a swipe or as the panel's own scroll. */
const DECIDE_PX = 10;
/** Let go past this share of the panel's width, and it closes. */
const CLOSE_SHARE = 1 / 3;
/** Or let go this fast toward the edge (px per ms), past a short distance: a flick. */
const FLICK_SPEED = 0.5;
const FLICK_MIN_PX = 30;

interface Drag {
  pointerId: number;
  startX: number;
  startY: number;
  startTime: number;
  /** Undecided until the finger moved DECIDE_PX; then a swipe of the panel, or a scroll that is left alone. */
  mode: 'undecided' | 'swipe' | 'scroll';
  offset: number;
}

/** Moves the panel by the CSS `translate` property; animated when it springs back. */
function place(panel: HTMLElement, offset: number, animate: boolean) {
  panel.style.transition = animate ? 'translate var(--dur-base) var(--ease-out)' : 'none';
  panel.style.translate = offset === 0 ? '' : `${String(offset)}px 0`;
}

/** After a swipe the finger's lift must not also press what it started on (a link, a button). */
function swallowNextClick(panel: HTMLElement) {
  const swallow = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  panel.addEventListener('click', swallow, { capture: true, once: true });
  // A lift that clicks nothing leaves nothing behind.
  window.setTimeout(() => {
    panel.removeEventListener('click', swallow, { capture: true });
  }, 0);
}

export interface SwipeToCloseHandlers {
  onPointerDown?: (event: PointerEvent<HTMLElement>) => void;
  onPointerMove?: (event: PointerEvent<HTMLElement>) => void;
  onPointerUp?: (event: PointerEvent<HTMLElement>) => void;
  onPointerCancel?: (event: PointerEvent<HTMLElement>) => void;
}

/**
 * T-E7-90: a side panel follows a finger dragged toward its own edge and closes when let go past a third of its width
 * or with a flick; otherwise it springs back. It moves with the CSS `translate` property, apart from the `transform`
 * the slide animates, so closing slides on from where the finger left it. Touch and pen only: a mouse keeps the close
 * button, Escape and the dim. A drag that starts vertical is the panel's scroll and does nothing. A panel from the
 * bottom has no swipe: its drag down would be its own scroll.
 */
export function useSwipeToClose(from: 'left' | 'right' | 'bottom', onClose: () => void): SwipeToCloseHandlers {
  const drag = useRef<Drag | null>(null);
  if (from === 'bottom') {
    return {};
  }
  // The edge it closes toward: the right panel to the right (+), the left ones to the left (−).
  const sign = from === 'right' ? 1 : -1;

  return {
    onPointerDown: (event) => {
      if (event.pointerType === 'mouse' || !event.isPrimary) {
        return;
      }
      drag.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startTime: event.timeStamp,
        mode: 'undecided',
        offset: 0,
      };
    },
    onPointerMove: (event) => {
      const current = drag.current;
      if (current?.pointerId !== event.pointerId || current.mode === 'scroll') {
        return;
      }
      const dx = event.clientX - current.startX;
      const dy = event.clientY - current.startY;
      if (current.mode === 'undecided') {
        if (Math.abs(dx) < DECIDE_PX && Math.abs(dy) < DECIDE_PX) {
          return;
        }
        current.mode = Math.abs(dx) > Math.abs(dy) && Math.sign(dx) === sign ? 'swipe' : 'scroll';
        if (current.mode === 'scroll') {
          return;
        }
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      // Only toward the edge: pulled back the other way it stops at its place.
      current.offset = sign * Math.max(0, sign * dx);
      place(event.currentTarget, current.offset, false);
    },
    onPointerUp: (event) => {
      const current = drag.current;
      drag.current = null;
      if (current?.pointerId !== event.pointerId || current.mode !== 'swipe') {
        return;
      }
      const panel = event.currentTarget;
      swallowNextClick(panel);
      const distance = Math.abs(current.offset);
      const speed = distance / Math.max(1, event.timeStamp - current.startTime);
      if (distance > panel.offsetWidth * CLOSE_SHARE || (speed > FLICK_SPEED && distance > FLICK_MIN_PX)) {
        onClose();
      } else {
        place(panel, 0, true);
      }
    },
    onPointerCancel: (event) => {
      if (drag.current?.mode === 'swipe') {
        place(event.currentTarget, 0, true);
      }
      drag.current = null;
    },
  };
}
