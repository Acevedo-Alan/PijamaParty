import { memo, useId } from 'react';
import { Link } from 'react-router';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { displayColor } from '../catalog/displayText.ts';
import type { ListReturn } from './listReturn.ts';
import { ProductThumb } from './ProductThumb.tsx';
import type { StockRow } from './stockApi.ts';
import { levelOf, sizeName, unitsOf, variantName, type StockDraft, type StockProduct } from './stockView.ts';

const messages = esAdmin.stockOverview;

interface Editing {
  threshold: number;
  opened: ListReturn;
  drafts: ReadonlyMap<string, StockDraft>;
  errors: ReadonlyMap<string, string>;
  busy: boolean;
  edit: (changes: readonly StockDraft[]) => void;
}

interface SizeCardProps {
  row: StockRow;
  /** The size as screen readers hear it, with the product. */
  name: string;
  draft: StockDraft | undefined;
  error: string | undefined;
  threshold: number;
  opened: ListReturn;
  busy: boolean;
  edit: Editing['edit'];
}

/**
 * A size (UC-07, T-E8-41): its units, large, and how it is doing; the field sets how many there are, and − and + change
 * it by one. Nothing is saved until "Guardar cambios".
 */
const SizeCard = memo(function SizeCard({ row, name, draft, error, threshold, opened, busy, edit }: SizeCardProps) {
  const fieldId = useId();
  const errorId = useId();
  const text = draft?.text ?? String(row.onHand);
  const units = unitsOf(text) ?? row.onHand;
  const level = levelOf(row.available, threshold);

  function set(next: string) {
    edit([{ row, text: next }]);
  }

  return (
    <li className={draft === undefined ? 'size-card' : 'size-card pending'} data-level={level}>
      <p className="size-card-name">{sizeName(row.size).replaceAll('/', '/\u200b')}</p>
      <p className="size-card-units">
        <strong>{messages.units(row.onHand)}</strong> {messages.unitsWord(row.onHand)}
      </p>
      <p className="size-card-level">{messages.levels[level]}</p>
      {row.reserved > 0 && <p className="size-card-note">{messages.held(row.reserved, row.available)}</p>}
      <label htmlFor={fieldId} className="size-card-label">
        {messages.quantity} <span className="visually-hidden">{name}</span>
      </label>
      <div className="size-stepper">
        <button
          type="button"
          aria-label={messages.lessOne(name)}
          disabled={busy || units <= 0}
          onClick={() => {
            set(String(units - 1));
          }}
        >
          −
        </button>
        <input
          id={fieldId}
          inputMode="numeric"
          autoComplete="off"
          value={text}
          disabled={busy}
          aria-invalid={error !== undefined || undefined}
          aria-describedby={error === undefined ? undefined : errorId}
          onFocus={(event) => {
            event.target.select();
          }}
          onChange={(event) => {
            set(event.target.value);
          }}
        />
        <button
          type="button"
          aria-label={messages.oneMore(name)}
          disabled={busy}
          onClick={() => {
            set(String(units + 1));
          }}
        >
          +
        </button>
      </div>
      {draft !== undefined && error === undefined && <p className="size-card-pending">{messages.unsaved}</p>}
      {error !== undefined && (
        <p id={errorId} className="form-error">
          {error}
        </p>
      )}
      <Link
        to={`/admin/productos/${row.productId}/variantes/${row.variantId}/stock`}
        state={opened}
        className="size-card-history"
        aria-label={messages.historyOf(name)}
      >
        {messages.history}
      </Link>
    </li>
  );
});

/** A product of the Stock screen with a card per size, by color when it has several (T-E8-33, T-E8-41). */
export function StockProductCard({ product, threshold, opened, drafts, errors, busy, edit }: Editing & { product: StockProduct }) {
  const severalColors = product.lines.length > 1;
  const [first] = product.lines;
  const onlyColor = severalColors || first === undefined ? null : displayColor(first.color);
  return (
    <li className="admin-card stock-product">
      <div className="stock-product-head">
        <ProductThumb coverUrl={product.coverUrl} />
        <div>
          <h2>
            <Link to={`/admin/productos/${product.id}`}>{product.name}</Link>
          </h2>
          {onlyColor !== null && <p className="admin-card-meta">{messages.onlyColor(onlyColor)}</p>}
        </div>
        <span className={product.published ? 'admin-badge published' : 'admin-badge'}>
          {product.published ? messages.published : messages.hidden}
        </span>
      </div>
      {product.lines.map(({ color, rows }) => (
        <div key={color}>
          {severalColors && <h3 className="stock-color">{displayColor(color) ?? messages.noColor}</h3>}
          <ul className="size-cards">
            {rows.map((row) => (
              <SizeCard
                key={row.variantId}
                row={row}
                name={`${product.name}, ${variantName(row, severalColors)}`}
                draft={drafts.get(row.variantId)}
                error={errors.get(row.variantId)}
                threshold={threshold}
                opened={opened}
                busy={busy}
                edit={edit}
              />
            ))}
          </ul>
        </div>
      ))}
    </li>
  );
}
