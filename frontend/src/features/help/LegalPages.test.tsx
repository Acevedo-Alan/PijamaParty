import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { listed, stubCatalogApi } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

const description = () => document.querySelector('meta[name="description"]')?.getAttribute('content');
const robots = () => document.querySelector('meta[name="robots"]');

describe('legal pages (RNF-30.5, RNF-25, T-E6-06)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('given /privacidad, when it opens, then it shows every section, names the processors and links the cookies and data deletion pages', async () => {
    stubCatalogApi({ listings: [listed([])] });

    renderRoute('/privacidad');

    const main = within(await screen.findByRole('main'));
    expect(main.getByRole('heading', { level: 1, name: es.privacy.title })).toBeInTheDocument();
    expect(main.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(
      Object.values(es.privacy.sections).map((section) => section.title),
    );
    const { sharing } = es.privacy.sections;
    const shared = [sharing.payment, sharing.device, sharing.others].map((text) => main.getByText(text).textContent).join(' ');
    for (const processor of ['Mercado Pago', 'Correo Argentino', 'Google', 'Meta']) {
      expect(shared).toContain(processor);
    }
    expect(main.getByRole('link', { name: es.privacy.cookiesLink })).toHaveAttribute('href', '/cookies');
    expect(main.getByRole('link', { name: es.privacy.deletionLink })).toHaveAttribute('href', '/eliminacion-de-datos');
    expect(description()).toBe(es.seo.privacyDescription);
    expect(robots()).toBeNull();
  });

  it.each([
    ['names MODO', ['MERCADOPAGO', 'MODO'], true],
    ['does not name MODO', ['MERCADOPAGO'], false],
  ])('given the providers of the store, when /privacidad opens, then it %s (T-E3-45)', async (_what, providers, named) => {
    stubCatalogApi({ listings: [listed([])] });
    const get = vi.mocked(api.GET);
    const others = get.getMockImplementation() as unknown as (...args: unknown[]) => unknown;
    get.mockImplementation(((path: string, ...rest: unknown[]) =>
      path === '/api/checkout/payment-providers'
        ? Promise.resolve({ data: { providers }, response: new Response(null, { status: 200 }) })
        : others(path, ...rest)) as never);

    renderRoute('/privacidad');

    const main = within(await screen.findByRole('main'));
    await waitFor(() => {
      expect(get).toHaveBeenCalledWith('/api/checkout/payment-providers', expect.anything());
    });
    if (named) {
      expect(await main.findByText(es.privacy.sections.sharing.modo)).toBeInTheDocument();
    } else {
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(main.queryByText(/MODO/)).not.toBeInTheDocument();
    }
  });

  it('given /privacidad, then it says what Mercado Pago looks at in the device and that the store does not get it (T-E3-45)', () => {
    const { device } = es.privacy.sections.sharing;
    expect(device).toContain(
      'datos técnicos del dispositivo y de la conexión, por ejemplo el navegador, el sistema, el idioma, la zona horaria y la dirección IP',
    );
    expect(device).toContain('La tienda no recibe ni guarda ese análisis.');
  });

  it('given /cookies in a build with analytics, when it opens, then it lists the necessary and the optional cookies and the way to change the choice', async () => {
    vi.stubEnv('VITE_GA4_MEASUREMENT_ID', 'G-ABC123');
    stubCatalogApi({ listings: [listed([])] });

    renderRoute('/cookies');

    const main = within(await screen.findByRole('main'));
    expect(main.getByRole('heading', { level: 1, name: es.cookiesPolicy.title })).toBeInTheDocument();
    const necessary = within(main.getByRole('region', { name: es.cookiesPolicy.necessaryTitle }));
    expect(necessary.getAllByRole('listitem').map((cookie) => cookie.textContent)).toEqual(es.cookiesPolicy.necessary);
    const optional = within(main.getByRole('region', { name: es.cookiesPolicy.optionalTitle }));
    expect(optional.getAllByRole('listitem').map((cookie) => cookie.textContent)).toEqual(es.cookiesPolicy.optional);
    expect(main.getByRole('region', { name: es.cookiesPolicy.choiceTitle })).toBeInTheDocument();
    expect(main.getByRole('link', { name: es.cookiesPolicy.privacyLink })).toHaveAttribute('href', '/privacidad');
    expect(description()).toBe(es.seo.cookiesDescription);
    expect(robots()).toBeNull();
  });

  it('given /cookies in a build without analytics, when it opens, then it shows only the necessary cookies', async () => {
    vi.stubEnv('VITE_GA4_MEASUREMENT_ID', '');
    vi.stubEnv('VITE_META_PIXEL_ID', '');
    stubCatalogApi({ listings: [listed([])] });

    renderRoute('/cookies');

    const main = within(await screen.findByRole('main'));
    expect(main.getByRole('region', { name: es.cookiesPolicy.necessaryTitle })).toBeInTheDocument();
    expect(main.queryByRole('region', { name: es.cookiesPolicy.optionalTitle })).not.toBeInTheDocument();
    expect(main.queryByRole('region', { name: es.cookiesPolicy.choiceTitle })).not.toBeInTheDocument();
  });

  it('given /eliminacion-de-datos, when it opens, then it shows the steps, what is kept and links the privacy policy', async () => {
    stubCatalogApi({ listings: [listed([])] });

    renderRoute('/eliminacion-de-datos');

    const main = within(await screen.findByRole('main'));
    expect(main.getByRole('heading', { level: 1, name: es.dataDeletion.title })).toBeInTheDocument();
    const steps = within(main.getByRole('region', { name: es.dataDeletion.stepsTitle }));
    expect(steps.getAllByRole('listitem').map((step) => step.textContent)).toEqual(es.dataDeletion.steps);
    expect(main.getByRole('region', { name: es.dataDeletion.withoutAccessTitle })).toBeInTheDocument();
    expect(main.getByText(es.dataDeletion.what)).toBeInTheDocument();
    expect(main.getByRole('link', { name: es.dataDeletion.privacyLink })).toHaveAttribute('href', '/privacidad');
    expect(description()).toBe(es.seo.dataDeletionDescription);
    expect(robots()).toBeNull();
  });
});
