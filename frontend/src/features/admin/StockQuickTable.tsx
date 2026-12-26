import { useMemo, useState, type KeyboardEvent } from 'react';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { displayColor, displaySize } from '../catalog/displayText.ts';
import { sortBySize } from '../catalog/sizeGroups.ts';
import { ProductThumb } from './ProductThumb.tsx';
import type { StockRow } from './stockApi.ts';
import { levelOf, unitsOf, variantName, type StockDraft, type StockProduct } from './stockView.ts';

const messages = esAdmin.stockOverview;

/** How far each key moves, in rows and columns; Enter goes down, as in a spreadsheet. */
const MOVES: Partial<Record<string, readonly [number, number]>> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  Enter: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** Left and right move the cursor inside a number first, and leave the cell only from its edge. */
function staysInside(field: HTMLInputElement, key: string): boolean {
  const { selectionStart: from, selectionEnd: to, value } = field;
  if (from === 0 && to === value.length) {
    return false;
  }
  return (key === 'ArrowLeft' && to !== 0) || (key === 'ArrowRight' && from !== value.length);
}

/** The next field that way, over the sizes a product does not have. */
function moveFocus(event: KeyboardEvent<HTMLInputElement>) {
  const move = MOVES[event.key];
  const field = event.currentTarget;
  if (move === undefined || staysInside(field, event.key)) {
    return;
  }
  const table = field.closest('table');
  let row = Number(field.dataset.row);
  let column = Number(field.dataset.column);
  const rows = Number(table?.dataset.rows);
  const columns = Number(table?.dataset.columns);
  event.preventDefault();
  for (;;) {
    row += move[0];
    column += move[1];
    if (row < 0 || column < 0 || row >= rows || column >= columns) {
      return;
    }
    const next = table?.querySelector<HTMLInputElement>(`input[data-row="${String(row)}"][data-column="${String(column)}"]`);
    if (next !== null && next !== undefined) {
      next.focus();
      return;
    }
  }
}

/** Sets every size of a line to the same units. */
function SameForAll({ name, disabled, onApply }: { name: string; disabled: boolean; onApply: (text: string) => void }) {
  const [text, setText] = useState('');
  const valid = unitsOf(text) !== null;
  function apply() {
    if (valid) {
      onApply(String(unitsOf(text)));
      setText('');
    }
  }
  return (
    <div className="quick-same">
      <input
        inputMode="numeric"
        autoComplete="off"
        aria-label={messages.sameFor(name)}
        value={text}
        disabled={disabled}
        onChange={(event) => {
          setText(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            apply();
          }
        }}
      />
      <button type="button" disabled={disabled || !valid} onClick={apply}>
        {messages.applySame}
      </button>
    </div>
  );
}

interface StockQuickTableProps {
  products: StockProduct[];
  threshold: number;
  drafts: ReadonlyMap<string, StockDraft>;
  errors: ReadonlyMap<string, string>;
  busy: boolean;
  edit: (changes: readonly StockDraft[]) => void;
}

/**
 * T-E8-41: "Carga rápida", a row per product (and color) and a column per size. Tab, Enter and the arrows move between
 * the cells; a cell not saved yet is marked, and nothing is saved until "Guardar cambios".
 */
export function StockQuickTable({ products, threshold, drafts, errors, busy, edit }: StockQuickTableProps) {
  const lines = useMemo(
    () =>
      products.flatMap((product) =>
        product.lines.map(({ color, rows }) => ({
          product,
          color,
          severalColors: product.lines.length > 1,
          bySize: new Map<string, StockRow>(rows.map((row) => [displaySize(row.size), row])),
        })),
      ),
    [products],
  );
  const sizes = useMemo(
    () => sortBySize([...new Set(lines.flatMap(({ bySize }) => [...bySize.keys()]))], (size) => size),
    [lines],
  );
  return (
    <div className="quick-scroll" role="region" aria-label={messages.quickLoad} tabIndex={0}>
      <table className="quick-table" data-rows={lines.length} data-columns={sizes.length}>
        <thead>
          <tr>
            <th scope="col">{messages.product}</th>
            {sizes.map((size) => (
              <th key={size} scope="col" className="quick-size">
                {size}
              </th>
            ))}
            <th scope="col">{messages.same}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map(({ product, color, severalColors, bySize }, rowIndex) => {
            const shownColor = severalColors ? displayColor(color) : null;
            const lineName = shownColor === null ? product.name : `${product.name}, ${shownColor}`;
            return (
              <tr key={`${product.id} ${color}`}>
                <th scope="row">
                  <div className="quick-product">
                    <ProductThumb coverUrl={product.coverUrl} />
                    <span>
                      {product.name}
                      {shownColor !== null && <small>{shownColor}</small>}
                    </span>
                  </div>
                </th>
                {sizes.map((size, columnIndex) => {
                  const row = bySize.get(size);
                  if (row === undefined) {
                    return (
                      <td key={size} className="quick-none">
                        <span aria-hidden="true">–</span>
                        <span className="visually-hidden">{messages.noSize}</span>
                      </td>
                    );
                  }
                  const draft = drafts.get(row.variantId);
                  const error = errors.get(row.variantId);
                  const name = `${product.name}, ${variantName(row, severalColors)}`;
                  return (
                    <td
                      key={size}
                      className={draft === undefined ? 'quick-cell' : 'quick-cell pending'}
                      data-level={levelOf(row.available, threshold)}
                    >
                      <input
                        inputMode="numeric"
                        autoComplete="off"
                        aria-label={draft === undefined ? name : messages.unsavedCell(name)}
                        aria-invalid={error !== undefined || undefined}
                        // A cell has no room for its reason: on hover, and as its description.
                        title={error}
                        data-row={rowIndex}
                        data-column={columnIndex}
                        value={draft?.text ?? String(row.onHand)}
                        disabled={busy}
                        onFocus={(event) => {
                          event.target.select();
                        }}
                        onKeyDown={moveFocus}
                        onChange={(event) => {
                          edit([{ row, text: event.target.value }]);
                        }}
                      />
                    </td>
                  );
                })}
                <td>
                  <SameForAll
                    name={lineName}
                    disabled={busy}
                    onApply={(text) => {
                      edit([...bySize.values()].map((row) => ({ row, text })));
                    }}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
