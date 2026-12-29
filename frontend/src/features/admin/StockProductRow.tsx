import { memo, useId, useState, type KeyboardEvent } from 'react';
import { StatusBadge, StatusDot } from '../../components/ui/StatusBadge.tsx';
import { cn } from '../../components/ui/cn.ts';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { Field, FieldInput, FieldLabel } from '../../components/ui/Field.tsx';
import { Menu, MenuItem, MenuLink, MenuSeparator } from '../../components/ui/Menu.tsx';
import { useReturnFocus } from '../../components/ui/useReturnFocus.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { displayColor, plainSize } from '../catalog/displayText.ts';
import { shownTone, STOCK_TONE } from './statusTone.ts';
import { ProductThumb } from './ProductThumb.tsx';
import type { StockRow } from './stockApi.ts';
import { levelOf, rowsOf, unitsOf, variantName, type StockDraft, type StockLevel, type StockProduct } from './stockView.ts';

const messages = esAdmin.stockOverview;

/**
 * Enter and the vertical arrows go to the same size of the next product, or to its first one when it lacks it; Tab
 * goes from size to size as in any form (T-E8-47).
 */
function moveBetweenProducts(event: KeyboardEvent<HTMLInputElement>) {
  const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' || event.key === 'Enter' ? 1 : 0;
  if (step === 0) {
    return;
  }
  event.preventDefault();
  const field = event.currentTarget;
  const rows = Array.from(field.closest('[data-stock-list]')?.querySelectorAll('[data-stock-row]') ?? []);
  const next = rows[rows.findIndex((row) => row.contains(field)) + step];
  const fields = Array.from(next?.querySelectorAll<HTMLInputElement>('input[data-size]') ?? []);
  (fields.find(({ dataset }) => dataset.size === field.dataset.size) ?? fields[0])?.focus();
}

const LEVEL_FIELD: Record<StockLevel, string> = {
  OUT: 'bg-destructive-soft',
  LOW: 'bg-warning-soft',
  OK: 'bg-card',
};

const STEP =
  'flex h-[18px] w-5 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-sm leading-none text-muted-foreground ' +
  'hover:text-primary-text disabled:cursor-not-allowed disabled:opacity-40';

interface SizeFieldProps {
  row: StockRow;
  /** What a screen reader hears, e.g. "Stock talle 4 de Pijama Luna". */
  name: string;
  draft: StockDraft | undefined;
  errorId: string | undefined;
  threshold: number;
  busy: boolean;
  edit: (changes: readonly StockDraft[]) => void;
}

/**
 * A size and its units (UC-07): the number is what there is and what can be typed. Only what needs a look is said:
 * none left, few left, some reserved, or not saved yet with the units it had. Nothing is saved until "Guardar".
 */
const SizeField = memo(function SizeField({ row, name, draft, errorId, threshold, busy, edit }: SizeFieldProps) {
  const noteId = useId();
  const text = draft?.text ?? String(row.onHand);
  const units = unitsOf(text) ?? row.onHand;
  const level = levelOf(row.available, threshold);
  const set = (next: number) => {
    edit([{ row, text: String(next) }]);
  };
  const note =
    draft !== undefined ? messages.before(row.onHand) : level === 'OK' ? null : level === 'OUT' ? messages.levels.OUT : messages.few;
  return (
    <li className="flex w-[68px] flex-col items-center justify-end gap-0.5 max-[639px]:w-14" data-level={level}>
      <span aria-hidden="true" className="max-w-full text-center text-xs leading-tight font-semibold [overflow-wrap:anywhere] text-muted-foreground">
        {/* "Infantil/Adulto" breaks after its slash. */}
        {plainSize(row.size).replaceAll('/', '/\u200b')}
      </span>
      <span
        className={cn(
          'flex h-9 w-full items-stretch overflow-hidden rounded-md border max-[639px]:h-12',
          LEVEL_FIELD[level],
          errorId !== undefined ? 'border-2 border-destructive' : draft !== undefined ? 'border-2 border-primary' : 'border-input',
          'focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring',
        )}
      >
        <input
          inputMode="numeric"
          autoComplete="off"
          aria-label={name}
          aria-invalid={errorId !== undefined || undefined}
          aria-describedby={errorId ?? noteId}
          data-size={plainSize(row.size)}
          value={text}
          disabled={busy}
          className="w-full min-w-0 flex-1 border-0 bg-transparent p-0 text-center text-base font-bold text-foreground tabular-nums outline-none"
          onFocus={(event) => {
            event.target.select();
          }}
          onKeyDown={moveBetweenProducts}
          onChange={(event) => {
            edit([{ row, text: event.target.value }]);
          }}
        />
        {/* A mouse's shortcut: the keyboard types the number, and on a phone they would be too small to press. */}
        <span className="flex flex-col border-l border-border max-[639px]:hidden">
          <button type="button" tabIndex={-1} aria-label={messages.oneMore(name)} disabled={busy} className={STEP} onClick={() => { set(units + 1); }}>
            +
          </button>
          <button type="button" tabIndex={-1} aria-label={messages.lessOne(name)} disabled={busy || units <= 0} className={STEP} onClick={() => { set(units - 1); }}>
            −
          </button>
        </span>
      </span>
      <span id={noteId} className="flex flex-col items-center text-[11px] leading-tight font-semibold">
        {note !== null && (
          <span className={draft !== undefined ? 'text-primary-text' : level === 'OUT' ? 'text-destructive-strong' : 'text-warning'}>
            {draft === undefined && <StatusDot tone={STOCK_TONE[level]} className="mr-1 size-1.5" />}
            {note}
          </span>
        )}
        {row.reserved > 0 && (
          <span className="font-medium text-muted-foreground" title={messages.held(row.reserved, row.available)}>
            <span aria-hidden="true">{messages.heldShort(row.reserved)}</span>
            <span className="visually-hidden">{messages.held(row.reserved, row.available)}</span>
          </span>
        )}
      </span>
    </li>
  );
});

interface StockProductRowProps {
  product: StockProduct;
  threshold: number;
  drafts: ReadonlyMap<string, StockDraft>;
  errors: ReadonlyMap<string, string>;
  busy: boolean;
  edit: (changes: readonly StockDraft[]) => void;
  onHistory: (product: StockProduct) => void;
}

/**
 * A product of the Stock screen in one row (T-E8-47): what it is and its units, and every size at the right, by color
 * when it has several. Below 860 px the sizes go under the name.
 */
export function StockProductRow({ product, threshold, drafts, errors, busy, edit, onHistory }: StockProductRowProps) {
  const errorsId = useId();
  const [settingAll, setSettingAll] = useState(false);
  const rows = rowsOf(product);
  const severalColors = product.lines.length > 1;
  const [first] = product.lines;
  const onlyColor = severalColors || first === undefined ? null : displayColor(first.color);
  const units = rows.reduce((sum, { onHand }) => sum + onHand, 0);
  const wrong = rows.filter(({ variantId }) => errors.has(variantId));
  return (
    <li
      data-stock-row=""
      className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2.5 last:border-b-0 max-[639px]:px-3 min-[860px]:grid-cols-[44px_minmax(150px,1fr)_minmax(0,auto)_auto]"
    >
      <span className="[&_.product-thumb]:size-11! [&_.product-thumb-chibi]:size-9!">
        <ProductThumb coverUrl={product.coverUrl} />
      </span>
      <div className="min-w-0">
        <h2 className={cn('m-0 text-sm leading-snug font-semibold [overflow-wrap:anywhere]', !product.published && 'text-muted-foreground')}>
          {product.name}
        </h2>
        <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
          <span className="tabular-nums">
            {messages.units(units)} {messages.unitsWord(units)}
          </span>
          {onlyColor !== null && <span>{messages.onlyColor(onlyColor)}</span>}
          {!product.published && <StatusBadge tone={shownTone(false)}>{messages.hidden}</StatusBadge>}
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-2 max-[859px]:order-last max-[859px]:col-span-3 min-[860px]:items-end">
        {product.lines.map(({ color, rows: sizes }) => (
          <div key={color} className="flex flex-col gap-1 min-[860px]:items-end">
            {severalColors && <h3 className="m-0 text-xs font-semibold text-muted-foreground">{displayColor(color) ?? messages.noColor}</h3>}
            <ul className="m-0 flex list-none flex-wrap items-start gap-x-1.5 gap-y-2 p-0 min-[860px]:justify-end">
              {sizes.map((row) => (
                <SizeField
                  key={row.variantId}
                  row={row}
                  name={messages.stockOf(variantName(row, severalColors), product.name)}
                  draft={drafts.get(row.variantId)}
                  errorId={errors.has(row.variantId) ? `${errorsId}-${row.variantId}` : undefined}
                  threshold={threshold}
                  busy={busy}
                  edit={edit}
                />
              ))}
            </ul>
          </div>
        ))}
        {wrong.map((row) => (
          <p key={row.variantId} className="form-error m-0">
            {variantName(row, severalColors)}: <span id={`${errorsId}-${row.variantId}`}>{errors.get(row.variantId)}</span>
          </p>
        ))}
      </div>
      <Menu label={messages.moreOf(product.name)}>
        <MenuItem
          onSelect={() => {
            onHistory(product);
          }}
        >
          {messages.history}
        </MenuItem>
        <MenuItem
          disabled={busy}
          onSelect={() => {
            setSettingAll(true);
          }}
        >
          {messages.setAll}
        </MenuItem>
        <MenuSeparator />
        <MenuLink to={`/admin/productos/${product.id}`}>{messages.viewProduct}</MenuLink>
      </Menu>
      {settingAll && (
        <SetAllDialog
          name={product.name}
          count={rows.length}
          onCancel={() => {
            setSettingAll(false);
          }}
          onApply={(text) => {
            edit(rows.map((row) => ({ row, text })));
            setSettingAll(false);
          }}
        />
      )}
    </li>
  );
}

/** "Poner todos los talles en N": it fills the fields, which are saved with the rest and by the same adjustments. */
function SetAllDialog({ name, count, onApply, onCancel }: { name: string; count: number; onApply: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);
  useReturnFocus();
  const units = unitsOf(text);

  function apply() {
    if (units === null) {
      setTried(true);
    } else {
      onApply(String(units));
    }
  }

  return (
    <ConfirmDialog title={messages.setAllTitle(count, name)} confirm={messages.setAllConfirm} cancel={messages.setAllCancel} onConfirm={apply} onCancel={onCancel}>
      <Field error={tried && units === null ? messages.unitsInvalid : undefined} hint={messages.setAllHint}>
        <FieldLabel>{messages.setAllUnits}</FieldLabel>
        <FieldInput
          data-autofocus=""
          inputMode="numeric"
          autoComplete="off"
          value={text}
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
      </Field>
    </ConfirmDialog>
  );
}
