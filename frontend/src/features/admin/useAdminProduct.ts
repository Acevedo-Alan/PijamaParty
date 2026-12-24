import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchProductStock } from './stockApi.ts';
import { fetchAdminProduct, fetchInStock, type AdminProduct, type ProductAnswer } from './productsApi.ts';

export function productKey(id: string) {
  return ['admin', 'product', id] as const;
}

/** A product with its variants and photos, as the back office edits it (UC-06). */
export function useAdminProduct(id: string) {
  return useQuery({ queryKey: productKey(id), queryFn: ({ signal }) => fetchAdminProduct(id, signal) });
}

function inStockQuery(product: AdminProduct) {
  return {
    // Under the list's key, so whatever marks the list stale asks for this again.
    queryKey: ['admin', 'products', 'in-stock', product.id, product.variants[0]?.sku ?? ''] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => fetchInStock(product, signal),
    // The stock changes on another page and with every sale.
    staleTime: 0,
  };
}

/** Whether the product has available units (T-E1-30): a recommendation, so null while it is unknown and not an error. */
export function useInStock(product: AdminProduct): boolean | null {
  return useQuery(inStockQuery(product)).data ?? null;
}

/** The same, asked again right before publishing; null when it cannot be known. */
export function useCheckInStock(): (product: AdminProduct) => Promise<boolean | null> {
  const queryClient = useQueryClient();
  return (product) => queryClient.query(inStockQuery(product)).catch(() => null);
}

/** The available units of each active variant, for the preview (UC-50); under the list's key, as useInStock. */
export function useProductStock(product: AdminProduct) {
  return useQuery({
    queryKey: ['admin', 'products', 'stock-of', product.id, product.variants.length] as const,
    queryFn: ({ signal }) =>
      product.variants.length === 0 ? Promise.resolve<Record<string, number>>({}) : fetchProductStock(product, signal),
    staleTime: 0,
  });
}

/** Keeps the product the server answered after a change, and marks the list stale. */
export function useStoreProduct() {
  const queryClient = useQueryClient();
  return (product: AdminProduct) => {
    const found: ProductAnswer = { status: 'found', product };
    queryClient.setQueryData(productKey(product.id), found);
    void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
  };
}
