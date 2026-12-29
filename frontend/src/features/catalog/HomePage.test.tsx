import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es.ts';
import { answer, listed, product, products, queriesTo, stubCatalogApi, filterOptions } from '../../test/catalogApi.ts';
import { forgetMotionPreference, preferReducedMotion } from '../../test/reducedMotion.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { HeroCarousel, SLIDE_MS } from './HeroCarousel.tsx';
import catalogCss from './catalog.css?raw';
import homeCss from './home.css?raw';

const PRODUCTS = '/api/catalog/products';

const BANNER = {
  title: 'La noche se llena de personajes',
  body: '',
  linkText: 'Ver kigurumis',
  linkPath: '/categoria/kigurumis',
  image: null,
};

const { carousel } = es.home;
/** The listing's heading; a header link's filter names it instead (T-E7-76). */
const listingHeading = (name: string = es.catalog.allTitle) => screen.getByRole('heading', { level: 2, name });
const slide = (position: number) => screen.getByRole('button', { name: carousel.showSlide(position, 3) });

describe('home page (UC-30)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given the home page, when it loads, then the carousel, the banner, "Elegí para quién" and the grid appear in that order, with the withdrawal link only in the footer', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])], banner: answer(200, BANNER) });

    renderRoute('/');

    await screen.findByRole('link', { name: /Pijama rosa/i });
    const sections = [
      screen.getByRole('region', { name: carousel.label }),
      await screen.findByRole('region', { name: BANNER.title }),
      screen.getByRole('region', { name: es.home.audienceTitle }),
      screen.getByRole('region', { name: es.catalog.allTitle }),
    ];
    sections.slice(1).forEach((section, index) => {
      const position = sections[index]?.compareDocumentPosition(section) ?? 0;
      expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    expect(screen.queryByRole('region', { name: es.withdrawal.link })).not.toBeInTheDocument();
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: es.withdrawal.link })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(es.home.title);
    expect(within(screen.getByRole('region', { name: es.catalog.allTitle })).getByText(es.home.listingText))
      .toBeInTheDocument();
  });

  it('given the home page, when the carousel shows, then it says what the store sells, with no line above the title (T-E7-91)', () => {
    render(<HeroCarousel onDiscover={vi.fn()} />);

    const hero = screen.getByRole('region', { name: carousel.label });
    expect(within(hero).getByRole('heading', { level: 1 })).toHaveTextContent(
      'Pijamas con tus personajes favoritos, para toda la familia',
    );
    expect(within(hero).getByText('Stitch, Hello Kitty, Spider-Man y muchos más. Envíos a todo el país.')).toBeInTheDocument();
    expect(within(hero).queryByText(/Nueva colección/)).not.toBeInTheDocument();
    // The heading is the copy's first element.
    expect(hero.querySelector('.hero-copy')?.textContent.startsWith('Pijamas con')).toBe(true);
  });

  it('given "Adultos" in "Elegí para quién", when chosen, then its page opens with every product for adults, keeping the sort (T-E7-156)', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa')])] });
    const { router } = renderRoute('/?orden=menor-precio');
    const audience = await screen.findByRole('region', { name: es.home.audienceTitle });

    await userEvent.click(within(audience).getByRole('link', { name: es.audiences.ADULTS }));

    expect(router.state.location.pathname).toBe('/adultos');
    expect(router.state.location.search).toBe('?orden=menor-precio');
    await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(queriesTo(get, PRODUCTS).at(-1)).toEqual({ audience: ['WOMEN', 'MEN', 'UNISEX'], sort: 'PRICE_ASC', page: 0 });
    expect(screen.getByRole('heading', { level: 1, name: es.audiences.ADULTS })).toBeInTheDocument();
  });

  it('given the anchored listing, when its styles are read, then the section keeps as much empty page above the heading as the heading stops below the top, past the 64 px header (T-E7-76)', () => {
    const margin = /\.listing-heading \{\s*scroll-margin-top: (\d+)px;/.exec(homeCss)?.[1];
    // A step of the spacing scale (T-E7-89): --space-N is N × 4 px.
    const step = /\.home \.catalog \{\s*padding-top: var\(--space-(\d+)\);/.exec(homeCss)?.[1];
    expect(Number(margin)).toBeGreaterThan(64);
    expect(Number(step) * 4).toBeGreaterThanOrEqual(Number(margin));
  });

  it('given the two audience cards, when listed, then they open the pages of Adultos and Niños (T-E7-156)', async () => {
    stubCatalogApi({ listings: [listed([])] });

    renderRoute('/');

    const audience = within(await screen.findByRole('region', { name: es.home.audienceTitle }));
    expect(audience.getAllByRole('link')).toHaveLength(2);
    for (const [name, href] of [
      ['Adultos', '/adultos'],
      ['Niños', '/ninos'],
    ] as const) {
      // Named by the audience alone: "Ver colección" and the arrow are hidden from screen readers (T-E7-84).
      expect(audience.getByRole('link', { name })).toHaveAttribute('href', href);
    }
  });

  it('given no published products for adults, when the home page shows, then there is no card nor link for them (T-E1-32)', async () => {
    stubCatalogApi({ listings: [listed([])], filters: filterOptions({ audiences: ['KIDS'] }) });

    renderRoute('/');

    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'Adultos' })).not.toBeInTheDocument();
    });
    const audience = within(screen.getByRole('region', { name: es.home.audienceTitle }));
    expect(audience.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/ninos']);
    expect(screen.getAllByRole('link', { name: 'Niños' }).length).toBeGreaterThan(1);
  });

  it('given a shop without published products, when the home page shows, then "Elegí para quién" is left out (T-E1-32)', async () => {
    stubCatalogApi({ listings: [listed([])], filters: filterOptions({ audiences: [] }) });

    renderRoute('/');

    await waitFor(() => {
      expect(screen.queryByRole('region', { name: es.home.audienceTitle })).not.toBeInTheDocument();
    });
  });

  describe('the audience cards\' counts and indicators (T-E7-85)', () => {
    /** Replaces IntersectionObserver; the returned function tells every observer its target is near the screen. */
    function stubIntersections() {
      const callbacks: IntersectionObserverCallback[] = [];
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(callback: IntersectionObserverCallback) {
            callbacks.push(callback);
          }

          observe() {
            // The test reports the intersections.
          }

          disconnect() {
            // Nothing to release.
          }
        },
      );
      return () => {
        act(() => {
          for (const callback of callbacks) {
            callback([{ isIntersecting: true }] as never, {} as never);
          }
        });
      };
    }

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    const card = (name: string) =>
      within(screen.getByRole('region', { name: es.home.audienceTitle })).getByRole('link', { name });

    it('given 48 products for adults and none for kids, when the cards come near the screen, then the adults say how many, as the description of the link, the kids say nothing, and each carries an arrow', async () => {
      const intersect = stubIntersections();
      const api = stubCatalogApi({ listings: [listed([])], audienceTotals: { ADULTS: 48, KIDS: 0 } });
      renderRoute('/');
      await screen.findByRole('region', { name: es.home.audienceTitle });

      // Not asked for before the cards come near the screen: never in the first load (RNF-11).
      expect(card('Adultos').querySelector('.audience-more')).toHaveTextContent('');
      expect(card('Adultos')).not.toHaveAttribute('aria-describedby');
      expect(api.mock.calls.filter(([, init]) => (init as { params?: { query?: { audience?: unknown } } } | undefined)?.params?.query?.audience)).toHaveLength(0);

      intersect();

      await waitFor(() => {
        expect(card('Adultos')).toHaveAccessibleDescription('48 productos');
      });
      // None for kids: the line stays empty and the link has no description.
      expect(card('Niños').querySelector('.audience-more')).toHaveTextContent('');
      expect(card('Niños')).not.toHaveAttribute('aria-describedby');
      for (const name of ['Adultos', 'Niños']) {
        expect(card(name).querySelector('.audience-arrow')).toHaveAttribute('aria-hidden', 'true');
      }
    });

    it.each([
      ['none', answer(204), 'audience-adults-640'],
      ['no answer', answer(503), 'audience-adults-640'],
      [
        'one',
        answer(200, { files: [400, 600, 800, 1200].map((width) => ({ width, url: `/uploads/home-adults-1-${String(width)}.webp` })) }),
        '/uploads/home-adults-1-',
      ],
    ])('given %s chosen in the back office for the adults, when the cards come near the screen, then that is the photo, without showing another first (T-E7-156)', async (_, adultsPhoto, src) => {
      const intersect = stubIntersections();
      stubCatalogApi({ listings: [listed([])], adultsPhoto });
      renderRoute('/');
      await screen.findByRole('region', { name: es.home.audienceTitle });

      intersect();
      expect(card('Adultos').querySelector('img')).toBeNull();

      await waitFor(() => {
        expect(card('Adultos').querySelector('img')?.getAttribute('src')).toContain(src);
      });
    });

    it('given a chosen photo whose file is gone, when it does not load, then the card shows the store\'s own (T-E7-156)', async () => {
      const intersect = stubIntersections();
      const files = [400, 600, 800, 1200].map((width) => ({ width, url: `/uploads/home-adults-1-${String(width)}.webp` }));
      stubCatalogApi({ listings: [listed([])], adultsPhoto: answer(200, { files }) });
      renderRoute('/');
      await screen.findByRole('region', { name: es.home.audienceTitle });
      intersect();
      const photo = () => card('Adultos').querySelector('img');
      await waitFor(() => {
        expect(photo()?.getAttribute('src')).toContain('/uploads/');
      });

      const lost = photo();
      if (lost !== null) {
        fireEvent.error(lost);
      }

      expect(photo()?.getAttribute('src')).toContain('audience-adults-640');
    });

    it('given the phone\'s sideways row, when it is scrolled to the second card and back, then the indicator follows', () => {
      stubCatalogApi({ listings: [listed([])] });
      renderRoute('/');
      const row = document.querySelector<HTMLElement>('.audience-grid');
      if (row === null) {
        throw new Error('No audience row');
      }
      const cards = Array.from(row.children) as HTMLElement[];
      // jsdom lays nothing out: a 375 px row of 300 px cards 12 px apart, 20 px in.
      cards.forEach((item, index) => {
        Object.defineProperty(item, 'offsetLeft', { value: 20 + index * 312, configurable: true });
      });
      Object.defineProperty(row, 'clientWidth', { value: 375, configurable: true });
      Object.defineProperty(row, 'scrollWidth', { value: 652, configurable: true });
      const active = () =>
        Array.from(document.querySelectorAll('.audience-dots span')).findIndex((dot) => dot.classList.contains('active'));
      expect(active()).toBe(0);

      row.scrollLeft = 277;
      fireEvent.scroll(row);
      expect(active()).toBe(1);

      row.scrollLeft = 0;
      fireEvent.scroll(row);
      expect(active()).toBe(0);
    });
  });

  it('given the audience cards, when their styles are read, then they are 4:5 and slide sideways on phones, two in a row from 700 px (T-E7-84, T-E7-156)', () => {
    // The phone's rules are the ones outside any media query: not indented.
    expect(/^\.audience-card \{[^}]*aspect-ratio: 4 \/ 5;/m.exec(homeCss)).not.toBeNull();
    expect(/^\.audience-grid \{[^}]*grid-auto-columns: 80%;[^}]*scroll-snap-type: x mandatory;/m.exec(homeCss)).not.toBeNull();
    expect(
      /@media \(min-width: 700px\) \{\s*\.audience-grid \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[^}]*overflow: visible;/.exec(
        homeCss,
      ),
    ).not.toBeNull();
  });

  it('given "Descubrí la colección", when pressed, then the page scrolls to "Todos los productos" and moves the focus to its heading', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    renderRoute('/');
    await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(scroll).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('link', { name: es.home.discover }));

    expect(scroll.mock.contexts).toEqual([listingHeading()]);
    expect(listingHeading()).toHaveFocus();
  });

  it('given filters in the URL, when the home page opens, then it starts at "Todos los productos", again once the banner is in place', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])], banner: answer(200, BANNER) });
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');

    renderRoute('/?talle=M');

    await screen.findByRole('region', { name: BANNER.title });
    expect(scroll.mock.contexts).toEqual([listingHeading(), listingHeading()]);
    expect(scroll).toHaveBeenLastCalledWith({ block: 'start', behavior: 'instant' });
  });

  it('given the home page, when the grid renders, then none of its photos load first: the carousel is the first screen', async () => {
    stubCatalogApi({ listings: [listed(products(4, 'p'))] });

    renderRoute('/');

    await screen.findAllByRole('link', { name: /Pijama p-/i });
    const photos = screen.getAllByTestId('blurred-image').map((image) => within(image).getByRole('presentation'));
    expect(photos.map((photo) => photo.getAttribute('loading'))).toEqual(['lazy', 'lazy', 'lazy', 'lazy']);
  });

  it('given filters in the URL, when the home page opens at its listing, then the first products load first and the carousel waits (T-E6-32)', async () => {
    stubCatalogApi({ listings: [listed(products(4, 'p'))] });

    const { container } = renderRoute('/?talle=M');

    await screen.findAllByRole('link', { name: /Pijama p-/i });
    const photos = [...container.querySelectorAll('.product-grid .card-media img')];
    expect(photos.map((photo) => photo.getAttribute('fetchpriority'))).toEqual(['high', 'high', 'auto', 'auto']);
    expect(photos.map((photo) => photo.getAttribute('loading'))).toEqual(['eager', 'eager', 'eager', 'eager']);
    const slide = container.querySelector('.hero-slide img');
    expect(slide).toHaveAttribute('loading', 'lazy');
    expect(slide).toHaveAttribute('fetchpriority', 'low');
  });

  it('given a category, when it opens, then it shows only its listing, without the home sections', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });

    renderRoute('/categoria/verano');

    expect(await screen.findByRole('link', { name: /Pijama rosa/i })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: carousel.label })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: es.home.audienceTitle })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(es.catalog.categoryTitle);
  });
});

describe('"Descubrí la colección", stitched and filled (T-E7-57, T-E7-88)', () => {
  const rule = (selector: string) =>
    new RegExp(`${selector.replace(/[.:()]/g, '\\$&')} \\{([^}]*)\\}`).exec(homeCss)?.[1] ?? '';

  it('given the carousel, when it shows, then the button is the stitched one, named by its text alone, its arrow hidden from screen readers', () => {
    render(<HeroCarousel onDiscover={vi.fn()} />);

    const button = screen.getByRole('link', { name: es.home.discover });
    expect(button).toHaveClass('btn-stitched');
    expect(button.querySelector('.btn-stitched-arrow')).toHaveAttribute('aria-hidden', 'true');
  });

  it('given its styles, when read, then the stitched button is filled with white from the start, a white edge around --ink text and stitches (T-E7-88)', () => {
    const cta = rule('.hero-cta');
    expect(cta).toMatch(/--stitched-color: var\(--ink\);/);
    expect(cta).toMatch(/--stitched-line: var\(--stitch-on-light\);/);
    expect(cta).toMatch(/--stitched-fill: var\(--on-accent\);/);
    expect(cta).toMatch(/--stitched-on-fill: var\(--ink\);/);
    expect(cta).toMatch(/--stitched-line-on-fill: var\(--stitch-on-light\);/);
    expect(cta).toMatch(/border-color: var\(--on-accent\);/);
    expect(rule('.hero-cta::before')).toMatch(/opacity: 1;/);
  });

  it('given its styles, when read, then the carousel title and the section titles balance their lines (T-E7-88)', () => {
    expect(rule('.hero h1')).toMatch(/text-wrap: balance;/);
    expect(rule('.hero h1')).toMatch(/font-family: var\(--ff-editorial\);/);
    expect(/\.section-title \{[^}]*text-wrap: balance;/.test(catalogCss)).toBe(true);
  });
});

describe('sakura on the carousel (T-E7-56)', () => {
  afterEach(() => {
    vi.useRealTimers();
    forgetMotionPreference();
  });

  /** The carousel on this date and time in Argentina, with or without reduced motion. */
  function renderOn(instant: string, reduce = false) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(instant));
    preferReducedMotion(reduce);
    render(<HeroCarousel onDiscover={vi.fn()} />);
    return screen.getByRole('region', { name: carousel.label }).querySelector('.sakura');
  }

  it('given 15 October in Argentina, when the home opens, then eight petals fall over the carousel, hidden from screen readers', () => {
    const petals = renderOn('2026-10-15T12:00:00-03:00');

    expect(petals).toHaveAttribute('aria-hidden', 'true');
    expect(petals?.querySelectorAll('.sakura-petal svg')).toHaveLength(8);
    // Over the slides, under the text.
    const copy = screen.getByRole('region', { name: carousel.label }).querySelector('.hero-copy');
    expect(petals?.nextElementSibling).toBe(copy);
  });

  it('given 30 November at 23:30 in Argentina, when the home opens, then the petals still fall', () => {
    expect(renderOn('2026-11-30T23:30:00-03:00')).not.toBeNull();
  });

  it.each([['1 December', '2026-12-01T00:00:00-03:00'], ['31 August', '2026-08-31T12:00:00-03:00']])(
    'given %s, when the home opens, then there are no petals',
    (_, instant) => {
      expect(renderOn(instant)).toBeNull();
    },
  );

  it('given reduced motion in spring, when the home opens, then no petal is rendered', () => {
    expect(renderOn('2026-10-15T12:00:00-03:00', true)).toBeNull();
  });
});

describe('welcome carousel (UC-30, D-14)', () => {
  afterEach(() => {
    vi.useRealTimers();
    forgetMotionPreference();
  });

  function renderCarousel() {
    vi.useFakeTimers();
    render(<HeroCarousel onDiscover={vi.fn()} />);
  }

  function wait(ms: number) {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  }

  it('given the carousel, when 4 seconds pass, then the next slide shows, and after the last the first again', () => {
    preferReducedMotion(false);
    renderCarousel();
    expect(slide(1)).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('group', { name: carousel.slide(1, 3) })).toHaveAttribute('aria-hidden', 'false');

    wait(SLIDE_MS - 1);
    expect(slide(1)).toHaveAttribute('aria-current', 'true');
    wait(1);
    expect(slide(2)).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('group', { name: carousel.slide(2, 3) })).toHaveAttribute('aria-hidden', 'false');
    wait(SLIDE_MS);
    expect(slide(3)).toHaveAttribute('aria-current', 'true');
    wait(SLIDE_MS);
    expect(slide(1)).toHaveAttribute('aria-current', 'true');
  });

  it('given a visitor with reduced motion, when the home page opens, then the carousel does not advance by itself', () => {
    preferReducedMotion(true);
    renderCarousel();

    wait(SLIDE_MS);
    wait(SLIDE_MS);

    expect(slide(1)).toHaveAttribute('aria-current', 'true');
    expect(screen.queryByRole('button', { name: carousel.pause })).not.toBeInTheDocument();
    act(() => {
      slide(3).click();
    });
    expect(slide(3)).toHaveAttribute('aria-current', 'true');
  });

  it('given the carousel advancing, when pause is pressed, then it stops; pressing it again resumes it', () => {
    preferReducedMotion(false);
    renderCarousel();

    act(() => {
      screen.getByRole('button', { name: carousel.pause }).click();
    });
    wait(SLIDE_MS);
    wait(SLIDE_MS);
    expect(slide(1)).toHaveAttribute('aria-current', 'true');

    act(() => {
      screen.getByRole('button', { name: carousel.resume }).click();
    });
    wait(SLIDE_MS);
    expect(slide(2)).toHaveAttribute('aria-current', 'true');
  });

  it('given the carousel, when tabbing into it, then the pause button comes first', async () => {
    preferReducedMotion(false);
    render(<HeroCarousel onDiscover={vi.fn()} />);

    await userEvent.tab();

    expect(screen.getByRole('button', { name: carousel.pause })).toHaveFocus();
  });

  it('given slides with photos, when shown, then the first is preloaded and loads first and the others wait', () => {
    const photo = (name: string) => ({ src: `/assets/${name}-640.webp`, srcSet: `/assets/${name}-640.webp 640w`, alt: name });
    render(
      <HeroCarousel
        onDiscover={vi.fn()}
        slides={[
          { tone: 'hero', photo: photo('uno') },
          { tone: 'rose', photo: photo('dos') },
        ]}
      />,
    );

    // The second photo is not even in the page until the first has loaded: it would be fetched beside it.
    expect(screen.queryByRole('img', { hidden: true, name: 'dos' })).not.toBeInTheDocument();
    fireEvent.load(screen.getByRole('img', { name: 'uno' }));
    const images = [screen.getByRole('img', { name: 'uno' }), screen.getByRole('img', { hidden: true, name: 'dos' })];
    expect(images.map((image) => [image.getAttribute('loading'), image.getAttribute('fetchpriority')])).toEqual([
      ['eager', 'high'],
      ['lazy', 'auto'],
    ]);
    expect(
      document.head.querySelector('link[rel="preload"][as="image"][imagesrcset="/assets/uno-640.webp 640w"]'),
    ).toBeInTheDocument();
    expect(document.head.querySelector('link[rel="preload"][imagesrcset*="dos-640"]')).not.toBeInTheDocument();
  });

  it('given a first slide with a wide photo and a second without, when shown, then only the first offers it from 700 px and each of its photos is preloaded for its own screens', () => {
    const photo = (name: string, wide: boolean) => ({
      src: `/assets/${name}-640.webp`,
      srcSet: `/assets/${name}-640.webp 640w`,
      alt: name,
      ...(wide ? { wide: { src: `/assets/${name}-wide-1280.webp`, srcSet: `/assets/${name}-wide-1280.webp 1280w` } } : {}),
    });
    render(
      <HeroCarousel
        onDiscover={vi.fn()}
        slides={[
          { tone: 'hero', photo: photo('tres', true) },
          { tone: 'rose', photo: photo('cuatro', false) },
        ]}
      />,
    );

    const sources = (name: string) =>
      Array.from(
        screen.getByRole('img', { hidden: true, name }).closest('picture')?.querySelectorAll('source') ?? [],
      ).map((source) => [source.getAttribute('media'), source.getAttribute('srcset')]);
    expect(sources('tres')).toEqual([['(min-width: 700px)', '/assets/tres-wide-1280.webp 1280w']]);
    fireEvent.load(screen.getByRole('img', { name: 'tres' }));
    expect(sources('cuatro')).toEqual([]);
    const preloaded = (srcSet: string) =>
      document.head.querySelector(`link[rel="preload"][as="image"][imagesrcset="${srcSet}"]`)?.getAttribute('media');
    expect(preloaded('/assets/tres-640.webp 640w')).toBe('(max-width: 699.98px)');
    expect(preloaded('/assets/tres-wide-1280.webp 1280w')).toBe('(min-width: 700px)');
  });

  it('given a photo with its own band for wide screens, when shown, then only that photo carries it', () => {
    const photo = (name: string, wideFocus?: string) => ({
      src: `/assets/${name}-640.webp`,
      srcSet: `/assets/${name}-640.webp 640w`,
      alt: name,
      ...(wideFocus === undefined ? {} : { wideFocus }),
    });
    render(
      <HeroCarousel
        onDiscover={vi.fn()}
        slides={[
          { tone: 'hero', photo: photo('uno', '18%') },
          { tone: 'rose', photo: photo('dos') },
        ]}
      />,
    );

    expect(screen.getByRole('img', { name: 'uno' }).style.getPropertyValue('--wide-focus')).toBe('18%');
    fireEvent.load(screen.getByRole('img', { name: 'uno' }));
    expect(screen.getByRole('img', { hidden: true, name: 'dos' }).style.getPropertyValue('--wide-focus')).toBe('');
  });

  it('given the first photo still loading, when the second slide is chosen, then its photo comes with it', async () => {
    const photo = (name: string) => ({ src: `/assets/${name}-640.webp`, srcSet: `/assets/${name}-640.webp 640w`, alt: name });
    render(
      <HeroCarousel
        onDiscover={vi.fn()}
        slides={[
          { tone: 'hero', photo: photo('uno') },
          { tone: 'rose', photo: photo('dos') },
          { tone: 'peach', photo: photo('tres') },
        ]}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: es.home.carousel.showSlide(2, 3) }));

    expect(screen.getByRole('img', { name: 'dos' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { hidden: true, name: 'tres' })).not.toBeInTheDocument();
  });
});

describe('carousel that waits while used or unseen, with swipe and a timed pill (UC-30, Apple HIG)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    forgetMotionPreference();
    setTabHidden(false);
  });

  function renderCarousel() {
    vi.useFakeTimers();
    render(<HeroCarousel onDiscover={vi.fn()} />);
    return screen.getByRole('region', { name: carousel.label });
  }

  function wait(ms: number) {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  }

  function swipe(hero: HTMLElement, from: number, to: number) {
    // jsdom has no pointer capture, which the swipe takes once a drag starts.
    HTMLElement.prototype.setPointerCapture = vi.fn();
    fireEvent.pointerDown(hero, { pointerId: 1, pointerType: 'touch', clientX: from, clientY: 100 });
    fireEvent.pointerMove(hero, { pointerId: 1, pointerType: 'touch', clientX: (from + to) / 2, clientY: 102 });
    fireEvent.pointerUp(hero, { pointerId: 1, pointerType: 'touch', clientX: to, clientY: 102 });
  }

  function setTabHidden(hidden: boolean) {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
  }

  it.each([false, true])('given the carousel (reduced motion: %s), when swiped left and right, then it moves to the next slide and back', (reduced) => {
    preferReducedMotion(reduced);
    const hero = renderCarousel();

    swipe(hero, 300, 60);
    expect(slide(2)).toHaveAttribute('aria-current', 'true');
    swipe(hero, 60, 300);
    expect(slide(1)).toHaveAttribute('aria-current', 'true');
  });

  it('given the keyboard focus on a slide picker, when time passes, then it waits; once the focus leaves, the slide gets the time it had left', () => {
    preferReducedMotion(false);
    renderCarousel();

    wait(SLIDE_MS / 2);
    // No pointer pressed: the keyboard's focus.
    act(() => {
      slide(1).focus();
    });
    wait(SLIDE_MS * 2);
    expect(slide(1)).toHaveAttribute('aria-current', 'true');

    act(() => {
      slide(1).blur();
    });
    wait(SLIDE_MS / 2 - 1);
    expect(slide(1)).toHaveAttribute('aria-current', 'true');
    wait(1);
    expect(slide(2)).toHaveAttribute('aria-current', 'true');
  });

  it('given a slide picker pressed with the mouse, when it keeps the focus, then the carousel still advances', () => {
    preferReducedMotion(false);
    renderCarousel();

    fireEvent.pointerDown(slide(3), { pointerId: 1, pointerType: 'mouse', button: 0 });
    act(() => {
      slide(3).focus();
      window.dispatchEvent(new Event('pointerup'));
    });
    fireEvent.click(slide(3));
    expect(slide(3)).toHaveFocus();
    wait(SLIDE_MS);

    // From the last slide on to the first: the focus the press left does not stop it.
    expect(slide(1)).toHaveAttribute('aria-current', 'true');
  });

  it('given a slide picker tapped on a phone, when the focus comes after the finger lifts, then the carousel still advances', () => {
    preferReducedMotion(false);
    renderCarousel();

    // A phone's order: the press, the lift, and only then the focus and the click.
    fireEvent.pointerDown(slide(2), { pointerId: 1, pointerType: 'touch' });
    act(() => {
      window.dispatchEvent(new Event('pointerup'));
    });
    act(() => {
      slide(2).focus();
    });
    fireEvent.click(slide(2));
    wait(SLIDE_MS);

    expect(slide(3)).toHaveAttribute('aria-current', 'true');
  });

  it('given the focus on the pause button, when time passes, then it still advances: that button controls it', () => {
    preferReducedMotion(false);
    renderCarousel();

    act(() => {
      screen.getByRole('button', { name: carousel.pause }).focus();
    });
    wait(SLIDE_MS);

    expect(slide(2)).toHaveAttribute('aria-current', 'true');
  });

  it('given a finger on the carousel, when time passes, then it waits until the finger lifts, even outside it', () => {
    preferReducedMotion(false);
    const hero = renderCarousel();

    fireEvent.pointerDown(hero, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100 });
    wait(SLIDE_MS * 2);
    expect(slide(1)).toHaveAttribute('aria-current', 'true');

    act(() => {
      window.dispatchEvent(new Event('pointerup'));
    });
    wait(SLIDE_MS);
    expect(slide(2)).toHaveAttribute('aria-current', 'true');
  });

  it('given a hidden tab, when time passes, then it waits until the tab shows again', () => {
    preferReducedMotion(false);
    renderCarousel();

    setTabHidden(true);
    wait(SLIDE_MS * 2);
    expect(slide(1)).toHaveAttribute('aria-current', 'true');

    setTabHidden(false);
    wait(SLIDE_MS);
    expect(slide(2)).toHaveAttribute('aria-current', 'true');
  });

  it('given the carousel scrolled off the screen, when time passes, then it waits until it is back', () => {
    const report: { see?: (seen: boolean) => void } = {};
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        // The carousel's own observer (a third on screen); the one of the WhatsApp button's band is not this test's.
        if (options?.threshold === undefined) {
          return;
        }
        report.see = (seen) => {
          callback([{ isIntersecting: seen }] as never, {} as never);
        };
      }

      observe() {
        // The test reports what is on screen.
      }

      disconnect() {
        // Nothing to release.
      }
    });
    preferReducedMotion(false);
    renderCarousel();

    act(() => {
      report.see?.(false);
    });
    wait(SLIDE_MS * 2);
    expect(slide(1)).toHaveAttribute('aria-current', 'true');

    act(() => {
      report.see?.(true);
    });
    wait(SLIDE_MS);
    expect(slide(2)).toHaveAttribute('aria-current', 'true');
  });

  it('given the carousel advancing, when a slide shows, then its pill holds the timed fill, frozen while it waits', () => {
    preferReducedMotion(false);
    renderCarousel();

    const fill = () => slide(1).querySelector('.hero-dot-progress');
    expect(fill()).toHaveStyle({ animationDuration: `${String(SLIDE_MS)}ms` });
    expect(slide(2).querySelector('.hero-dot-progress')).toBeNull();
    expect(slide(1).parentElement).not.toHaveClass('waiting');

    act(() => {
      screen.getByRole('button', { name: carousel.pause }).click();
    });
    expect(slide(1).parentElement).toHaveClass('waiting');
    expect(fill()).not.toBeNull();
  });

  it('given reduced motion, when the carousel shows, then no pill fills', () => {
    preferReducedMotion(true);
    renderCarousel();

    expect(document.querySelector('.hero-dot-progress')).toBeNull();
  });
});
