import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { Field, FieldInput, FieldLabel, FieldSelect } from '../../components/ui/Field.tsx';
import { FilterBar } from '../../components/ui/FilterBar.tsx';
import { SegmentedControl } from '../../components/ui/SegmentedControl.tsx';
import { ListSkeleton } from '../../components/ui/Skeleton.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { listReturn, STOCK_LIST } from './listReturn.ts';
import { isUuid, MAX_PRODUCT_SEARCH } from './productSearch.ts';
import { ScreenTitle } from './ScreenTitle.tsx';
import { fetchAllStock, STOCK_FILTERS } from './stockApi.ts';
import { StockProductCard } from './StockProductCard.tsx';
import { StockQuickTable } from './StockQuickTable.tsx';
import { hasLevel, matches, productsOf, STOCK_PRODUCTS_PER_PAGE, variantName } from './stockView.ts';
import { fetchStoreSettings } from './storeSettingsApi.ts';
import { useCategories } from './useCategories.ts';
import { STOCK_KEY, useStockEditor, type StockEditor, type StockSaved } from './useStockEditor.ts';
import { useUnsavedWarning } from './useUnsavedWarning.ts';
import './productList.css';
import './stockOverview.css';

const messages = esAdmin.stockOverview;
const FILTER_PARAM = 'filtro';
const SEARCH_PARAM = 'buscar';
const CATEGORY_PARAM = 'categoria';
const MODE_PARAM = 'modo';
const PAGE_PARAM = 'pagina';
/** What the store starts with, until its own threshold is read ("Datos de la tienda"). */
const DEFAULT_THRESHOLD = 3;

type Mode = 'cards' | 'quick';
const QUICK = 'rapida';

/** T-E8-41: at the bottom of the screen while something typed is not saved, or while it is being saved. */
function SaveBar({ editor, confirmFirst, onSaved }: { editor: StockEditor; confirmFirst: boolean; onSaved: (saved: StockSaved) => void }) {
  const [note, setNote] = useState('');
  const { pending, progress } = editor;
  const busy = progress !== null;

  async function save() {
    if (confirmFirst && !window.confirm(messages.confirmSave(pending.length))) {
      return;
    }
    const saved = await editor.save(note.trim());
    if (saved !== null) {
      setNote('');
      onSaved(saved);
    }
  }

  return (
    <section className="bulk-bar" aria-label={messages.pendingLabel}>
      <p className="bulk-count" role="status">
        {progress === null ? messages.pending(pending.length) : messages.progress(progress.done, progress.total)}
      </p>
      <div className="bulk-actions">
        <input
          className="stock-note-field"
          aria-label={messages.note}
          placeholder={messages.note}
          autoComplete="off"
          maxLength={200}
          value={note}
          disabled={busy}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
        <button type="button" className="btn" disabled={busy} onClick={() => void save()}>
          {messages.save}
        </button>
        <button type="button" className="bulk-clear" disabled={busy} onClick={editor.discard}>
          {messages.discard}
        </button>
      </div>
    </section>
  );
}

/** What the last save did: how many sizes were saved, which moved meanwhile and how many could not. */
function SaveResult({ result }: { result: StockSaved }) {
  return (
    <div className={result.failed > 0 ? 'bulk-result with-errors' : 'bulk-result'} role="status">
      {result.saved > 0 && <p>{messages.savedCount(result.saved)}</p>}
      {result.moved.map(({ row, onHand }) => (
        <p key={row.variantId}>{messages.moved(`${row.productName}, ${variantName(row, true)}`, onHand)}</p>
      ))}
      {result.failed > 0 && <p>{messages.failedCount(result.failed)}</p>}
    </div>
  );
}

/**
 * UC-07 at /admin/stock (T-E8-09, T-E8-41): every active variant gathered by product, the one with fewest units first,
 * 25 products at a time, as cards or as a table to load many at once. The whole stock is read once and filtered here,
 * so what is typed outlives the filters and the pages; the filters stay in the address.
 */
export function StockOverviewPage() {
  const [params, setParams] = useSearchParams();
  const { search: listSearch } = useLocation();
  // The variant's history returns here with the same filters.
  const opened = useMemo(() => listReturn(listSearch, STOCK_LIST), [listSearch]);
  const editor = useStockEditor();
  useUnsavedWarning(editor.pending.length > 0, messages.unsavedChanges, editor.progress !== null, 'page');
  const [result, setResult] = useState<StockSaved | null>(null);
  const level = STOCK_FILTERS.find((value) => value === params.get(FILTER_PARAM)) ?? null;
  const search = (params.get(SEARCH_PARAM) ?? '').slice(0, MAX_PRODUCT_SEARCH);
  const typedCategory = params.get(CATEGORY_PARAM) ?? '';
  const categoryId = isUuid(typedCategory) ? typedCategory : null;
  const mode: Mode = params.get(MODE_PARAM) === QUICK ? 'quick' : 'cards';
  const categories = useCategories();
  const settings = useQuery({ queryKey: ['admin', 'store-settings', 'threshold'], queryFn: ({ signal }) => fetchStoreSettings(signal) });
  const threshold = settings.data?.lowStockThreshold ?? DEFAULT_THRESHOLD;
  const stock = useQuery({
    queryKey: [...STOCK_KEY, categoryId],
    queryFn: ({ signal }) => fetchAllStock(categoryId, signal),
  });
  const products = useMemo(() => productsOf(stock.data ?? []), [stock.data]);
  const found = useMemo(() => products.filter((product) => matches(product, search)), [products, search]);
  const shown = useMemo(
    () => (level === null ? found : found.filter((product) => hasLevel(product, level, threshold))),
    [found, level, threshold],
  );
  const pages = Math.max(1, Math.ceil(shown.length / STOCK_PRODUCTS_PER_PAGE));
  const typedPage = Number(params.get(PAGE_PARAM) ?? '1');
  const page = Number.isInteger(typedPage) ? Math.min(Math.max(typedPage, 1), pages) : 1;
  const start = (page - 1) * STOCK_PRODUCTS_PER_PAGE;
  const inPage = shown.slice(start, start + STOCK_PRODUCTS_PER_PAGE);
  const filtered = level !== null || search !== '' || categoryId !== null;
  const unknownCategory = categoryId !== null && categories.data?.some(({ id }) => id === categoryId) !== true;
  const editing = {
    threshold,
    drafts: editor.drafts,
    errors: editor.errors,
    busy: editor.progress !== null,
    edit: editor.edit,
  };

  function change(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (value === '') {
      next.delete(name);
    } else {
      next.set(name, value);
    }
    if (name !== PAGE_PARAM && name !== MODE_PARAM) {
      next.delete(PAGE_PARAM);
    }
    setParams(next, { replace: true });
  }

  function goToPage(next: number) {
    change(PAGE_PARAM, next === 1 ? '' : String(next));
    window.scrollTo({ top: 0 });
  }

  return (
    <>
      <title>{`${messages.title} | ${esAdmin.title}`}</title>
      <div className="admin-title-row">
        <ScreenTitle screen="stock">{messages.title}</ScreenTitle>
        <SegmentedControl<Mode>
          label={messages.mode}
          options={[
            { value: 'cards', label: messages.modes.cards },
            { value: 'quick', label: messages.modes.quick },
          ]}
          value={mode}
          onValueChange={(next) => {
            change(MODE_PARAM, next === 'quick' ? QUICK : '');
          }}
        />
      </div>
      <p className="admin-lead">{mode === 'quick' ? messages.quickLead : messages.lead}</p>
      <FilterBar
        aria-label={messages.filters}
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        <Field className="min-[640px]:min-w-64 min-[640px]:flex-1" hint={messages.searchHint}>
          <FieldLabel>{messages.search}</FieldLabel>
          <FieldInput
            name={SEARCH_PARAM}
            type="search"
            value={search}
            maxLength={MAX_PRODUCT_SEARCH}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              change(SEARCH_PARAM, event.target.value);
            }}
          />
        </Field>
        <Field>
          <FieldLabel>{messages.category}</FieldLabel>
          <FieldSelect
            name={CATEGORY_PARAM}
            value={categoryId ?? ''}
            onChange={(event) => {
              change(CATEGORY_PARAM, event.target.value);
            }}
          >
            <option value="">{messages.allCategories}</option>
            {unknownCategory && (
              <option value={categoryId}>{categories.isPending ? esAdmin.loading : messages.unknownCategory}</option>
            )}
            {categories.data?.map((category) => (
              <option key={category.id} value={category.id}>
                {category.active ? category.name : esAdmin.productForm.inactiveCategory(category.name)}
              </option>
            ))}
          </FieldSelect>
        </Field>
      </FilterBar>
      <div className="readiness-chips" role="group" aria-label={messages.filter}>
        {[null, ...STOCK_FILTERS].map((value) => (
          <button
            key={value ?? 'ALL'}
            type="button"
            aria-pressed={level === value}
            onClick={() => {
              change(FILTER_PARAM, value ?? '');
            }}
          >
            {esAdmin.productList.chip(
              value === null ? messages.all : messages.levels[value],
              stock.isSuccess
                ? value === null
                  ? found.length
                  : found.filter((product) => hasLevel(product, value, threshold)).length
                : null,
            )}
          </button>
        ))}
      </div>
      {result !== null && <SaveResult result={result} />}
      {stock.isPending && <ListSkeleton />}
      {stock.isError && stock.data === undefined && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <button type="button" className="btn" onClick={() => void stock.refetch()}>
            {esAdmin.retry}
          </button>
        </div>
      )}
      {stock.isSuccess && shown.length === 0 && <p>{filtered ? messages.emptyFiltered : messages.empty}</p>}
      {inPage.length > 0 &&
        (mode === 'quick' ? (
          <StockQuickTable products={inPage} {...editing} />
        ) : (
          <ul className="admin-list">
            {inPage.map((product) => (
              <StockProductCard key={product.id} product={product} opened={opened} {...editing} />
            ))}
          </ul>
        ))}
      {pages > 1 && (
        <nav className="list-pages" aria-label={esAdmin.productList.pages}>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page === 1}
            onClick={() => {
              goToPage(page - 1);
            }}
          >
            {esAdmin.productList.previous}
          </button>
          <p>{esAdmin.productList.range(start + 1, start + inPage.length, shown.length)}</p>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page === pages}
            onClick={() => {
              goToPage(page + 1);
            }}
          >
            {esAdmin.productList.next}
          </button>
        </nav>
      )}
      {(editor.pending.length > 0 || editor.progress !== null) && (
        <SaveBar editor={editor} confirmFirst={mode === 'quick'} onSaved={setResult} />
      )}
    </>
  );
}
