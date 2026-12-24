import { Expand, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { SegmentedControl } from '../../components/ui/SegmentedControl.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { PreviewFrame, type PreviewSize } from './PreviewFrame.tsx';
import './preview.css';

const messages = esAdmin.preview;

const SIZES = [
  { value: 'phone', label: messages.sizes.phone },
  { value: 'desktop', label: messages.sizes.desktop },
] as const satisfies readonly { value: PreviewSize; label: string }[];

interface PreviewProps {
  /** What is previewed, for the frame's name: "Vista previa del producto". */
  frameTitle: string;
  /** Whether shoppers see it now, and what the preview has that they do not. */
  status: ReactNode;
  /** What can and cannot be done inside the frame. */
  hint: string;
  /** What to know about this preview, one line each. */
  notes?: readonly string[];
  /** Other choices beside the screen size. */
  options?: ReactNode;
  children: ReactNode;
}

function PreviewBody({
  titleId,
  frameTitle,
  status,
  hint,
  notes = [],
  options,
  children,
  initialSize,
  action,
  onEscape,
}: PreviewProps & { titleId: string; initialSize: PreviewSize; action: ReactNode; onEscape?: () => void }) {
  const [size, setSize] = useState<PreviewSize>(initialSize);
  return (
    <>
      <div className="preview-head">
        <div className="preview-title">
          <h2 id={titleId}>{messages.title}</h2>
          {status}
        </div>
        {action}
      </div>
      <div className="preview-tools">
        {options}
        <SegmentedControl label={messages.size} options={SIZES} value={size} onValueChange={setSize} />
      </div>
      {notes.length > 0 && (
        <ul className="preview-notes">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      <PreviewFrame size={size} title={frameTitle} onEscape={onEscape}>
        {children}
      </PreviewFrame>
      <p className="preview-hint">{hint}</p>
    </>
  );
}

/** The preview over the whole screen: the phone's way to see it, and the computer's to see it larger. */
export function PreviewDialog({
  onClose,
  initialSize,
  ...preview
}: PreviewProps & { onClose: () => void; initialSize: PreviewSize }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const closed = useRef(onClose);

  useEffect(() => {
    closed.current = onClose;
  }, [onClose]);

  // Escape, Android's back gesture and the button all end in the browser's own close, which gives the focus back.
  // Listened to here and not through React, which would also hear the dialogs of the store inside the frame.
  useEffect(() => {
    const element = dialog.current;
    if (element === null) {
      return;
    }
    const tell = () => {
      closed.current();
    };
    if (!element.open) {
      element.showModal();
    }
    element.addEventListener('close', tell);
    return () => {
      element.removeEventListener('close', tell);
    };
  }, []);

  const close = () => {
    dialog.current?.close();
  };
  return (
    <dialog ref={dialog} className="preview-dialog" aria-labelledby={titleId}>
      <PreviewBody
        {...preview}
        titleId={titleId}
        initialSize={initialSize}
        onEscape={close}
        action={
          <Button variant="ghost" size="icon" aria-label={messages.close} onClick={close}>
            <X aria-hidden="true" />
          </Button>
        }
      />
    </dialog>
  );
}

/** The preview beside the form, on a computer; "Ver en grande" opens it over the whole screen. */
export function PreviewPanel(preview: PreviewProps) {
  const titleId = useId();
  const [large, setLarge] = useState(false);
  return (
    <section className="preview-panel" aria-labelledby={titleId}>
      <PreviewBody
        {...preview}
        titleId={titleId}
        initialSize="phone"
        action={
          <Button
            variant="ghost"
            size="icon"
            aria-label={messages.enlarge}
            title={messages.enlarge}
            aria-haspopup="dialog"
            onClick={() => {
              setLarge(true);
            }}
          >
            <Expand aria-hidden="true" />
          </Button>
        }
      />
      {large && (
        <PreviewDialog
          {...preview}
          initialSize="desktop"
          onClose={() => {
            setLarge(false);
          }}
        />
      )}
    </section>
  );
}
