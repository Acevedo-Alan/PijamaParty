import { api } from '../../api/client.ts';
import type { components } from '../../api/schema.d.ts';
import { savedAudience, toAudience, type Audience } from '../catalog/audience.ts';
import type { Season } from '../catalog/listingCriteria.ts';
import { ensureSignedIn, problemProperty, problemText } from './adminSession.ts';
import { audienceCode, seasonCode, type CsvProduct } from './productCsv.ts';

type RowRequest = components['schemas']['ProductImportRowRequest'];
type PlannedRow = components['schemas']['PlannedProductResponse'];

export type RowProblem = NonNullable<PlannedRow['problems']>[number];

/** What is given once for the products whose row does not bring it; absent when every row does. */
export interface SharedDetails {
  material?: string;
  season?: Season;
  audience?: Audience;
}

/** The price of a size, null while it is still to be decided. */
export interface SizePrice {
  size: string;
  priceCents: number | null;
}

export interface NewProduct {
  row: CsvProduct;
  category: { id: string | null; name: string };
  priceCents: number;
  /** Every size, when their prices are not all the same. */
  sizePrices: SizePrice[];
  sizes: string[];
  colors: string[];
  /** What the row brings; null when it is the one given for the file. */
  material: string | null;
  season: Season | null;
  audience: Audience | null;
  reviewCategory: boolean;
  reviewPrice: boolean;
  stockIgnored: boolean;
}

export interface ExistingProduct {
  row: CsvProduct;
  name: string;
  slug: string;
}

export interface RejectedRow {
  row: CsvProduct;
  problems: RowProblem[];
}

export interface ProductImportPreview {
  created: NewProduct[];
  existing: ExistingProduct[];
  rejected: RejectedRow[];
  newCategories: string[];
}

function toRequest({
  name,
  description,
  price,
  category,
  sizes,
  colors,
  stock,
  sizePrices,
  material,
  season,
  audience,
}: CsvProduct): RowRequest {
  return {
    name,
    description,
    price,
    category,
    sizes,
    colors,
    stock,
    sizePrices,
    material,
    season: seasonCode(season),
    audience: audienceCode(audience),
  };
}

/** UC-49: asks the server what each row means; nothing is created. */
export async function previewProductImport(rows: CsvProduct[]): Promise<ProductImportPreview> {
  const { data, response } = await api.POST('/api/admin/catalog/product-imports/preview', {
    body: { rows: rows.map(toRequest) },
  });
  ensureSignedIn(response);
  if (data === undefined) {
    throw new Error(`Product import preview failed with status ${String(response.status)}`);
  }
  const planned = data.rows ?? [];
  if (planned.length !== rows.length) {
    throw new Error('Incomplete product import preview');
  }
  const preview: ProductImportPreview = { created: [], existing: [], rejected: [], newCategories: data.newCategories ?? [] };
  rows.forEach((row, index) => {
    const plan = planned[index];
    if (plan?.outcome === 'NEW' && plan.category?.name !== undefined && typeof plan.priceCents === 'number') {
      preview.created.push({
        row,
        category: { id: plan.category.id ?? null, name: plan.category.name },
        priceCents: plan.priceCents,
        sizePrices: (plan.sizePrices ?? []).map(({ size, priceCents }) => ({ size: size ?? '', priceCents: priceCents ?? null })),
        sizes: plan.sizes ?? [],
        colors: plan.colors ?? [],
        material: plan.material ?? null,
        season: plan.season ?? null,
        audience: plan.audience ? toAudience(plan.audience) : null,
        reviewCategory: plan.reviewCategory === true,
        reviewPrice: plan.reviewPrice === true,
        stockIgnored: plan.stockIgnored === true,
      });
    } else if (plan?.outcome === 'EXISTS' && plan.product?.name !== undefined && plan.product.slug !== undefined) {
      preview.existing.push({ row, name: plan.product.name, slug: plan.product.slug });
    } else if (plan?.outcome === 'REJECTED') {
      preview.rejected.push({ row, problems: plan.problems ?? [] });
    } else {
      throw new Error('Incomplete row of a product import preview');
    }
  });
  return preview;
}

export type ImportAnswer =
  | { status: 'created'; name: string; slug: string }
  | { status: 'exists'; slug: string }
  | { status: 'invalid'; problems: RowProblem[] }
  | { status: 'busy' };

/** UC-49: creates the product of one row; one that exists is left as it is. */
export async function importProduct(row: CsvProduct, categoryId: string, shared: SharedDetails): Promise<ImportAnswer> {
  const { audience, ...rest } = shared;
  const { data, error, response } = await api.POST('/api/admin/catalog/product-imports', {
    body: {
      row: toRequest(row),
      categoryId,
      ...rest,
      ...(audience === undefined ? {} : { audience: savedAudience(audience) }),
    },
  });
  ensureSignedIn(response);
  switch (response.status) {
    case 409:
      return { status: 'exists', slug: problemText(error, 'slug') };
    case 422: {
      const problems = problemProperty(error, 'problems');
      return { status: 'invalid', problems: Array.isArray(problems) ? (problems as RowProblem[]) : [] };
    }
    case 503:
      return { status: 'busy' };
    default:
      if (data?.name === undefined || data.slug === undefined) {
        throw new Error(`Product import failed with status ${String(response.status)}`);
      }
      return { status: 'created', name: data.name, slug: data.slug };
  }
}
