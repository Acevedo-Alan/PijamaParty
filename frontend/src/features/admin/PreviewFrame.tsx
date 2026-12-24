import { useEffect, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CartPanelProvider } from '../cart/CartPanelContext.tsx';
import { PreviewMode } from '../catalog/previewMode.ts';

export type PreviewSize = 'phone' | 'desktop';

/** The widths the store is drawn at: the narrowest phone it supports and a common computer. */
const WIDTHS: Record<PreviewSize, number> = { phone: 360, desktop: 1280 };

/** A document of its own, in standards mode and empty; the store's stylesheets and components are put in it. */
const EMPTY_PAGE = '<!doctype html><html lang="es-AR"><head></head><body></body></html>';

/** The frame scrolls by wheel, finger or keyboard; a visible scrollbar would take width a phone does not lose. */
const FRAME_CSS = 'html { scrollbar-gutter: auto; scrollbar-width: none; }';

const STYLESHEETS = 'link[rel="stylesheet"], style';

/** Copies a stylesheet of the app into the frame; resolves once it applies (or fails, which must not hide the rest). */
function copyStylesheet(node: Element, page: Document): Promise<void> {
  const copy = page.importNode(node, true);
  page.head.append(copy);
  return copy.tagName === 'LINK'
    ? new Promise((resolve) => {
        copy.addEventListener('load', () => {
          resolve();
        });
        copy.addEventListener('error', () => {
          resolve();
        });
      })
    : Promise.resolve();
}

/** The frame's page and whether its styles are in, so nothing shows unstyled. A chunk's styles that load later join. */
function useFramePage() {
  const [page, setPage] = useState<Document | null>(null);
  const [styled, setStyled] = useState<Document | null>(null);

  useEffect(() => {
    if (page === null) {
      return;
    }
    let gone = false;
    const own = page.createElement('style');
    own.textContent = FRAME_CSS;
    void Promise.all([...document.head.querySelectorAll(STYLESHEETS)].map((node) => copyStylesheet(node, page))).then(
      () => {
        if (!gone) {
          page.head.append(own);
          setStyled(page);
        }
      },
    );
    const observer = new MutationObserver((changes) => {
      for (const node of changes.flatMap((change) => [...change.addedNodes])) {
        if (node instanceof Element && node.matches(STYLESHEETS)) {
          void copyStylesheet(node, page);
        }
      }
    });
    observer.observe(document.head, { childList: true });
    return () => {
      gone = true;
      observer.disconnect();
    };
  }, [page]);

  return { page, setPage, ready: page !== null && styled === page };
}

/** The box's size in pixels, kept current; null until measured. */
function useBoxSize(box: HTMLElement | null) {
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    if (box === null || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) {
        setMeasured({ width: entry.contentRect.width, height: entry.contentRect.height });
      }
    });
    observer.observe(box);
    return () => {
      observer.disconnect();
    };
  }, [box]);
  return measured;
}

/** No link of the preview goes anywhere: following one would leave the form and what is typed in it. */
function holdLinks(event: MouseEvent) {
  if ((event.target as Element).closest('a') !== null) {
    event.preventDefault();
  }
}

interface PreviewFrameProps {
  size: PreviewSize;
  /** Names the frame for screen readers. */
  title: string;
  /** Escape pressed in the frame, whose keys the page around it does not hear. */
  onEscape?: (() => void) | undefined;
  children: ReactNode;
}

/**
 * T-E8-36 (UC-50): the store's own components inside a frame, drawn from data in memory. A frame because the store's
 * layout answers to the width of the screen: only a page of its own is 360 or 1280 px wide beside the form. It is
 * drawn at that width and scaled down to fit. It has no address, asks for no page and receives nothing by URL: React
 * draws into it from here, with the data of the back office's session.
 */
export function PreviewFrame({ size, title, onEscape, children }: PreviewFrameProps) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const measured = useBoxSize(box);
  const { page, setPage, ready } = useFramePage();
  const width = WIDTHS[size];
  const scale = measured === null ? 1 : Math.min(1, measured.width / width);

  function onKeyDown(event: KeyboardEvent) {
    // An open dialog of the store (the size table, the enlarged photo) takes its own Escape.
    if (event.key === 'Escape' && page?.querySelector('dialog[open]') === null) {
      onEscape?.();
    }
  }

  return (
    <div ref={setBox} className="preview-box" data-size={size}>
      <iframe
        title={title}
        className="preview-frame"
        srcDoc={EMPTY_PAGE}
        style={{
          width,
          height: measured === null ? '100%' : measured.height / scale,
          transform: scale === 1 ? undefined : `scale(${String(scale)})`,
        }}
        onLoad={(event) => {
          setPage(event.currentTarget.contentDocument);
        }}
      />
      {page !== null &&
        createPortal(
          <PreviewMode value={true}>
            <CartPanelProvider>
              <div
                style={ready ? undefined : { visibility: 'hidden' }}
                onClickCapture={holdLinks}
                onAuxClickCapture={holdLinks}
                onKeyDown={onKeyDown}
              >
                {children}
              </div>
            </CartPanelProvider>
          </PreviewMode>,
          page.body,
        )}
    </div>
  );
}
