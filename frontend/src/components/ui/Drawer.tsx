import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './Button.tsx';
import { useReturnFocus } from './useReturnFocus.ts';

interface DrawerProps {
  title: string;
  closeLabel: string;
  /** Escape, the X or a press outside. */
  onClose: () => void;
  children: ReactNode;
}

/**
 * A panel at the right of the screen, over the page (T-E8-47): a native modal dialog with its own scroll, the whole
 * screen on a phone. Render it to open it; the focus returns to what opened it.
 */
export function Drawer({ title, closeLabel, onClose, children }: DrawerProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useReturnFocus();

  useEffect(() => {
    if (dialog.current?.open === false) {
      dialog.current.showModal();
    }
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="mt-0 mr-0 mb-0 ml-auto h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain border-0 border-l border-border bg-card p-0 text-foreground shadow-overlay backdrop:bg-[rgb(74_58_58/0.4)] min-[640px]:w-[28rem]"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // The backdrop is the dialog itself; its content is inside the box below.
        if (event.target === dialog.current) {
          onClose();
        }
      }}
    >
      <div className="flex min-h-full flex-col gap-4 p-4 min-[640px]:p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="m-0 min-w-0 pt-2 text-lg leading-snug font-bold [overflow-wrap:anywhere]">
            {title}
          </h2>
          <Button variant="ghost" size="icon" aria-label={closeLabel} onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
