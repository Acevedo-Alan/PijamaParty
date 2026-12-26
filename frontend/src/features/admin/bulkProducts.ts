import { esAdmin } from '../../i18n/esAdmin.ts';
import {
  fetchAdminProduct,
  setPublished,
  updateProduct,
  type ProductSummary,
  type PublishAnswer,
  type SaveDetailsAnswer,
} from './productsApi.ts';

const messages = esAdmin.productList.bulk;

/** What can be done to several products at once (UC-06, T-E8-40). */
export type BulkAction = { kind: 'publish' } | { kind: 'hide' } | { kind: 'category'; categoryId: string };

export interface BulkResult {
  applied: Set<string>;
  failed: { id: string; name: string; reason: string }[];
}

/** Whether the action would change the product; the others are left alone. */
export function isAffected(product: ProductSummary, action: BulkAction): boolean {
  switch (action.kind) {
    case 'publish':
      return !product.published;
    case 'hide':
      return product.published;
    case 'category':
      return product.categoryId !== action.categoryId;
  }
}

/** Null when the server saved the change, or why it did not. */
function reasonOf(answer: PublishAnswer | SaveDetailsAnswer): string | null {
  switch (answer.status) {
    case 'saved':
      return null;
    case 'needsPricedVariant':
      return messages.reasons.needsPrice;
    case 'notFound':
      return messages.reasons.notFound;
    case 'slugAlreadyUsed':
    case 'invalid':
      return messages.reasons.invalid;
  }
}

/** The category goes with the rest of the details, so they are read first and sent back as they are. */
async function changeCategory(id: string, categoryId: string): Promise<SaveDetailsAnswer> {
  const found = await fetchAdminProduct(id);
  if (found.status === 'notFound') {
    return found;
  }
  const { name, description, material, season, audience } = found.product;
  return updateProduct(id, { name, description, material, season, audience, categoryId });
}

/** One product after the other, each with the same checks as from its own page; a refused one does not stop the rest. */
export async function applyToProducts(
  products: readonly ProductSummary[],
  action: BulkAction,
  onProgress: (done: number) => void,
): Promise<BulkResult> {
  const result: BulkResult = { applied: new Set(), failed: [] };
  for (const [index, { id, name }] of products.entries()) {
    let reason: string | null;
    try {
      reason = reasonOf(
        action.kind === 'category'
          ? await changeCategory(id, action.categoryId)
          : await setPublished(id, action.kind === 'publish'),
      );
    } catch {
      reason = messages.reasons.connection;
    }
    if (reason === null) {
      result.applied.add(id);
    } else {
      result.failed.push({ id, name, reason });
    }
    onProgress(index + 1);
  }
  return result;
}
