import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { useReturnFocus } from '../../components/ui/useReturnFocus.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import './noStockDialog.css';

const messages = esAdmin.noStock;

export interface NoStockQuestion {
  title: string;
  /** What happens if it is published, and what else it lacks. */
  lines: string[];
  /** The Stock screen, filtered by what lacks stock. */
  stockTo: string;
}

interface NoStockDialogProps extends NoStockQuestion {
  onPublish: () => void;
  /** "Cancelar", Escape, a press outside, or leaving for the Stock screen. */
  onCancel: () => void;
}

/**
 * Before publishing something without stock (UC-06, T-E8-54), on the store's own card with its sleeping chibi. A native
 * modal dialog, which keeps the focus inside; it starts on "Cargar stock" and returns to what opened it.
 */
export function NoStockDialog({ title, lines, stockTo, onPublish, onCancel }: NoStockDialogProps) {
  const titleId = useId();
  const textId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const loadStock = useRef<HTMLAnchorElement>(null);
  useReturnFocus();

  useEffect(() => {
    if (dialog.current?.open === false) {
      dialog.current.showModal();
      loadStock.current?.focus();
    }
  }, []);

  return (
    <dialog
      ref={dialog}
      className="no-stock-dialog"
      aria-labelledby={titleId}
      aria-describedby={textId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        // A press on the backdrop reaches the dialog itself, and so does one on its own margin, inside its box.
        const box = event.currentTarget.getBoundingClientRect();
        const inside =
          event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
        if (event.target === dialog.current && !inside) {
          onCancel();
        }
      }}
    >
      <LazyChibi mood="asleep" pose="cart" className="no-stock-chibi" />
      <h2 id={titleId}>{title}</h2>
      <div id={textId}>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      <div className="no-stock-actions">
        <Button asChild variant="primary">
          <Link ref={loadStock} to={stockTo} onClick={onCancel}>
            {messages.loadStock}
          </Link>
        </Button>
        <Button onClick={onPublish}>{messages.publishAnyway}</Button>
        <Button variant="ghost" onClick={onCancel}>
          {esAdmin.cancel}
        </Button>
      </div>
    </dialog>
  );
}
