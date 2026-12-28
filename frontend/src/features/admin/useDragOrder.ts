import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

/** How near the window's edge a dragged row makes the page scroll, and how fast. */
const EDGE = 90;
const SCROLL_STEP = 12;

interface Drag {
  from: number;
  to: number;
  /** How far the row is from its place, in pixels. */
  offset: number;
  /** The dragged row's height: what the others move by to make room. */
  height: number;
}

/**
 * Dragging a row of a list to another place by its handle (T-E8-45), with a mouse, a pen or a finger; the menu's
 * "Subir" and "Bajar" are the way without dragging. The page scrolls near its edges, and Escape or a lost pointer
 * leaves everything as it was. `onDrop` gets the row's place and the new one, once, when they differ.
 */
export function useDragOrder(list: RefObject<HTMLElement | null>, onDrop: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  function onPointerDown(event: ReactPointerEvent<HTMLElement>, from: number) {
    if (event.button !== 0 || list.current === null) {
      return;
    }
    event.preventDefault();
    const handle = event.currentTarget;
    const { pointerId } = event;
    handle.setPointerCapture(pointerId);
    // The rows' middles on the page, before anything moves.
    const rows = Array.from(list.current.children, (row) => row.getBoundingClientRect());
    const middles = rows.map((row) => row.top + row.height / 2 + window.scrollY);
    const height = rows[from]?.height ?? 0;
    const start = event.clientY + window.scrollY;
    let pointer = event.clientY;
    let to = from;

    const place = () => {
      const offset = pointer + window.scrollY - start;
      const middle = (middles[from] ?? 0) + offset;
      to = middles.filter((other, index) => index !== from && other < middle).length;
      setDrag({ from, to, offset, height });
    };
    const scroll = window.setInterval(() => {
      const step = pointer < EDGE ? -SCROLL_STEP : pointer > window.innerHeight - EDGE ? SCROLL_STEP : 0;
      if (step !== 0) {
        window.scrollBy(0, step);
        place();
      }
    }, 16);
    const onMove = (move: PointerEvent) => {
      pointer = move.clientY;
      place();
    };
    const end = () => {
      window.clearInterval(scroll);
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', end);
      window.removeEventListener('keydown', onKey);
      stop.current = null;
      setDrag(null);
    };
    const onUp = () => {
      end();
      if (to !== from) {
        onDrop(from, to);
      }
    };
    const onKey = (key: KeyboardEvent) => {
      if (key.key === 'Escape') {
        end();
      }
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', end);
    window.addEventListener('keydown', onKey);
    stop.current = end;
    setDrag({ from, to, offset: 0, height });
  }

  /** How far a row is drawn from its place while something is dragged. */
  function offsetOf(index: number): number {
    if (drag === null) {
      return 0;
    }
    if (index === drag.from) {
      return drag.offset;
    }
    if (index > drag.from && index <= drag.to) {
      return -drag.height;
    }
    return index < drag.from && index >= drag.to ? drag.height : 0;
  }

  return { dragged: drag?.from ?? null, onPointerDown, offsetOf };
}
