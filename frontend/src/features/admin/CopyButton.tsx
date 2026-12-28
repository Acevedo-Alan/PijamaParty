import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';

const messages = esAdmin.customerProfile;
/** How long "Copiado" stays before the button offers to copy again. */
const COPIED_MS = 2000;

interface CopyButtonProps {
  text: string;
  /** What it copies, for screen readers; also its text when `showLabel`. */
  label: string;
  showLabel?: boolean;
  /** Only the icon, where "Copiar" does not fit beside what it copies. */
  iconOnly?: boolean;
}

/**
 * "Copiar", then "Copiado" for a moment once the text is on the clipboard. The status region sits next to the button,
 * not inside it, so screen readers announce it; it empties again, so a second copy is announced too.
 */
export function CopyButton({ text, label, showLabel = false, iconOnly = false }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setCopied(false);
    }, COPIED_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Without clipboard access the text is still on screen to copy by hand.
    }
  }

  return (
    <>
      <Button
        variant={showLabel ? 'secondary' : 'ghost'}
        size={iconOnly ? 'icon' : 'sm'}
        className={iconOnly ? 'min-[640px]:size-9' : 'max-[639px]:min-h-11'}
        aria-label={label}
        title={iconOnly ? label : undefined}
        onClick={() => void copy()}
      >
        {copied ? <Check aria-hidden="true" className="text-success" /> : <Copy aria-hidden="true" />}
        {!iconOnly && <span aria-hidden="true">{copied ? messages.copied : showLabel ? label : messages.copy}</span>}
      </Button>
      <span role="status" className="sr-only">
        {copied ? messages.copied : ''}
      </span>
    </>
  );
}
