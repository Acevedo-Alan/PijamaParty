import { act, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HeroCarousel } from '../catalog/HeroCarousel.tsx';
import whatsAppCss from './whatsAppButton.css?raw';
import { useKeepClearOfWhatsApp, WHATSAPP_CLEAR } from './useKeepClearOfWhatsApp.ts';

interface Observed {
  element: Element;
  rootMargin: string | undefined;
  report: (isIntersecting: boolean) => void;
}

/** An IntersectionObserver the test drives: each observed element and a way to say whether it is in the band. */
function stubObserver(): Observed[] {
  const observed: Observed[] = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private readonly callback: IntersectionObserverCallback,
        private readonly options?: IntersectionObserverInit,
      ) {}

      observe(element: Element) {
        observed.push({
          element,
          rootMargin: this.options?.rootMargin,
          report: (isIntersecting) => {
            act(() => {
              this.callback([{ isIntersecting } as IntersectionObserverEntry], this as never);
            });
          },
        });
      }

      disconnect() {
        // Nothing to release.
      }
    },
  );
  return observed;
}

function Covered() {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  useKeepClearOfWhatsApp(element);
  return <div ref={setElement} data-testid="covered" />;
}

const cleared = () => document.documentElement.hasAttribute(WHATSAPP_CLEAR);

describe('the floating WhatsApp button steps aside (T-E7-88)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('given the carousel, when it reaches the bottom band of the screen, then the button is told to hide, and to show again once it leaves', () => {
    const observed = stubObserver();
    render(<Covered />);

    const [carousel] = observed;
    // The band where the button sits: the bottom 15 % of the screen.
    expect(carousel?.rootMargin).toBe('-85% 0px 0px 0px');
    carousel?.report(true);
    expect(cleared()).toBe(true);
    carousel?.report(false);
    expect(cleared()).toBe(false);
  });

  it('given two elements under the button, when one leaves the band, then the button stays hidden until both have', () => {
    const observed = stubObserver();
    render(
      <>
        <Covered />
        <Covered />
      </>,
    );

    observed[0]?.report(true);
    observed[1]?.report(true);
    observed[0]?.report(false);
    expect(cleared()).toBe(true);
    observed[1]?.report(false);
    expect(cleared()).toBe(false);
  });

  it('given the page leaving while its element is under the button, when it unmounts, then the button shows again', () => {
    const observed = stubObserver();
    const { unmount } = render(<Covered />);

    observed[0]?.report(true);
    unmount();

    expect(cleared()).toBe(false);
  });

  it('given the home carousel, when it shows, then it is watched against the button\'s band', () => {
    const observed = stubObserver();
    render(<HeroCarousel onDiscover={vi.fn()} />);

    const watched = observed.filter((each) => each.rootMargin === '-85% 0px 0px 0px').map((each) => each.element);
    expect(watched.some((element) => element.classList.contains('hero'))).toBe(true);
  });

  it('given its styles, when read, then the attribute hides the button as "Contactanos" does', () => {
    expect(whatsAppCss).toMatch(/html\[data-contact-in-view\] \.whatsapp-button,\s*html\[data-whatsapp-clear\] \.whatsapp-button \{[^}]*visibility: hidden;/);
  });
});
