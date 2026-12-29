import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { category, connectionLost, problem, signedIn, stubApi, type RequestOptions } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { saveFile } from '../account/fileDownload.ts';

vi.mock('../account/fileDownload.ts', () => ({ saveFile: vi.fn() }));

const messages = esAdmin.productImport;
const PREVIEW = 'POST /api/admin/catalog/product-imports/preview';
const IMPORT = 'POST /api/admin/catalog/product-imports';
const NEW_CATEGORY = 'POST /api/admin/catalog/categories';
const CATEGORIES = 'GET /api/admin/catalog/categories';

const CSV = `nombre,descripcion,precio,categoria,talles,colores,stock
Pijama Luna,Suave,27850.50,Pijamas (revisar adulto/infantil),,,4
Bata Sol,,100,Batas,,,
medias 3/4 el eternauta,,100,Medias,,,
Sin precio,,,Pijamas,,,
Rota,con, coma,100,Batas,,,
`;

function planned(more: Record<string, unknown>) {
  return {
    outcome: 'NEW',
    problems: [],
    sizes: ['Único'],
    colors: ['Único'],
    priceCents: 10_000,
    reviewCategory: false,
    reviewPrice: false,
    stockIgnored: false,
    ...more,
  };
}

const plan = {
  newCategories: ['Batas'],
  rows: [
    planned({
      category: { id: 'c-1', name: 'Pijamas' },
      priceCents: 2_785_050,
      reviewCategory: true,
      reviewPrice: true,
      stockIgnored: true,
    }),
    planned({ category: { id: null, name: 'Batas' } }),
    { outcome: 'EXISTS', product: { id: 'p-9', name: 'Medias 3/4 EL ETERNAUTA', slug: 'medias-3-4-el-eternauta' } },
    { outcome: 'REJECTED', problems: ['EMPTY_PRICE'] },
  ],
};

function created({ body }: RequestOptions) {
  const { name } = (body as { row: { name: string } }).row;
  return answer(201, { id: `p-${name}`, name, slug: name.toLowerCase().replaceAll(' ', '-') });
}

function givenApi(routes: Record<string, unknown> = {}) {
  return stubApi({
    'GET /api/admin/auth/me': signedIn,
    [PREVIEW]: answer(200, plan),
    [NEW_CATEGORY]: answer(201, category('c-2', 'Batas')),
    [CATEGORIES]: answer(200, [category('c-1', 'Pijamas'), category('c-2', 'Batas')]),
    [IMPORT]: created,
    ...routes,
  });
}

async function pickCsv(text = CSV) {
  renderRoute('/admin/productos/importar');
  await userEvent.upload(await screen.findByLabelText(messages.file), new File([text], 'productos.csv', { type: 'text/csv' }));
}

async function confirm(products: number) {
  const button = await screen.findByRole('button', { name: messages.confirm(products) });
  await userEvent.selectOptions(screen.getByLabelText(esAdmin.productForm.season), 'WINTER');
  await userEvent.selectOptions(screen.getByLabelText(esAdmin.productForm.audience), 'KIDS');
  await userEvent.click(button);
}

async function saved(button: string): Promise<string> {
  await userEvent.click(screen.getByRole('button', { name: button }));
  return (vi.mocked(saveFile).mock.lastCall?.[0] as Blob).text();
}

describe('product import (UC-49)', () => {
  beforeEach(() => {
    vi.mocked(saveFile).mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given a file, when picked, then the preview tells every kind of row and nothing is created', async () => {
    const api = givenApi();
    await pickCsv();

    expect(await screen.findByText(messages.summary(2))).toBeInTheDocument();
    expect(screen.getByText(messages.created(2))).toBeInTheDocument();
    expect(screen.getByText(messages.newCategories(1))).toBeInTheDocument();
    expect(screen.getByText(messages.existing(1))).toBeInTheDocument();
    expect(screen.getByText('Medias 3/4 EL ETERNAUTA')).toBeInTheDocument();
    expect(screen.getByText(messages.rejected(2))).toBeInTheDocument();
    expect(screen.getByText('Sin precio').closest('li')).toHaveTextContent(messages.problems.EMPTY_PRICE);
    expect(screen.getByText('Rota').closest('li')).toHaveTextContent(messages.misshapen);
    expect(screen.getByText(messages.toClassify(1))).toBeInTheDocument();
    expect(screen.getByText(messages.toPrice(1)).closest('details')).toHaveAttribute('open');
    expect(screen.getByText(messages.stockIgnored(1))).toBeInTheDocument();
    expect(api.callsTo(PREVIEW)[0]?.options.body).toMatchObject({ rows: [{ name: 'Pijama Luna', stock: '4' }, {}, {}, {}] });
    expect(api.callsTo(IMPORT)).toHaveLength(0);
    expect(api.callsTo(NEW_CATEGORY)).toHaveLength(0);
  });

  it('given a preview, when confirmed without the season and audience, then nothing is created', async () => {
    const api = givenApi();
    await pickCsv();
    await userEvent.click(await screen.findByRole('button', { name: messages.confirm(2) }));

    expect(api.callsTo(IMPORT)).toHaveLength(0);
  });

  it('given a preview, when confirmed, then it creates the category once and the products, and offers both files', async () => {
    const api = givenApi();
    await pickCsv();
    await confirm(2);

    expect(await screen.findByText(messages.progress.done)).toBeInTheDocument();
    expect(screen.getByText(messages.count(2, 2))).toBeInTheDocument();
    expect(api.callsTo(NEW_CATEGORY).map(({ options }) => options.body)).toEqual([{ name: 'Batas' }]);
    const shared = { material: 'Sin especificar', season: 'WINTER', audience: 'KIDS' };
    expect(api.callsTo(IMPORT).map(({ options }) => options.body)).toMatchObject([
      { row: { name: 'Pijama Luna', description: 'Suave', price: '27850.50' }, categoryId: 'c-1', ...shared },
      { row: { name: 'Bata Sol' }, categoryId: 'c-2', ...shared },
    ]);

    const report = (await saved(messages.downloadReport)).split('\r\n');
    expect(report[1]).toBe('1,Pijama Luna,pijama-luna,Pijamas,Creado,categoría; precio; stock no cargado,,');
    expect(report[2]).toBe('2,Bata Sol,bata-sol,Batas,Creado,sin descripción,,');
    expect(report[3]).toBe(`3,medias 3/4 el eternauta,medias-3-4-el-eternauta,Medias,Omitido,,${messages.alreadyExists},`);
    expect(report[4]).toBe(`4,Sin precio,,Pijamas,Con problemas,,${messages.problems.EMPTY_PRICE},`);
    expect(report[5]).toContain('5,Rota,');
    expect((await saved(messages.downloadFolders)).split('\r\n').slice(1, 4)).toEqual([
      'pijama-luna,Pijama Luna',
      'bata-sol,Bata Sol',
      'medias-3-4-el-eternauta,Medias 3/4 EL ETERNAUTA',
    ]);
  });

  it('given prices by size, when previewed, then each one is listed and the report has them', async () => {
    const sizePrices = [
      { size: 'S', priceCents: 2_750_000 },
      { size: 'M', priceCents: null },
    ];
    givenApi({
      [PREVIEW]: answer(200, { newCategories: [], rows: [planned({ category: { id: 'c-1', name: 'Pijamas' }, sizes: ['S', 'M'], sizePrices })] }),
    });
    await pickCsv('nombre,descripcion,precio,categoria,talles,precios_por_talle\nPijama Luna,Suave,28000,Pijamas,"S,M","S=27500,M="\n');

    const block = (await screen.findByText(messages.bySize(1))).closest('details');
    expect(block).toHaveTextContent(/S: \$\s?27\.500 · M: sin precio/);
    await confirm(1);
    await screen.findByText(messages.progress.done);
    const report = await saved(messages.downloadReport);
    expect(report).toContain('precios distintos por talle; talles sin precio');
    expect(report).toMatch(/S: \$\s?27\.500 · M: sin precio/);
  });

  it('given rows that bring some details, when confirming, then only the missing ones are asked and sent', async () => {
    const own = { material: 'Algodón', season: 'SUMMER', audience: 'KIDS', category: { id: 'c-1', name: 'Pijamas' } };
    const api = givenApi({ [PREVIEW]: answer(200, { newCategories: [], rows: [planned(own), planned({ ...own, audience: null })] }) });
    await pickCsv('nombre,descripcion,precio,categoria,material,temporada,publico\nLuna,a,100,Pijamas,Algodón,Verano,Infantil\nSol,a,100,Pijamas,Algodón,Verano,\n');
    const button = await screen.findByRole('button', { name: messages.confirm(2) });

    expect(screen.queryByLabelText(esAdmin.productForm.material)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(esAdmin.productForm.season)).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(esAdmin.productForm.audience), 'ADULTS');
    await userEvent.click(button);
    await screen.findByText(messages.progress.done);

    expect(api.callsTo(IMPORT).map(({ options }) => options.body)).toEqual([
      { row: expect.objectContaining({ name: 'Luna', season: 'SUMMER', audience: 'KIDS' }) as unknown, categoryId: 'c-1', audience: 'UNISEX' },
      { row: expect.objectContaining({ name: 'Sol', season: 'SUMMER', audience: '' }) as unknown, categoryId: 'c-1', audience: 'UNISEX' },
    ]);
  });

  it('given a file whose rows bring everything, when previewed, then it only asks to confirm', async () => {
    const api = givenApi({
      [PREVIEW]: answer(200, {
        newCategories: [],
        rows: [planned({ material: 'Algodón', season: 'SUMMER', audience: 'KIDS', category: { id: 'c-1', name: 'Pijamas' } })],
      }),
    });
    await pickCsv('nombre,descripcion,precio,categoria\nLuna,a,100,Pijamas\n');
    await userEvent.click(await screen.findByRole('button', { name: messages.confirm(1) }));

    expect(await screen.findByText(messages.progress.done)).toBeInTheDocument();
    expect(api.callsTo(IMPORT)).toHaveLength(1);
  });

  it('given a product the server refuses and one created meanwhile, when importing, then both are told apart', async () => {
    givenApi({ [IMPORT]: [problem(422, { problems: ['INVALID_PRICE'] }), problem(409, { slug: 'bata-sol' })] });
    await pickCsv();
    await confirm(2);

    expect(await screen.findByText(messages.progress.unfinished(0, 1))).toBeInTheDocument();
    expect(screen.getByText('Pijama Luna').closest('li')).toHaveTextContent(messages.problems.INVALID_PRICE);
    expect(screen.getByText(messages.existing(1))).toBeInTheDocument();
    expect(screen.getByText(messages.count(0, 2))).toBeInTheDocument();
    expect(await saved(messages.downloadReport)).toContain(`2,Bata Sol,bata-sol,Batas,Omitido,sin descripción,${messages.alreadyExists}`);
  });

  it('given a lost connection, when importing, then the others go on and the failed one can be sent again', async () => {
    const api = givenApi({ [IMPORT]: [connectionLost(), answer(201, { name: 'Bata Sol', slug: 'bata-sol' })] });
    await pickCsv();
    await confirm(2);

    await userEvent.click(await screen.findByRole('button', { name: messages.progress.retry(1) }));
    expect(await screen.findByText(messages.progress.done)).toBeInTheDocument();
    expect(api.callsTo(IMPORT)).toHaveLength(3);
  });

  it('given a file already imported, when picked, then there is nothing to create and the files can be downloaded', async () => {
    const [, , existing] = plan.rows;
    givenApi({ [PREVIEW]: answer(200, { newCategories: [], rows: [existing] }) });
    await pickCsv('nombre,descripcion,precio,categoria\nMedias 3/4 EL ETERNAUTA,,100,Medias\n');

    expect(await screen.findByText(messages.nothing)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Crear/ })).not.toBeInTheDocument();
    expect(await saved(messages.downloadFolders)).toContain('medias-3-4-el-eternauta,Medias 3/4 EL ETERNAUTA');
  });

  it('given a file that is not a CSV of products, when picked, then it says why and asks nothing to the server', async () => {
    const api = givenApi();
    await pickCsv('a;b\n1;2\n');

    expect(await screen.findByText(messages.fileProblems.MISSING_COLUMNS)).toBeInTheDocument();
    expect(api.callsTo(PREVIEW)).toHaveLength(0);
  });

  it('given a server that fails, when previewing, then it says so', async () => {
    givenApi({ [PREVIEW]: problem(500) });
    await pickCsv();

    expect(await screen.findByText(messages.previewFailed)).toBeInTheDocument();
  });
});
