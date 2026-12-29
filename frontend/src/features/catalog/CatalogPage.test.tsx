import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es.ts';
import {
  answer,
  listed,
  product,
  products,
  queriesTo,
  stubCatalogApi,
  type ListItem,
} from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import catalogCss from './catalog.css?raw';

const PRODUCTS = '/api/catalog/products';

/** The home page's listing, apart from the other lists of the page (UC-30). */
const theListing = () => screen.findByRole('region', { name: es.catalog.allTitle });
const listing = () => within(screen.getByRole('region', { name: es.catalog.allTitle }));

describe('catalog grid (UC-01)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given listed products, when the shop opens, then each shows its first photo, name and price', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa')])] });

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(card).toHaveAttribute('href', '/producto/rosa');
    // One price: no "Desde" (UC-01).
    expect(within(card).getByText(/^\$\s12\.345$/)).toBeInTheDocument();
    expect(within(card).queryByText(es.catalog.fromPrice, { exact: false })).not.toBeInTheDocument();
    const photo = within(card).getByRole('presentation');
    expect(photo).toHaveAttribute('src', '/media/rosa-400.webp');
    expect(photo).toHaveAttribute(
      'srcset',
      '/media/rosa-400.webp 400w, /media/rosa-800.webp 800w, /media/rosa-1200.webp 1200w',
    );
    expect(queriesTo(get, PRODUCTS)).toEqual([{ page: 0 }]);
  });

  it('given variants with different prices, when listed, then the card says "Desde" before the lowest one', async () => {
    stubCatalogApi({ listings: [listed([product('varios', { priceVaries: true })])] });

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Pijama varios/i });
    // "Desde" is its own span, lighter than the price.
    expect(card.querySelector('.price')?.textContent).toMatch(/^Desde\s+\$\s12\.345$/);
  });

  it('given a product whose variants are all out of stock, when listed, then it appears with "Sold out"', async () => {
    stubCatalogApi({ listings: [listed([product('agotado', { soldOut: true }), product('con-stock')])] });

    renderRoute('/');
    await theListing();

    const soldOut = await screen.findByRole('link', { name: /Pijama agotado/i });
    expect(within(soldOut).getByText(es.catalog.soldOut)).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Pijama con-stock/i })).queryByText(es.catalog.soldOut))
      .not.toBeInTheDocument();
  });

  it('given a product with stock only in pink, when listed, then its card shows only the pink swatch (D-04)', async () => {
    stubCatalogApi({ listings: [listed([product('rosa', { colors: ['Rosa'] }), product('agotado', { soldOut: true })])] });

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(within(card).getAllByTestId('swatch')).toHaveLength(1);
    expect(within(card).getByTestId('swatch')).toHaveAttribute('title', 'Rosa');
    expect(within(card).getByText('Color: Rosa')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Pijama agotado/i })).queryByTestId('swatch')).not.toBeInTheDocument();
  });

  it('given 7 colors the map knows, when listed, then 3 show and "+4"', async () => {
    const colors = ['Rosa', 'Lila', 'Beige', 'Salvia', 'Negro', 'Celeste', 'Bordo'];
    stubCatalogApi({ listings: [listed([product('muchos', { colors })])] });

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Pijama muchos/i });
    expect(within(card).getAllByTestId('swatch').map((swatch) => swatch.getAttribute('title')))
      .toEqual(['Rosa', 'Lila', 'Beige']);
    expect(within(card).getByText('+4')).toBeInTheDocument();
    expect(within(card).getByText('Colores: Rosa, Lila, Beige, Salvia, Negro, Celeste y Bordo')).toBeInTheDocument();
  });

  it('given two named designs, when listed, then one print circle and "2 diseños" are a pill on the photo, without the names, and the sizes keep their own row (T-E7-71, T-E7-98)', async () => {
    const colors = ['Snoopy en su casita', 'Snoopy y amigos'];
    stubCatalogApi({ listings: [listed([product('snoopy', { colors, sizes: [{ size: 'Unico', inStock: true }] })])] });

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Pijama snoopy/i });
    expect(within(card).getAllByTestId('swatch')).toHaveLength(1);
    expect(within(card).getByText(es.catalog.designs(2))).toHaveAttribute('aria-hidden', 'true');
    expect(within(card).queryByText('Snoopy en su casita')).not.toBeInTheDocument();
    expect(within(card).getByText('Colores: Snoopy en su casita y Snoopy y amigos')).toBeInTheDocument();
    expect(card.querySelector('.card-media .swatches-mini')).not.toBeNull();
    expect(card.querySelector('.card-meta .swatches-mini')).toBeNull();
    expect(card.querySelector('.card-meta .card-sizes')).toHaveTextContent(es.product.oneSize(null));
    // T-E7-100: the top-right corner, clear of the sizes' plaque.
    expect(catalogCss).toMatch(/\.card-media \.swatches-mini \{[^}]*position: absolute;[^}]*top: var\(--space-2\);[^}]*right: var\(--space-2\);/);
    expect(catalogCss).toMatch(/\.card-media \.swatches-mini:has\(\.dot\) \{[^}]*border-radius: var\(--radius-pill\);/);
  });

  it('given a product whose only color is a design or "Estampado", when listed, then its card shows no circle and screen readers still hear its color (T-E7-88)', async () => {
    stubCatalogApi({
      listings: [listed([product('kuromi', { colors: ['Kuromi lila'] }), product('pooh', { colors: ['Estampado'] })])],
    });

    renderRoute('/');
    await theListing();

    const kuromi = await screen.findByRole('link', { name: /Pijama kuromi/i });
    expect(within(kuromi).queryByTestId('swatch')).not.toBeInTheDocument();
    expect(within(kuromi).queryByText(/diseños/)).not.toBeInTheDocument();
    expect(within(kuromi).getByText('Color: Kuromi lila')).toBeInTheDocument();
    const pooh = screen.getByRole('link', { name: /Pijama pooh/i });
    expect(within(pooh).queryByTestId('swatch')).not.toBeInTheDocument();
    expect(within(pooh).getByText('Color: Estampado')).toBeInTheDocument();
  });

  it('given a name typed in capitals and the size "Unico", when listed, then the card shows it in title case and "Talle único" (T-E7-71, T-E7-130)', async () => {
    stubCatalogApi({
      listings: [listed([{ ...product('kuromi'), name: 'TOALLON KUROMI', sizes: [{ size: 'Unico', inStock: true }] }])],
    });

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Toallon Kuromi/ });
    expect(within(card).getByRole('heading', { name: 'Toallon Kuromi' })).toBeInTheDocument();
    expect(card.querySelector('.card-sizes')).toHaveTextContent(es.product.oneSize(null));
    expect(card).toHaveAccessibleName(expect.stringContaining(es.product.oneSize(null)) as string);
  });

  it('given a new and an older product, when listed, then only the new one says "Nuevo" (D-05)', async () => {
    stubCatalogApi({ listings: [listed([product('nuevo', { isNew: true }), product('viejo')])] });

    renderRoute('/');
    await theListing();

    const fresh = await screen.findByRole('link', { name: /Pijama nuevo/i });
    expect(within(fresh).getByText(es.catalog.isNew)).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Pijama viejo/i })).queryByText(es.catalog.isNew))
      .not.toBeInTheDocument();
  });

  it('given 30 matches, when the listing opens, then it reads "30 productos" with 24 cards and "Ver más" (D-11)', async () => {
    stubCatalogApi({ listings: [listed(products(24, 'p'), true, 30), listed(products(6, 'q'), false, 30)] });

    renderRoute('/');
    await theListing();

    expect(await listing().findAllByRole('listitem')).toHaveLength(24);
    expect(listing().getByText('30 productos')).toHaveAttribute('role', 'status');
    // E7: how far the visitor got, above the button.
    expect(screen.getByText(es.catalog.seenOf(24, 30))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: es.catalog.showMore }));
    await waitFor(() => {
      expect(listing().getAllByRole('listitem')).toHaveLength(30);
    });
    expect(listing().getByText('30 productos')).toHaveAttribute('role', 'status');
  });

  it('given "Ver más" pressed, when the next page is on its way, then the button says "Cargando…", is busy and disabled', async () => {
    let arrive: (page: unknown) => void = () => undefined;
    // The second page waits until the test lets it arrive.
    const secondPage = new Promise((resolve) => {
      arrive = resolve;
    });
    stubCatalogApi({ listings: [listed(products(24, 'p'), true, 30), secondPage, listed([], false, 30)] });
    renderRoute('/');
    await theListing();
    await listing().findAllByRole('listitem');

    await userEvent.click(screen.getByRole('button', { name: es.catalog.showMore }));

    const button = screen.getByRole('button', { name: es.catalog.loadingMore });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAttribute('aria-busy', 'true');
    arrive(listed(products(6, 'q'), false, 30));
    await waitFor(() => {
      expect(listing().getAllByRole('listitem')).toHaveLength(30);
    });
  });

  it('given matches, when the listing opens, then the filter bar holds only its buttons and the count, the sort and the bar share one toolbar (T-E7-70, T-E7-76)', async () => {
    stubCatalogApi({ listings: [listed(products(3, 'p'), false, 3)] });

    renderRoute('/');
    await theListing();

    const count = await listing().findByText('3 productos');
    const bar = listing().getByRole('group', { name: es.filters.bar });
    const sort = listing().getByRole('combobox', { name: es.sort.label });
    expect(bar.parentElement).not.toContainElement(count);
    // The toolbar lays them out: one row with the sort from 860 px, the count's own row below (catalog.css).
    const toolbar = count.closest('.listing-toolbar');
    expect(toolbar).toContainElement(bar);
    expect(toolbar).toContainElement(sort);
    expect(toolbar).toContainElement(listing().getByRole('group', { name: es.catalog.view }));
    // The label stays for screen readers only: "Novedades" beside the count already reads as an order.
    expect(listing().getByText(es.sort.label)).toHaveClass('visually-hidden');
  });

  it('given a price with cents, when its card shows, then it is the exact amount that is charged (T-E7-161)', async () => {
    stubCatalogApi({ listings: [listed([product('con-centavos', { fromPriceCents: 1_028_342 })])] });

    renderRoute('/');

    expect(await screen.findByRole('link', { name: /con-centavos/i })).toHaveTextContent(/\$\s10\.283,42/);
  });

  it('given one match, when the listing opens, then it reads "1 producto"', async () => {
    stubCatalogApi({ listings: [listed([product('solo')])] });

    renderRoute('/categoria/verano');

    expect(await screen.findByText('1 producto')).toHaveAttribute('role', 'status');
  });

  it('given a category listing, when it renders, then the first four photos load eagerly and the first two first (T-E6-02)', async () => {
    stubCatalogApi({ listings: [listed(products(6, 'p'))] });

    renderRoute('/categoria/verano');

    await within(screen.getByRole('main')).findAllByRole('listitem');
    const photos = screen.getAllByTestId('blurred-image').map((image) => within(image).getByRole('presentation'));
    expect(photos.map((photo) => photo.getAttribute('loading'))).toEqual(
      ['eager', 'eager', 'eager', 'eager', 'lazy', 'lazy'],
    );
    expect(photos.map((photo) => photo.getAttribute('fetchpriority'))).toEqual(
      ['high', 'high', 'auto', 'auto', 'auto', 'auto'],
    );
  });

  it('given more than 24 matches, when the catalog opens, then 24 are shown and a button to show more', async () => {
    const get = stubCatalogApi({ listings: [listed(products(24, 'first'), true), listed(products(3, 'second'))] });
    renderRoute('/');
    await theListing();

    expect(await listing().findAllByRole('listitem')).toHaveLength(24);
    await userEvent.click(screen.getByRole('button', { name: es.catalog.showMore }));

    await waitFor(() => {
      expect(listing().getAllByRole('listitem')).toHaveLength(27);
    });
    expect(screen.queryByRole('button', { name: es.catalog.showMore })).not.toBeInTheDocument();
    expect(queriesTo(get, PRODUCTS)).toEqual([{ page: 0 }, { page: 1 }]);
  });

  it('given a failure loading more, when "Show more" is pressed, then the loaded products stay and it can retry', async () => {
    stubCatalogApi({ listings: [listed(products(24, 'first'), true), answer(503)] });
    renderRoute('/');
    await theListing();

    await userEvent.click(await screen.findByRole('button', { name: es.catalog.showMore }));

    expect(await screen.findByText(es.catalog.loadMoreError)).toBeInTheDocument();
    expect(listing().getAllByRole('listitem')).toHaveLength(24);
    expect(screen.getByRole('button', { name: es.catalog.showMore })).toBeEnabled();
  });

  it('given a category, when it opens, then only its products are requested', async () => {
    const get = stubCatalogApi({ listings: [listed([product('invierno')])] });

    renderRoute('/categoria/pijamas-de-invierno');

    expect(await screen.findByRole('link', { name: /Pijama invierno/i })).toBeInTheDocument();
    expect(queriesTo(get, PRODUCTS)).toEqual([{ category: 'pijamas-de-invierno', page: 0 }]);
    expect(queriesTo(get, '/api/catalog/filters')).toContainEqual({ category: 'pijamas-de-invierno' });
  });

  it('given a category without products, when it opens, then a message links to the full catalog', async () => {
    stubCatalogApi({ listings: [listed([])] });

    renderRoute('/categoria/vacia');

    expect(await screen.findByText(es.catalog.emptyCategory)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: es.catalog.seeAll })).toHaveAttribute('href', '/');
  });

  it('given an unknown or inactive category, when it opens, then the 404 page shows (T-E7-117)', async () => {
    stubCatalogApi({ listings: [answer(404, { status: 404 })], filters: answer(404, { status: 404 }) });

    renderRoute('/categoria/no-existe');

    expect(await screen.findByRole('heading', { level: 1, name: es.notFound.title })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: es.notFound.backToStore })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('group', { name: es.filters.bar })).not.toBeInTheDocument();
    expect(screen.queryByText(es.catalog.emptyCategory)).not.toBeInTheDocument();
  });

  it('given a product without photos, when listed, then its card shows no photo', async () => {
    stubCatalogApi({ listings: [listed([product('sin-foto', { image: null } as unknown as Partial<ListItem>)])] });

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Pijama sin-foto/i });
    expect(within(card).queryByRole('img')).not.toBeInTheDocument();
    expect(within(card).getByTestId('no-photo')).toBeInTheDocument();
  });

  it('given a product with two photos, when listed, then the second one is asked for only under the mouse, and is decorative (T-E7-14, T-E7-129)', async () => {
    const second = { ...product('segunda').image, files: [{ width: 400, url: '/media/rosa-2-400.webp' }] };
    stubCatalogApi({ listings: [listed([product('rosa', { secondImage: second }), product('una-foto')])] });

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(within(card).queryByTestId('second-photo')).not.toBeInTheDocument();
    await userEvent.hover(card);
    const photo = within(card).getByTestId('second-photo');
    // It fades in once it has arrived.
    expect(photo).not.toHaveClass('ready');
    fireEvent.load(photo);
    expect(photo).toHaveClass('ready');
    expect(photo).toHaveAttribute('src', '/media/rosa-2-400.webp');
    expect(photo).toHaveAttribute('alt', '');
    expect(photo).toHaveAttribute('srcset');
    const single = screen.getByRole('link', { name: /Pijama una-foto/i });
    expect(within(single).queryByTestId('second-photo')).not.toBeInTheDocument();
  });

  it('given a grid and then the list, when shown, then only the grid cards are embroidered labels, each still one link (T-E7-129)', async () => {
    stubCatalogApi({ listings: [listed([product('rosa', { soldOut: true })])] });
    renderRoute('/categoria/verano');

    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(card).toHaveClass('framed');
    expect(card).toHaveClass('sold-out');
    const corners = [...card.querySelectorAll('.card-corners')];
    expect(corners.map((corner) => corner.getAttribute('aria-hidden'))).toEqual(['true', 'true']);
    expect(within(card).queryByRole('link')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: es.catalog.listView }));

    expect(card).not.toHaveClass('framed');
    expect(card.querySelector('.card-corners')).toBeNull();
  });

  it('given a listing on its way, when it loads, then the card placeholders show, and a band of light crosses them by transform only, still under reduced motion (T-E7-96)', async () => {
    // A listing that never answers keeps the placeholders on screen.
    stubCatalogApi({ listings: [new Promise(() => undefined)] });

    renderRoute('/categoria/verano');

    const placeholders = await vi.waitFor(() => {
      const cards = document.querySelectorAll('.skeleton-card');
      expect(cards.length).toBeGreaterThan(0);
      return cards;
    });
    expect(placeholders[0]?.querySelector('.skeleton-ph')).not.toBeNull();
    expect(placeholders[0]?.querySelectorAll('.skeleton-text')).toHaveLength(2);

    expect(catalogCss).toMatch(/\.skeleton-ph::after,\s*\.skeleton-text::after \{[^}]*transform: translateX\(-100%\);/);
    expect(catalogCss).toMatch(/@keyframes skeleton-shimmer \{\s*to \{\s*transform: translateX\(100%\);\s*\}\s*\}/);
    // Only with motion allowed: the band never moves under reduced motion.
    expect(catalogCss).toMatch(
      /@media \(prefers-reduced-motion: no-preference\) \{\s*\.skeleton-ph::after,\s*\.skeleton-text::after \{\s*animation: skeleton-shimmer 1\.6s/,
    );
    expect(catalogCss).not.toMatch(/animation: pulse/);
  });

  it('given its styles, when read, then the second photo shows on hover after a short pause and leaves at once (T-E7-88)', () => {
    expect(catalogCss).toMatch(/\.card:hover \.card-second-photo\.ready \{\s*opacity: 1;\s*transition-delay: 120ms;\s*\}/);
    // The delay is on the hover only: the resting rule has none, so leaving starts at once.
    expect(/\.card-second-photo \{[^}]*transition-delay/.test(catalogCss.replace(/\.card:hover \.card-second-photo\.ready \{[^}]*\}/, '')))
      .toBe(false);
  });

  it('given letter sizes loaded as XL, S, M and L, when listed, then the card shows them as S, M, L, XL', async () => {
    const sizes = [
      { size: 'XL', inStock: true },
      { size: 'S', inStock: true },
      { size: 'M', inStock: true },
      { size: 'L', inStock: true },
    ];
    stubCatalogApi({ listings: [listed([product('rosa', { sizes })])] });

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    const shown = card.querySelectorAll('.card-sizes span[aria-hidden]:not(.card-sizes-label)');
    expect([...shown].map((size) => size.textContent)).toEqual(['S', 'M', 'L', 'XL']);
    expect(card).toHaveAccessibleName(expect.stringContaining(es.catalog.sizes(['S', 'M', 'L', 'XL'])) as string);
  });

  it('given sizes S, M and L with M out of stock, when listed, then the card shows only S and L, in a row of their own (T-E7-98)', async () => {
    const sizes = [
      { size: 'S', inStock: true },
      { size: 'M', inStock: false },
      { size: 'L', inStock: true },
    ];
    stubCatalogApi({ listings: [listed([product('rosa', { sizes })])] });

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(card).toHaveAccessibleName(expect.stringContaining(es.catalog.sizes(['S', 'L'])) as string);
    const shown = card.querySelectorAll('.card-sizes span[aria-hidden]:not(.card-sizes-label)');
    expect([...shown].map((size) => size.textContent)).toEqual(['S', 'L']);
    expect(card.querySelector('.card-sizes .out')).toBeNull();
    expect(card.querySelector('.card-sizes-label')).toHaveTextContent(es.catalog.sizesLabel);
    // The sizes have their row to themselves (centered on the photo's edge since T-E7-100; left-aligned in T-E7-98).
    expect(card.querySelector('.card-meta')?.children).toHaveLength(1);
  });

  it('given sizes 6 and 8 with stock only in 8, when listed, then the card says "Solo talle 8"; a sold-out one says "Agotado" there (T-E7-98, T-E7-130)', async () => {
    stubCatalogApi({
      listings: [
        listed([
          product('uno', { sizes: [{ size: '6', inStock: false }, { size: '8', inStock: true }] }),
          product('agotado', { soldOut: true, sizes: [{ size: '6', inStock: false }] }),
        ]),
      ],
    });

    renderRoute('/');
    await theListing();

    const one = await screen.findByRole('link', { name: /Pijama uno/i });
    expect(one.querySelector('.card-sizes')?.textContent).toMatch(new RegExp(`${es.catalog.lastSizeLabel}\\s*8$`));
    expect(within(one).getByText(es.catalog.lastSize('8'))).toHaveClass('visually-hidden');
    // Words of the card's link, so a screen reader hears them too.
    const soldOut = screen.getByRole('link', { name: /Pijama agotado.*Agotado|Agotado.*Pijama agotado/i });
    expect(soldOut.querySelector('.card-sizes')).toHaveTextContent(es.catalog.soldOut);
    expect(soldOut.querySelector('.badge')).toBeNull();
  });

  it('given a product of one size, when listed, then its plaque says "Talle único" or "Talle 10", as its page does (T-E7-130, T-E7-141)', async () => {
    stubCatalogApi({
      listings: [
        listed([
          product('unico', { sizes: [{ size: 'Único', inStock: true }] }),
          product('diez', { sizes: [{ size: '10', inStock: true }] }),
        ]),
      ],
    });
    renderRoute('/');
    await theListing();

    const unique = (await screen.findByRole('link', { name: /Pijama unico/i })).querySelector('.card-sizes');
    expect(unique?.querySelectorAll('[aria-hidden]')).toHaveLength(1);
    expect(unique?.querySelector('.card-sizes-label')).toHaveTextContent(es.product.oneSize(null));
    const ten = screen.getByRole('link', { name: /Pijama diez/i }).querySelector('.card-sizes');
    expect(ten?.textContent).toMatch(new RegExp(`${es.catalog.sizeLabel}\\s*10$`));
    expect(ten?.querySelector('.visually-hidden')).toHaveTextContent(es.product.sizeNamed('10'));
  });

  it('given three units left or fewer, when listed, then its label says "Últimas unidades" instead of "Nuevo" (T-E7-130)', async () => {
    stubCatalogApi({
      listings: [listed([product('pocas', { isNew: true, availableUnits: 3 }), product('cuatro', { isNew: true, availableUnits: 4 })])],
    });
    renderRoute('/');
    await theListing();

    const few = await screen.findByRole('link', { name: /Pijama pocas/i });
    expect(within(few).getByText(es.catalog.lastUnits)).toHaveClass('badge', 'last');
    expect(within(few).queryByText(es.catalog.isNew)).not.toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Pijama cuatro/i })).getByText(es.catalog.isNew)).toBeInTheDocument();
  });

  it('given sizes in stock, when listed in the grid, then they are a cream plaque on the photo\'s bottom edge with a fleuron on each side, and long sizes drop the visible "Talle" (T-E7-100)', async () => {
    stubCatalogApi({
      listings: [
        listed([
          product('corto', { sizes: [{ size: '4', inStock: true }, { size: '8', inStock: true }] }),
          product('largo', { sizes: [{ size: 'Infantil/Adulto', inStock: true }, { size: '4', inStock: false }] }),
        ]),
      ],
    });

    renderRoute('/');
    await theListing();

    const short = (await screen.findByRole('link', { name: /Pijama corto/i })).querySelector('.card-sizes');
    const long = screen.getByRole('link', { name: /Pijama largo/i }).querySelector('.card-sizes');
    expect(short).not.toHaveAttribute('data-long');
    expect(long).toHaveAttribute('data-long');
    // Screen readers still hear "Talles: …" whole.
    expect(long?.querySelector('.visually-hidden')).toHaveTextContent(es.catalog.lastSize(es.catalog.wholeFamilySize));
    // Mounted half over the photo: the row rises half its height; a plaque of cream, a thin bordó edge and fleurons.
    expect(catalogCss).toMatch(/\.card-meta \{[^}]*justify-content: center;[^}]*margin-top: calc\(var\(--space-3\) \* -1\);/);
    expect(catalogCss).toMatch(/\.card \.card-sizes \{[^}]*max-width: 92%;[^}]*border: 1px solid var\(--plaque-edge\);[^}]*background: var\(--bg\);/);
    expect(catalogCss).toMatch(/\.card \.card-sizes::before,\s*\.card \.card-sizes::after \{[^}]*background: url\('[^']*fleuron\.svg'\)/);
    expect(catalogCss).toMatch(/\.card \.card-sizes::before \{[^}]*transform: scaleX\(-1\);/);
    expect(catalogCss).toMatch(/\.card \.card-sizes\[data-long\] \.card-sizes-label \{\s*display: none;/);
  });

  it('given the grid, when styled, then rows are 32 px apart and columns 16, and each photo has its 1 px sand ring over it (T-E7-98)', () => {
    expect(catalogCss).toMatch(/\.product-grid \{[^}]*gap: var\(--space-8\) var\(--space-4\);/);
    expect(catalogCss).toMatch(/\.card-media::after \{[^}]*box-shadow: inset 0 0 0 1px var\(--photo-edge\);[^}]*pointer-events: none;/);
  });

  it('given numeric sizes loaded as 12, 14 and 4, when listed, then the card shows them as 4, 12, 14', async () => {
    const sizes = [
      { size: '12', inStock: true },
      { size: '14', inStock: true },
      { size: '4', inStock: true },
    ];
    stubCatalogApi({ listings: [listed([product('rosa', { sizes })])] });

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    const shown = card.querySelectorAll('.card-sizes span[aria-hidden]:not(.card-sizes-label)');
    expect([...shown].map((size) => size.textContent)).toEqual(['4', '12', '14']);
  });

  it('given sizes 6 to 18, when listed, then the card shows as many as fit 5 characters and "+N", never cut (T-E7-71)', async () => {
    const sizes = ['6', '8', '10', '12', '16', '18'].map((size) => ({ size, inStock: true }));
    stubCatalogApi({ listings: [listed([product('rosa', { sizes })])] });

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    const shown = card.querySelectorAll('.card-sizes span[aria-hidden]:not(.card-sizes-label)');
    expect([...shown].map((size) => size.textContent)).toEqual(['6', '8', '10', '+3']);
    expect(card).toHaveAccessibleName(expect.stringContaining(es.catalog.sizes(['6', '8', '10', '12', '16', '18'])) as string);
  });

  it('given a phone and a product with two photos, when its photo is swiped, then the second shows and it does not open (T-E7-32)', async () => {
    // jsdom has no pointer capture.
    HTMLElement.prototype.setPointerCapture = vi.fn();
    const second = { files: [{ width: 400, url: '/media/rosa-2-400.webp' }] };
    stubCatalogApi({ listings: [listed([product('rosa', { secondImage: second })])] });
    const { router } = renderRoute('/');
    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    const photo = within(card).getByRole('presentation');
    expect(within(card).queryByTestId('second-photo')).not.toBeInTheDocument();

    fireEvent.pointerDown(photo, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 100 });
    fireEvent.pointerMove(photo, { pointerId: 1, pointerType: 'touch', clientX: 140, clientY: 102 });
    fireEvent.pointerUp(photo, { pointerId: 1, pointerType: 'touch', clientX: 90, clientY: 102 });
    fireEvent.click(photo);

    // Requested only now that a finger touched it
    expect(within(card).getByTestId('second-photo')).toBeInTheDocument();
    expect(within(card).getByTestId('photo-dots').children[1]).toHaveClass('on');
    expect(router.state.location.pathname).toBe('/');

    fireEvent.click(photo);
    expect(router.state.location.pathname).toBe('/producto/rosa');
  });

  it('given the listing fails, when the shop opens, then an error offers to retry', async () => {
    stubCatalogApi({ listings: [answer(500), listed([product('rosa')])] });
    renderRoute('/');
    await theListing();

    await userEvent.click(await screen.findByRole('button', { name: es.catalog.retry }));

    expect(await screen.findByRole('link', { name: /Pijama rosa/i })).toBeInTheDocument();
  });
});

describe('grid or list view (T-E7-06, changes to UC-01)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    sessionStorage.clear();
    localStorage.clear();
  });

  const toggle = () => within(screen.getByRole('group', { name: es.catalog.view }));

  it('given the grid, when "list" is chosen, then the products show as a list and the URL does not change', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    const { router } = renderRoute('/categoria/pijamas?talle=M');
    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(toggle().getByRole('button', { name: es.catalog.gridView })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(toggle().getByRole('button', { name: es.catalog.listView }));

    expect(toggle().getByRole('button', { name: es.catalog.listView })).toHaveAttribute('aria-pressed', 'true');
    expect(toggle().getByRole('button', { name: es.catalog.gridView })).toHaveAttribute('aria-pressed', 'false');
    expect(card.closest('ul')).toHaveClass('list-view');
    expect(router.state.location.pathname + router.state.location.search).toBe('/categoria/pijamas?talle=M');
  });

  it('given a product with two photos, when the list is chosen, then its card drops the second one (T-E7-14)', async () => {
    const second = { files: [{ width: 400, url: '/media/rosa-2-400.webp' }] };
    stubCatalogApi({ listings: [listed([product('rosa', { secondImage: second })])] });
    renderRoute('/categoria/pijamas');
    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    await userEvent.hover(card);
    expect(within(card).getByTestId('second-photo')).toBeInTheDocument();

    await userEvent.click(toggle().getByRole('button', { name: es.catalog.listView }));

    expect(within(card).queryByTestId('second-photo')).not.toBeInTheDocument();
  });

  it('given a new and a sold-out product, when the list is chosen, then their labels leave the photo for words beside the colors (T-E7-70)', async () => {
    stubCatalogApi({
      listings: [listed([product('nuevo', { isNew: true, colors: ['Rosa'] }), product('agotado', { soldOut: true })])],
    });
    renderRoute('/categoria/pijamas');
    const fresh = await screen.findByRole('link', { name: /Pijama nuevo/i });
    expect(within(fresh).getByText(es.catalog.isNew)).toHaveClass('badge');

    await userEvent.click(toggle().getByRole('button', { name: es.catalog.listView }));

    const tag = within(fresh).getByText(es.catalog.isNew);
    expect(tag).toHaveClass('card-tag');
    expect(tag.closest('.card-media')).toBeNull();
    expect(tag.closest('.card-meta-start')).not.toBeNull();
    const soldOut = screen.getByRole('link', { name: /Pijama agotado/i });
    expect(within(soldOut).getByText(es.catalog.soldOut)).toHaveClass('card-tag');
  });

  it('given a product both new and sold out, when listed in the grid or the list, then its card says only "Agotado" (T-E7-79)', async () => {
    stubCatalogApi({ listings: [listed([product('ultimo', { isNew: true, soldOut: true })])] });

    renderRoute('/categoria/pijamas');

    const card = await screen.findByRole('link', { name: /Pijama ultimo/i });
    expect(card.querySelectorAll('.badge')).toHaveLength(0);
    expect(within(card).getByText(es.catalog.soldOut)).toHaveClass('card-sizes', 'sold-out');
    expect(within(card).queryByText(es.catalog.isNew)).not.toBeInTheDocument();

    await userEvent.click(toggle().getByRole('button', { name: es.catalog.listView }));

    expect(within(card).getByText(es.catalog.soldOut)).toHaveClass('card-tag', 'sold-out');
    expect(within(card).queryByText(es.catalog.isNew)).not.toBeInTheDocument();
  });

  it('given the list, when a row shows, then it is one link with the name, the sizes under it and the price last, without a chevron (T-E7-141)', async () => {
    stubCatalogApi({ listings: [listed([product('rosa', { sizes: [{ size: 'M', inStock: true }] })])] });
    renderRoute('/categoria/pijamas');
    const card = await screen.findByRole('link', { name: /Pijama rosa/i });

    await userEvent.click(toggle().getByRole('button', { name: es.catalog.listView }));

    expect([...card.children].map((part) => part.classList[0])).toEqual(['card-media', 'card-title', 'card-meta', 'price']);
    expect(card.closest('li')?.querySelectorAll('a, button')).toHaveLength(1);
  });

  it('given more products loaded, when the visitor comes back from one, then the same pages and place show again (T-E7-141)', async () => {
    const all = Array.from({ length: 4 }, (_, index) => product(`n${String(index)}`));
    const get = stubCatalogApi({
      listings: [
        listed(all.slice(0, 2), true, 4),
        listed(all.slice(2), false, 4),
        listed(all.slice(0, 2), true, 4),
        listed(all.slice(2), false, 4),
      ],
    });
    const scrollBy = vi.fn();
    vi.stubGlobal('scrollBy', scrollBy);
    vi.spyOn(HTMLUListElement.prototype, 'offsetTop', 'get').mockReturnValue(300);
    const first = renderRoute('/categoria/pijamas');
    await userEvent.click(await screen.findByRole('button', { name: es.catalog.showMore }));
    await screen.findByRole('link', { name: /Pijama n3/i });
    fireEvent.scroll(window);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    first.unmount();
    expect(scrollBy).not.toHaveBeenCalled();

    renderRoute('/categoria/pijamas');

    // The cache is gone, as after a reload: the second page is asked for again before going to the place.
    await screen.findByRole('link', { name: /Pijama n3/i });
    expect(scrollBy).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
    expect(get.mock.calls.filter(([path]) => path === '/api/catalog/products')).toHaveLength(4);
  });

  it('given the list chosen, when another listing opens in the same visit, then it shows as a list too', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')]), listed([product('rosa')])] });
    const first = renderRoute('/categoria/pijamas');
    await userEvent.click(await screen.findByRole('button', { name: es.catalog.listView }));
    first.unmount();

    renderRoute('/');
    await theListing();

    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(card.closest('ul')).toHaveClass('list-view');
    expect(toggle().getByRole('button', { name: es.catalog.listView })).toHaveAttribute('aria-pressed', 'true');
  });
});
