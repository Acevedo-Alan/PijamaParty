import { parseCsv } from './csv.ts';

/** UC-49: the limits of a file of products. */
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 1000;

const COLUMNS = {
  nombre: 'name',
  descripcion: 'description',
  precio: 'price',
  categoria: 'category',
  talles: 'sizes',
  colores: 'colors',
  stock: 'stock',
} as const;
const REQUIRED = ['nombre', 'descripcion', 'precio', 'categoria'] as const;

type Field = (typeof COLUMNS)[keyof typeof COLUMNS];

/** One row as the file brings it; an absent optional column is empty. */
export interface CsvProduct extends Record<Field, string> {
  /** Its place among the products of the file, from 1. */
  number: number;
}

export type CsvProblem = 'TOO_LARGE' | 'NOT_UTF8' | 'BROKEN_QUOTES' | 'MISSING_COLUMNS' | 'NO_PRODUCTS' | 'TOO_MANY_PRODUCTS';

export type CsvReading =
  | { status: 'read'; products: CsvProduct[]; /** Rows whose number of columns is not the header's. */ misshapen: CsvProduct[] }
  | { status: 'refused'; problem: CsvProblem };

function refused(problem: CsvProblem): CsvReading {
  return { status: 'refused', problem };
}

/** "Descripción " is the column "descripcion". */
function columnName(title: string): string {
  return title.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** UC-49: the products of a CSV, read here and checked by the server, which knows the rules. */
export async function readProductCsv(file: Blob): Promise<CsvReading> {
  if (file.size > MAX_BYTES) {
    return refused('TOO_LARGE');
  }
  let text: string;
  try {
    // Without the BOM, which TextDecoder drops.
    text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch (error) {
    if (error instanceof TypeError) {
      return refused('NOT_UTF8');
    }
    throw error;
  }
  const rows = parseCsv(text);
  if (rows === null) {
    return refused('BROKEN_QUOTES');
  }
  const header = (rows[0] ?? []).map(columnName);
  if (REQUIRED.some((column) => !header.includes(column)) || new Set(header).size !== header.length) {
    return refused('MISSING_COLUMNS');
  }
  const lines = rows.slice(1);
  if (lines.length === 0) {
    return refused('NO_PRODUCTS');
  }
  if (lines.length > MAX_ROWS) {
    return refused('TOO_MANY_PRODUCTS');
  }
  const products: CsvProduct[] = [];
  const misshapen: CsvProduct[] = [];
  lines.forEach((line, index) => {
    const product: CsvProduct = {
      number: index + 1,
      name: '',
      description: '',
      price: '',
      category: '',
      sizes: '',
      colors: '',
      stock: '',
    };
    for (const [column, field] of Object.entries(COLUMNS)) {
      product[field] = line[header.indexOf(column)] ?? '';
    }
    (line.length === header.length ? products : misshapen).push(product);
  });
  return { status: 'read', products, misshapen };
}
