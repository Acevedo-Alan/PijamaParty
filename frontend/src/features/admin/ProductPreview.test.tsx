import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { adminProduct, category, photo, signedIn, stubApi, variant } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

const messages = esAdmin.preview;
const edit = esAdmin.productEdit;

/** A computer's window, where the preview is beside the form (jsdom has no matchMedia). */
function stubWideScreen() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

function stubProduct(changes: Parameters<typeof adminProduct>[0] = {}, routes: Record<string, unknown> = {}) {
  const product = adminProduct({
    sizes: ['S', 'M'],
    colors: ['Rosa'],
    variants: [variant('S', 'Rosa', 2_000_000), variant('M', 'Rosa', 2_000_000)],
    images: [photo('a')],
    ...changes,
  });
  const row = { productId: product.id, productName: product.name, size: 'S', color: 'Rosa', onHand: 4, reserved: 0 };
  return stubApi({
    'GET /api/admin/auth/me': signedIn,
    'GET /api/admin/catalog/categories': answer(200, [category('c-1', 'Pijamas')]),
    'GET /api/admin/catalog/products/{id}': answer(200, product),
    'GET /api/admin/catalog/stock': answer(200, {
      items: [{ ...row, variantId: 'v-S-Rosa', sku: 'PP-S', available: 4 }],
      hasMore: false,
    }),
    'GET /api/admin/catalog/categories/{id}/size-guide': answer(200, {}),
    'GET /api/shipping/rates': answer(200, { zones: [], freeShippingThresholdCents: null }),
    ...routes,
  });
}

/** What is drawn inside the preview's frame. */
async function framePage() {
  const frame = await screen.findByTitle<HTMLIFrameElement>(messages.productFrame);
  await waitFor(() => {
    expect(frame.contentDocument?.body.querySelector('h1')).toBeTruthy();
  });
  return within(frame.contentDocument!.body); // eslint-disable-line @typescript-eslint/no-non-null-assertion
}

describe('the preview of a product being edited (UC-50)', () => {
  beforeEach(stubWideScreen);
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('given a hidden product, when it opens, then the preview shows it and says shoppers do not see it yet', async () => {
    stubProduct();
    renderRoute('/admin/productos/p-1');

    const page = await framePage();
    const panel = within(screen.getByRole('region', { name: messages.title }));
    expect(panel.getByText(messages.hidden)).toBeInTheDocument();
    expect(panel.getByText(messages.hiddenNote)).toBeInTheDocument();
    expect(await page.findByRole('radio', { name: /^S/ })).toBeEnabled();
    expect(page.getByRole('radio', { name: /^Talle M/ })).toBeDisabled();
  });

  it('given a name and a price being typed, when previewed, then they show at once and nothing is sent', async () => {
    const api = stubProduct({ published: true });
    renderRoute('/admin/productos/p-1');
    const page = await framePage();

    const name = screen.getByLabelText(esAdmin.productForm.name);
    await userEvent.clear(name);
    await userEvent.type(name, 'Pijama nuevo');
    const price = screen.getByLabelText(esAdmin.variants.priceLabel('S', 'Rosa'));
    await userEvent.clear(price);
    await userEvent.type(price, '15000');

    expect(page.getByRole('heading', { level: 1 })).toHaveTextContent('Pijama Nuevo');
    expect(page.getAllByText(/15\.000/).length).toBeGreaterThan(0);
    expect(screen.getByText(messages.publishedUnsaved)).toBeInTheDocument();
    expect(api.calls.every(({ method }) => method === 'GET')).toBe(true);
  });

  it('given a size picked in the preview, when "Agregar" is pressed, then nothing is sent', async () => {
    const api = stubProduct();
    renderRoute('/admin/productos/p-1');
    const page = await framePage();

    await userEvent.click(await page.findByRole('radio', { name: /^S/ }));
    await userEvent.click(page.getByRole('button', { name: new RegExp(es.product.addToCart) }));

    expect(api.calls.every(({ method }) => method === 'GET')).toBe(true);
  });

  it('given unsaved changes, when "Guardar cambios" is pressed, then the details and each typed price are sent', async () => {
    const saved = adminProduct({ sizes: ['S'], colors: ['Rosa'], variants: [variant('S', 'Rosa', 1_500_000)] });
    const api = stubProduct(
      { variants: [variant('S', 'Rosa', 2_000_000)], sizes: ['S'] },
      {
        'PUT /api/admin/catalog/products/{id}': answer(200, saved),
        'PATCH /api/admin/catalog/variants/{id}': answer(200, saved),
      },
    );
    renderRoute('/admin/productos/p-1');

    const price = await screen.findByLabelText(esAdmin.variants.priceLabel('S', 'Rosa'));
    expect(screen.getByRole('button', { name: edit.allSaved })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.clear(price);
    await userEvent.type(price, '15000');
    // Publishing waits for the save: it would publish what is stored, not what is on screen.
    expect(screen.getByRole('button', { name: edit.publish })).toHaveAccessibleDescription(edit.saveFirst);
    await userEvent.click(screen.getByRole('button', { name: edit.saveChanges }));

    expect(await screen.findByRole('button', { name: edit.allSaved })).toBeInTheDocument();
    expect(api.callsTo('PATCH /api/admin/catalog/variants/{id}').map(({ options }) => options.body)).toEqual([
      { priceCents: 1_500_000 },
    ]);
  });

  it('given a phone, when "Vista previa" is pressed, then it opens over the screen and closes back to the form', async () => {
    vi.unstubAllGlobals();
    stubProduct();
    renderRoute('/admin/productos/p-1');

    await userEvent.click(await screen.findByRole('button', { name: messages.open }));
    const dialog = screen.getByRole('dialog', { name: messages.title });
    await userEvent.click(within(dialog).getByRole('button', { name: messages.close }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByLabelText(esAdmin.productForm.name)).toBeInTheDocument();
  });
});
