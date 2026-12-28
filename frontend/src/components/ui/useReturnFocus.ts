import { useLayoutEffect } from 'react';

/**
 * Gives the focus back to what had it when the component appeared, once it goes: a dialog that is taken out of the
 * page instead of closed leaves the focus nowhere. A layout effect, so it reads the focus before the dialog takes it.
 */
export function useReturnFocus() {
  useLayoutEffect(() => {
    const opener = document.activeElement;
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);
}
