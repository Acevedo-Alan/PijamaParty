import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './Button.tsx';
import { useReturnFocus } from './useReturnFocus.ts';

interface ConfirmDialogProps {
  title: string;
  children?: ReactNode;
  confirm: string;
  cancel: string;
  /** What it does cannot be undone: the button is the danger one. */
  danger?: boolean;
  onConfirm: () => void;
  /** Escape, "Cancelar" or a press outside. */
  onCancel: () => void;
}

/** A question before an action (T-E8-45): a native modal dialog that opens on "Cancelar", or on its
 * `data-autofocus` field. Render it to open it; the focus returns to what opened it. */
export function ConfirmDialog({ title, children, confirm, cancel, danger = false, onConfirm, onCancel }: ConfirmDialogProps) {
  const titleId = useId();
  const textId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  useReturnFocus();

  useEffect(() => {
    const element = dialog.current;
    if (element !== null && !element.open) {
      element.showModal();
      (element.querySelector<HTMLElement>('[data-autofocus]') ?? cancelButton.current)?.focus();
    }
  }, []);

  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={children === undefined ? undefined : textId}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-border bg-card p-0 text-foreground shadow-overlay backdrop:bg-[rgb(74_58_58/0.4)]"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        // The backdrop is the dialog itself; its content is inside the box below.
        if (event.target === dialog.current) {
          onCancel();
        }
      }}
    >
      <div className="flex flex-col gap-4 p-5">
        <h2 id={titleId} className="m-0 text-lg leading-snug font-bold">
          {title}
        </h2>
        {children !== undefined && <div id={textId} className="text-sm text-muted-foreground">{children}</div>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button ref={cancelButton} onClick={onCancel}>
            {cancel}
          </Button>
          <Button
            className={danger ? 'border-transparent bg-destructive-strong text-primary-foreground hover:border-transparent hover:bg-destructive' : ''}
            variant={danger ? 'secondary' : 'primary'}
            onClick={onConfirm}
          >
            {confirm}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
