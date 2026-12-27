import { useCallback } from 'react';
import { useIsPreview } from './previewMode.ts';

/** From this width a folding section can start open: there the card has room beside the photos. */
const COMPUTER = '(min-width: 1024px)';

/**
 * T-E7-137: a ref for a folding section that starts open on a computer's screen and closed on a smaller one, while
 * `open` allows it. It is set once, before the first paint: turning a tablet never closes what the visitor opened. The
 * width is the one of the section's own page, as the back office draws it in a frame (UC-50), where it follows the
 * change between phone and computer.
 */
export function useOpenOnComputer(open: boolean) {
  const preview = useIsPreview();
  return useCallback(
    (section: HTMLDetailsElement | null) => {
      const view = section?.ownerDocument.defaultView as Partial<Window> | null | undefined;
      // jsdom and some embedded browsers have no matchMedia: then it starts closed, as on a phone.
      const computer = view?.matchMedia?.(COMPUTER);
      if (section === null || computer === undefined) {
        return undefined;
      }
      const apply = () => {
        section.open = open && computer.matches;
      };
      apply();
      if (!preview) {
        return undefined;
      }
      computer.addEventListener('change', apply);
      return () => {
        computer.removeEventListener('change', apply);
      };
    },
    [open, preview],
  );
}
