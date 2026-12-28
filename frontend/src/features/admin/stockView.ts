import { displayColor, displaySize, isSingleValue } from '../catalog/displayText.ts';
import { sortBySize } from '../catalog/sizeGroups.ts';
import { parseQuantity } from './adminInput.ts';
import type { StockRow } from './stockApi.ts';

/** T-E8-41: how a size is doing, by its available units against the store's low-stock threshold. */
export type StockLevel = 'OUT' | 'LOW' | 'OK';

/** Products on the screen at a time. */
export const STOCK_PRODUCTS_PER_PAGE = 25;

/** The most units a variant can have (UC-07). */
export const MAX_UNITS = 1_000_000;

/** A product with its sizes: one line per color, each in the sizes' natural order. */
export interface StockProduct {
  id: string;
  name: string;
  published: boolean;
  coverUrl: string | null;
  lines: { color: string; rows: StockRow[] }[];
}

/** What is typed for a size and not saved yet, with the row it was typed on. */
export interface StockDraft {
  row: StockRow;
  text: string;
}

export function levelOf(available: number, threshold: number): StockLevel {
  return available <= 0 ? 'OUT' : available <= threshold ? 'LOW' : 'OK';
}

/** The rows gathered by product, in the order each product first appears: the one with fewest units first. */
export function productsOf(rows: readonly StockRow[]): StockProduct[] {
  const products = new Map<string, StockProduct>();
  for (const row of rows) {
    let product = products.get(row.productId);
    if (product === undefined) {
      product = { id: row.productId, name: row.productName, published: row.published, coverUrl: row.coverUrl, lines: [] };
      products.set(row.productId, product);
    }
    const line = product.lines.find(({ color }) => color === row.color);
    if (line === undefined) {
      product.lines.push({ color: row.color, rows: [row] });
    } else {
      line.rows.push(row);
    }
  }
  for (const product of products.values()) {
    product.lines.sort((a, b) => a.color.localeCompare(b.color, 'es'));
    for (const line of product.lines) {
      line.rows = sortBySize(line.rows, ({ size }) => size);
    }
  }
  return [...products.values()];
}

/** Its sizes, color by color. */
export function rowsOf(product: StockProduct): StockRow[] {
  return product.lines.flatMap(({ rows }) => rows);
}

/** Whether a product has a size at that level. */
export function hasLevel(product: StockProduct, level: StockLevel, threshold: number): boolean {
  return rowsOf(product).some(({ available }) => levelOf(available, threshold) === level);
}

/** What the Stock screen lists: the products with a size at a level, or the ones the store does not show. */
export type StockListFilter = StockLevel | 'HIDDEN';
export const STOCK_LIST_FILTERS = ['OUT', 'LOW', 'HIDDEN'] as const satisfies readonly StockListFilter[];

export function isListed(product: StockProduct, filter: StockListFilter, threshold: number): boolean {
  return filter === 'HIDDEN' ? !product.published : hasLevel(product, filter, threshold);
}

function folded(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** As the server searches (UC-07): a part of the name, ignoring case and accents, or a whole SKU. */
export function matches(product: StockProduct, search: string): boolean {
  const wanted = folded(search.trim());
  return (
    wanted === '' ||
    folded(product.name).includes(wanted) ||
    rowsOf(product).some(({ sku }) => sku.toLowerCase() === search.trim().toLowerCase())
  );
}

/** "Talle 4", or "Único" alone. */
export function sizeName(size: string): string {
  return isSingleValue(size) ? displaySize(size) : `Talle ${displaySize(size)}`;
}

/** The size and, when it tells it apart from another, the color: "Talle 4, Rosa". */
export function variantName({ size, color }: StockRow, severalColors: boolean): string {
  const shown = severalColors ? displayColor(color) : null;
  return shown === null ? sizeName(size) : `${sizeName(size)}, ${shown}`;
}

/** The units a draft asks for, or null when it is not a whole number from 0 to the maximum. */
export function unitsOf(text: string): number | null {
  const units = parseQuantity(text);
  return units === null || units < 0 || units > MAX_UNITS ? null : units;
}

/** Whether a draft differs from what is saved; something that is not a number does. */
export function isChanged({ row, text }: StockDraft): boolean {
  return unitsOf(text) !== row.onHand;
}
