import { act, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { HeroCarousel } from '../catalog/HeroCarousel.tsx';
import { PurchaseInfoSummary } from './PurchaseInfoSummary.tsx';
import { ProductGallery } from '../catalog/ProductGallery.tsx';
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

/** A phone or a computer for the hook's "(max-width: 859px)". */
function screenIs(phone: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: phone && query === '(max-width: 859px)',
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

function Covered({ phonesOnly = false }: { phonesOnly?: boolean }) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  useKeepClearOfWhatsApp(element, { phonesOnly });
  return <div ref={setElement} data-testid="covered" />;
}

const cleared = () => document.documentElement.hasAttribute(WHATSAPP_CLEAR);

describe('the floating WhatsApp button steps aside (T-E7-88)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(window, 'matchMedia');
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

  it('given a product photo on a phone, when it runs under the button, then the button hides; on a computer it does not', () => {
    screenIs(true);
    const observed = stubObserver();
    const phone = render(<Covered phonesOnly />);
    observed[0]?.report(true);
    expect(cleared()).toBe(true);
    phone.unmount();
    expect(cleared()).toBe(false);

    screenIs(false);
    render(<Covered phonesOnly />);
    observed[1]?.report(true);
    expect(cleared()).toBe(false);
  });

  it('given the page leaving while its element is under the button, when it unmounts, then the button shows again', () => {
    const observed = stubObserver();
    const { unmount } = render(<Covered />);

    observed[0]?.report(true);
    unmount();

    expect(cleared()).toBe(false);
  });

  it('given the home carousel and a product gallery, when they show, then each is watched against the button\'s band', () => {
    const observed = stubObserver();
    render(<HeroCarousel onDiscover={vi.fn()} />);
    render(
      <ProductGallery
        name="Pijama Luna"
        images={[{ src: '/media/luna-400.webp', srcSet: '/media/luna-400.webp 400w', color: null, sizeTable: false, largeSrc: '/media/luna-1200.webp' }]}
      />,
    );

    const watched = observed.filter((each) => each.rootMargin === '-85% 0px 0px 0px').map((each) => each.element);
    expect(watched.some((element) => element.classList.contains('hero'))).toBe(true);
    expect(watched.some((element) => element.classList.contains('pdp-image-frame'))).toBe(true);
  });

  it('given the product page\'s trust icons on a phone, when they run under the button, then it steps aside (T-E7-95)', () => {
    screenIs(true);
    const observed = stubObserver();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <PurchaseInfoSummary />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const icons = observed.find((each) => each.element.classList.contains('trust-badges'));
    expect(icons?.rootMargin).toBe('-85% 0px 0px 0px');
    icons?.report(true);
    expect(cleared()).toBe(true);
    icons?.report(false);
    expect(cleared()).toBe(false);
  });

  it('given its styles, when read, then the attribute hides the button as "Contactanos" does', () => {
    expect(whatsAppCss).toMatch(/html\[data-contact-in-view\] \.whatsapp-button,\s*html\[data-whatsapp-clear\] \.whatsapp-button \{[^}]*visibility: hidden;/);
  });
});
