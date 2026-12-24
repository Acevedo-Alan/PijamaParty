import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { createCategory, fetchCategories } from './categoriesApi.ts';
import { importProduct, type NewProduct, type SharedDetails } from './productImportApi.ts';
import { CATEGORIES_KEY } from './useCategories.ts';
import { useImportQueue, whileBusy, type SendOutcome } from './useImportQueue.ts';

interface ProductToImport {
  product: NewProduct;
  shared: SharedDetails;
}

/** The product as the store has it; `created` is false for one that was there already. */
export interface ImportedProduct {
  name: string;
  slug: string;
  created: boolean;
}

const messages = esAdmin.productImport;

/** UC-49: creates the products of an import one after the other, and each missing category before its first product. */
export function useProductImport() {
  const queryClient = useQueryClient();
  // The ids of the categories this import created, by name.
  const categories = useRef(new Map<string, string>());

  /** Null when the name cannot be a category. */
  async function categoryId({ id, name }: NewProduct['category']): Promise<string | null> {
    const known = id ?? categories.current.get(name);
    if (known !== undefined) {
      return known;
    }
    const answer = await createCategory(name);
    if (answer.status !== 'saved' && answer.status !== 'slugAlreadyUsed') {
      return null;
    }
    const slug = answer.status === 'slugAlreadyUsed' ? answer.slug : null;
    const stored = (await fetchCategories()).find((category) => category.name === name || category.slug === slug);
    void queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY });
    if (stored === undefined) {
      return null;
    }
    categories.current.set(name, stored.id);
    return stored.id;
  }

  async function send({ product, shared }: ProductToImport): Promise<SendOutcome<ImportedProduct>> {
    const category = await categoryId(product.category);
    if (category === null) {
      return { state: 'rejected', reason: messages.categoryFailed(product.category.name) };
    }
    const answer = await whileBusy(() => importProduct(product.row, category, shared));
    if (answer === null) {
      return { state: 'failed', reason: esAdmin.importQueue.busy };
    }
    switch (answer.status) {
      case 'created':
        return { state: 'done', result: { name: answer.name, slug: answer.slug, created: true } };
      case 'exists':
        // Created meanwhile, or by a request whose answer was lost.
        return { state: 'done', result: { name: product.row.name.trim(), slug: answer.slug, created: false } };
      default:
        return {
          state: 'rejected',
          reason: answer.problems.map((problem) => messages.problems[problem]).join(' ') || messages.refused,
        };
    }
  }

  const queue = useImportQueue(send);
  return {
    ...queue,
    start: (products: NewProduct[], shared: SharedDetails) => {
      categories.current.clear();
      queue.start(products.map((product) => ({ product, shared })));
    },
  };
}

export type ProductImportItem = ReturnType<typeof useProductImport>['items'][number];
