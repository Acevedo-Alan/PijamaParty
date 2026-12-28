import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { PanelDialog } from '../../components/motion/PanelDialog.tsx';
import { useVisibleViewport } from '../../components/useVisibleViewport.ts';
import './AccountSheet.css';

interface AccountSheetProps {
  open: boolean;
  labelledBy: string;
  onDismiss: () => void;
  onClosed: () => void;
  children: ReactNode;
}

/**
 * T-E7-142: the panel that rises from the bottom to edit something of the account without leaving the page. A modal
 * dialog: it keeps the focus inside, and Escape, "Atrás" or a tap outside closes it. It stays over the keyboard.
 */
export function AccountSheet({ open, onClosed, ...panel }: AccountSheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useVisibleViewport(dialog, open);
  // The panel leaves with the props it had while open: what to do once it closed is read as it is by then.
  const afterClose = useRef(onClosed);
  useLayoutEffect(() => {
    afterClose.current = onClosed;
  });
  return (
    <PanelDialog
      ref={dialog}
      open={open}
      from="bottom"
      className="account-sheet"
      onClosed={() => {
        afterClose.current();
      }}
      {...panel}
    />
  );
}
