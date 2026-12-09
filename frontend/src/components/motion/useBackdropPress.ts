import { useRef, type MouseEvent, type PointerEvent } from 'react';

/**
 * A press on a modal dialog's dimmed page (T-E7-87): it closes only when it both started and ended there. A modal
 * `dialog` is its own backdrop, so a click whose target is the dialog itself landed on the dim; but a press that starts
 * inside the panel (selecting the coupon code) and is released on the dim also clicks the dialog, and must not close it.
 */
export function useBackdropPress(onPress: () => void) {
  const startedOnBackdrop = useRef(false);
  return {
    onPointerDown: (event: PointerEvent<HTMLDialogElement>) => {
      startedOnBackdrop.current = event.target === event.currentTarget;
    },
    onClick: (event: MouseEvent<HTMLDialogElement>) => {
      const started = startedOnBackdrop.current;
      startedOnBackdrop.current = false;
      if (started && event.target === event.currentTarget) {
        onPress();
      }
    },
  };
}
