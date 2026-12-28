import { useQueries } from '@tanstack/react-query';
import { displayProductName } from '../catalog/displayText.ts';
import { fetchProductDetail, type DetailVariant } from '../catalog/productDetailApi.ts';
import { fetchSuggestions } from '../search/searchApi.ts';
import type { MyOrderItem } from './myOrdersApi.ts';

/** What the shop sells now of an ordered item: its product's address and the variant, with its stock. */
export interface OrderProduct {
  slug: string;
  variant: DetailVariant;
}

const orderProductKey = (sku: string) => ['order-product', sku] as const;

/**
 * T-E7-143: an order keeps copies of its items, not their products (R-04), so the product is looked up by its name
 * and taken only when one of its variants has the item's SKU, which is unique. Null when the shop no longer lists it
 * or renamed it.
 */
export async function findOrderProduct(item: MyOrderItem, signal?: AbortSignal): Promise<OrderProduct | null> {
  const name = displayProductName(item.productName);
  const namesakes = (await fetchSuggestions(item.productName, signal)).filter((each) => each.name === name);
  for (const { slug } of namesakes) {
    const answer = await fetchProductDetail(slug, signal);
    const variant =
      answer.status === 'found' ? answer.product.variants.find((each) => each.sku === item.sku) : undefined;
    if (variant !== undefined) {
      return { slug, variant };
    }
  }
  return null;
}

/** The address of each item's product, by SKU; an item without one yet, or no longer sold, is not there. */
export function useOrderProductSlugs(items: readonly MyOrderItem[]): ReadonlyMap<string, string> {
  return useQueries({
    queries: items.map((item) => ({
      queryKey: orderProductKey(item.sku),
      queryFn: ({ signal }: { signal: AbortSignal }) => findOrderProduct(item, signal),
      staleTime: 5 * 60 * 1000,
    })),
    combine: (answers) =>
      new Map(
        answers.flatMap(({ data }, index) => {
          const sku = items[index]?.sku;
          return data === null || data === undefined || sku === undefined ? [] : [[sku, data.slug] as const];
        }),
      ),
  });
}
