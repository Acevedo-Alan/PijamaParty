import { type PointerEvent, type RefObject, useRef } from 'react';

/** Let go past this share of the sheet's height, or this fast (px per ms) after a short way, and it closes. */
const CLOSE_SHARE = 1 / 4;
const FLICK_SPEED = 0.5;
const FLICK_MIN_PX = 30;

interface Drag {
  pointerId: number;
  startY: number;
  startTime: number;
  offset: number;
}

function place(sheet: HTMLElement, offset: number, animate: boolean) {
  sheet.style.transition = animate ? 'translate var(--dur-base) var(--ease-out)' : 'none';
  sheet.style.translate = offset === 0 ? '' : `0 ${String(offset)}px`;
}

/**
 * T-E7-128: a sheet that rises from the bottom follows a finger that drags it down by its handle, and closes when let
 * go past a quarter of its height or with a flick; otherwise it springs back. As useSwipeToClose, it moves with
 * `translate`, apart from the slide's `transform`. Only the handle drags: the rest of the sheet scrolls.
 */
export function useDragDownToClose(sheet: RefObject<HTMLElement | null>, onClose: () => void) {
  const drag = useRef<Drag | null>(null);
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || (event.target as Element).closest('button') !== null) {
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { pointerId: event.pointerId, startY: event.clientY, startTime: event.timeStamp, offset: 0 };
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (drag.current?.pointerId === event.pointerId && sheet.current !== null) {
        drag.current.offset = Math.max(0, event.clientY - drag.current.startY);
        place(sheet.current, drag.current.offset, false);
      }
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const current = drag.current;
      drag.current = null;
      if (current?.pointerId !== event.pointerId || sheet.current === null) {
        return;
      }
      const speed = current.offset / Math.max(1, event.timeStamp - current.startTime);
      if (
        current.offset > sheet.current.offsetHeight * CLOSE_SHARE ||
        (speed > FLICK_SPEED && current.offset > FLICK_MIN_PX)
      ) {
        onClose();
      } else {
        place(sheet.current, 0, true);
      }
    },
    onPointerCancel: () => {
      drag.current = null;
      if (sheet.current !== null) {
        place(sheet.current, 0, true);
      }
    },
  };
}
