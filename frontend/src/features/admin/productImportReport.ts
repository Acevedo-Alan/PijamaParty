import { esAdmin } from '../../i18n/esAdmin.ts';
import { csvFile, plainCell } from './csv.ts';
import type { CsvProduct } from './productCsv.ts';
import type { NewProduct, ProductImportPreview } from './productImportApi.ts';
import type { ProductImportItem } from './useProductImport.ts';

const messages = esAdmin.productImport;

export interface ImportSummary extends ProductImportPreview {
  misshapen: CsvProduct[];
  items: ProductImportItem[];
}

/** What the administrator should look at in a new product. */
export function reviewNotes({ reviewCategory, reviewPrice, stockIgnored }: NewProduct): string[] {
  return [
    ...(reviewCategory ? [messages.review.category] : []),
    ...(reviewPrice ? [messages.review.price] : []),
    ...(stockIgnored ? [messages.review.stock] : []),
  ];
}

/** UC-49: every row of the file, in its order, with what happened to it. */
export function importReport({ created, existing, rejected, misshapen, items }: ImportSummary): Blob {
  const { results } = messages;
  const lines: { row: CsvProduct; cells: [slug: string, category: string, result: string, review: string, detail: string] }[] = [
    ...created.map((product) => {
      const item = items.find(({ value }) => value.product.row.number === product.row.number);
      const result =
        item?.result === undefined ? results.notCreated : item.result.created ? results.created : results.skipped;
      return {
        row: product.row,
        cells: [
          item?.result?.slug ?? '',
          product.category.name,
          result,
          reviewNotes(product).join('; '),
          item?.result?.created === false ? messages.alreadyExists : (item?.reason ?? ''),
        ] satisfies [string, string, string, string, string],
      };
    }),
    ...existing.map(({ row, slug }) => ({
      row,
      cells: [slug, row.category, results.skipped, '', messages.alreadyExists] satisfies [string, string, string, string, string],
    })),
    ...rejected.map(({ row, problems }) => ({
      row,
      cells: ['', row.category, results.problem, '', problems.map((problem) => messages.problems[problem]).join(' ')] satisfies [
        string,
        string,
        string,
        string,
        string,
      ],
    })),
    ...misshapen.map((row) => ({
      row,
      cells: ['', row.category, results.problem, '', messages.misshapen] satisfies [string, string, string, string, string],
    })),
  ];
  lines.sort((a, b) => a.row.number - b.row.number);
  return csvFile([
    [...messages.reportColumns],
    ...lines.map(({ row, cells }) => [String(row.number), row.name.trim(), ...cells].map(plainCell)),
  ]);
}

/** UC-48, UC-49: the folder names the photo import takes for the products of the file: the slug or the exact name. */
export function photoFolders({ existing, items }: ImportSummary): Blob {
  const products = [
    ...existing.map(({ row, name, slug }) => ({ number: row.number, name, slug })),
    ...items.flatMap(({ value, result }) => (result === undefined ? [] : [{ number: value.product.row.number, ...result }])),
  ].sort((a, b) => a.number - b.number);
  return csvFile([[...messages.folderColumns], ...products.map(({ name, slug }) => [slug, name])]);
}
