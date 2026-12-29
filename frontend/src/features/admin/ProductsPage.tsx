import { useMemo, useRef, useState, type SubmitEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { Button } from '../../components/ui/Button.tsx';
import { Field, FieldInput, FieldLabel, FieldSelect } from '../../components/ui/Field.tsx';
import { FilterChip } from '../../components/ui/FilterChip.tsx';
import { FilterBar, FilterBarActions, FilterBarMore } from '../../components/ui/FilterBar.tsx';
import { ListSkeleton } from '../../components/ui/Skeleton.tsx';
import { ListEmpty } from './ListEmpty.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { ScreenTitle } from './ScreenTitle.tsx';
import type { BulkAction, BulkResult } from './bulkProducts.ts';
import { ProductBulkBar } from './ProductBulkBar.tsx';
import { listed, PRODUCT_SORTS, PRODUCTS_PER_PAGE, through, type ProductChips } from './productListView.ts';
import { ProductRow } from './ProductRow.tsx';
import {
  PRODUCT_READINESS,
  PRODUCT_STATES,
  PRODUCT_STOCKS,
  type ProductListFilter,
} from './productsApi.ts';
import { listReturn } from './listReturn.ts';
import { isUuid, MAX_PRODUCT_SEARCH as MAX_SEARCH, validProductSearch as validSearch } from './productSearch.ts';
import { useCategories } from './useCategories.ts';
import { usePatchProducts, useProductList } from './useProductList.ts';
import './productList.css';

const messages = esAdmin.productList;
const SEARCH_PARAM = 'buscar';
const CATEGORY_PARAM = 'categoria';
const STATE_PARAM = 'estado';
const STOCK_PARAM = 'stock';
const READINESS_PARAM = 'falta';
const SORT_PARAM = 'orden';
const PAGE_PARAM = 'pagina';

/**
 * The filters in the address, so they survive opening a product and coming back. A search or category the server would
 * refuse is left out, as an unknown state or stock is.
 */
function filterOf(params: URLSearchParams): ProductListFilter {
  const state = params.get(STATE_PARAM);
  const stock = params.get(STOCK_PARAM);
  const readiness = params.get(READINESS_PARAM);
  const q = params.get(SEARCH_PARAM)?.trim() ?? '';
  const categoryId = params.get(CATEGORY_PARAM) ?? '';
  return {
    q: q === '' || !validSearch(q) ? null : q,
    categoryId: isUuid(categoryId) ? categoryId : null,
    state: PRODUCT_STATES.find((value) => value === state) ?? null,
    stock: PRODUCT_STOCKS.find((value) => value === stock) ?? null,
    readiness: PRODUCT_READINESS.find((value) => value === readiness) ?? null,
  };
}

/**
 * UC-06 at /admin/productos: every product, published or not, 50 at a time, filtered by a search (name or SKU), a
 * category, a state, a stock level (T-E8-08) and what is left to prepare (T-E1-30), and sorted, all kept in the address.
 * T-E8-40: each row publishes or hides its product, and the ticked ones change together.
 */
export function ProductsPage() {
  const [params, setParams] = useSearchParams();
  // The pages this list opens return to it with the same filters.
  const opened = listReturn(useLocation().search);
  const filter = filterOf(params);
  const [search, setSearch] = useState(filter.q ?? '');
  const [searchInvalid, setSearchInvalid] = useState(false);
  const searchField = useRef<HTMLInputElement>(null);
  const filtered = Object.values(filter).some((value) => value !== null);
  const categories = useCategories();
  const { query: products, items, complete } = useProductList(filter);
  const patch = usePatchProducts();
  const categoryNames = new Map(categories.data?.map((category) => [category.id, category.name]));
  // Until the categories arrive, or for one that no longer exists, the select shows its own placeholder option
  // instead of "Todas", so it never claims the list is unfiltered.
  const unknownCategory = filter.categoryId !== null && !categoryNames.has(filter.categoryId);
  const sort = PRODUCT_SORTS.find((value) => value === params.get(SORT_PARAM)) ?? 'newest';
  const { state, readiness } = filter;
  const rows = useMemo(() => listed(items, { state, readiness }, sort), [items, state, readiness, sort]);
  // Any order but the server's own needs every product; until then the first rows would jump.
  const waiting = products.isPending || (!complete && !products.isFetchNextPageError && (sort !== 'newest' || state !== null || readiness !== null));
  const pages = Math.max(1, Math.ceil(rows.length / PRODUCTS_PER_PAGE));
  const typedPage = Number(params.get(PAGE_PARAM) ?? '1');
  const page = Number.isInteger(typedPage) ? Math.min(Math.max(typedPage, 1), pages) : 1;
  const start = (page - 1) * PRODUCTS_PER_PAGE;
  const shown = rows.slice(start, start + PRODUCTS_PER_PAGE);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const [outcome, setOutcome] = useState<{ action: BulkAction; result: BulkResult } | null>(null);
  // Only what the list still shows can be changed: a filter never leaves products ticked out of sight.
  const selected = rows.filter((product) => picked.has(product.id));
  const list = useRef<HTMLUListElement>(null);

  function select(id: string, on: boolean) {
    setPicked((before) => {
      const next = new Set(before);
      if (on) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  function publishedOne(id: string, published: boolean) {
    patch(new Set([id]), { published });
  }

  function bulkDone(action: BulkAction, result: BulkResult) {
    patch(result.applied, action.kind === 'category' ? { categoryId: action.categoryId } : { published: action.kind === 'publish' });
    setOutcome({ action, result });
    // The ones that failed stay ticked, to try again.
    setPicked(new Set(result.failed.map(({ id }) => id)));
  }

  function goToPage(next: number) {
    const address = new URLSearchParams(params);
    if (next === 1) {
      address.delete(PAGE_PARAM);
    } else {
      address.set(PAGE_PARAM, String(next));
    }
    setParams(address);
    list.current?.scrollIntoView({ block: 'start' });
  }

  function change(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (value === '') {
      next.delete(name);
    } else {
      next.set(name, value);
    }
    // Another list starts at its first page.
    next.delete(PAGE_PARAM);
    setParams(next, { replace: true });
  }

  /** Pressed again, a chip lets go; one of each kind can be on. */
  function pressChip(name: string, value: string | null) {
    change(name, value === null || params.get(name) === value ? '' : value);
  }

  /** How many products a chip would list with the other kind as it is; nothing until all are read. */
  function countOf(chips: ProductChips) {
    return complete ? { count: through(items, chips).length } : {};
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validSearch(search)) {
      setSearchInvalid(true);
      searchField.current?.focus();
      return;
    }
    setSearchInvalid(false);
    change(SEARCH_PARAM, search.trim());
  }

  return (
    <>
      <title>{`${messages.title} · ${esAdmin.title}`}</title>
      <div className="admin-title-row">
        <ScreenTitle screen="products">{messages.title}</ScreenTitle>
        <div className="admin-actions">
          <Link to="/admin/productos/importar" state={opened} className="btn btn-secondary">
            {messages.importProducts}
          </Link>
          <Link to="/admin/productos/importar-fotos" state={opened} className="btn btn-secondary">
            {messages.importPhotos}
          </Link>
          <Link to="/admin/productos/nuevo" state={opened} className="btn">
            {messages.create}
          </Link>
        </div>
      </div>
      <FilterBar aria-label={messages.filters} onSubmit={submit}>
        <Field
          className="min-[640px]:min-w-56 min-[640px]:flex-1"
          hint={messages.searchHint}
          error={searchInvalid ? messages.searchInvalid : undefined}
        >
          <FieldLabel>{messages.search}</FieldLabel>
          <FieldInput
            ref={searchField}
            type="search"
            value={search}
            maxLength={MAX_SEARCH}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </Field>
        <FilterBarMore label={esAdmin.moreFilters([filter.categoryId, filter.stock].filter((value) => value !== null).length)}>
          <Field className="min-[640px]:max-w-52">
            <FieldLabel>{messages.category}</FieldLabel>
            <FieldSelect
              value={filter.categoryId ?? ''}
              onChange={(event) => {
                change(CATEGORY_PARAM, event.target.value);
              }}
            >
              <option value="">{messages.allCategories}</option>
              {unknownCategory && filter.categoryId !== null && (
                <option value={filter.categoryId}>
                  {categories.isPending ? esAdmin.loading : messages.unknownCategory}
                </option>
              )}
              {categories.data?.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.active ? category.name : esAdmin.productForm.inactiveCategory(category.name)}
                </option>
              ))}
            </FieldSelect>
          </Field>
          <Field>
            <FieldLabel>{messages.stock}</FieldLabel>
            <FieldSelect
              value={filter.stock ?? ''}
              onChange={(event) => {
                change(STOCK_PARAM, event.target.value);
              }}
            >
              <option value="">{messages.allStock}</option>
              {PRODUCT_STOCKS.map((value) => (
                <option key={value} value={value}>
                  {messages.stocks[value]}
                </option>
              ))}
            </FieldSelect>
          </Field>
          <Field>
            <FieldLabel>{messages.sort}</FieldLabel>
            <FieldSelect
              value={sort}
              onChange={(event) => {
                change(SORT_PARAM, event.target.value === 'newest' ? '' : event.target.value);
              }}
            >
              {PRODUCT_SORTS.map((value) => (
                <option key={value} value={value}>
                  {messages.sorts[value]}
                </option>
              ))}
            </FieldSelect>
          </Field>
        </FilterBarMore>
        <FilterBarActions>
          <Button type="submit" variant="primary">
            {messages.apply}
          </Button>
        </FilterBarActions>
      </FilterBar>
      <div className="product-chips" role="group" aria-label={messages.chips}>
        <FilterChip
          pressed={state === null && readiness === null}
          {...countOf({ state: null, readiness: null })}
          onClick={() => {
            const next = new URLSearchParams(params);
            for (const name of [STATE_PARAM, READINESS_PARAM, PAGE_PARAM]) {
              next.delete(name);
            }
            setParams(next, { replace: true });
          }}
        >
          {messages.allProducts}
        </FilterChip>
        {PRODUCT_STATES.map((value) => (
          <FilterChip
            key={value}
            pressed={state === value}
            {...countOf({ state: value, readiness })}
            onClick={() => {
              pressChip(STATE_PARAM, value);
            }}
          >
            {messages.states[value]}
          </FilterChip>
        ))}
        {PRODUCT_READINESS.map((value) => (
          <FilterChip
            key={value}
            pressed={readiness === value}
            {...countOf({ state, readiness: value })}
            onClick={() => {
              pressChip(READINESS_PARAM, value);
            }}
          >
            {messages.readinessOptions[value]}
          </FilterChip>
        ))}
      </div>
      {outcome !== null && (
        <div className="bulk-result" role="status">
          <p>{messages.bulk.done[outcome.action.kind](outcome.result.applied.size)}</p>
          {outcome.result.failed.length > 0 && (
            <>
              <p>{messages.bulk.failed(outcome.result.failed.length)}</p>
              <ul>
                {outcome.result.failed.map(({ id, name, reason }) => (
                  <li key={id}>
                    <strong>{name}</strong>: {reason}
                  </li>
                ))}
              </ul>
            </>
          )}
          <button
            type="button"
            className="bulk-clear"
            onClick={() => {
              setOutcome(null);
            }}
          >
            {messages.bulk.dismiss}
          </button>
        </div>
      )}
      {waiting && <ListSkeleton />}
      {products.isError && items.length === 0 && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <button type="button" className="btn" onClick={() => void products.refetch()}>
            {esAdmin.retry}
          </button>
        </div>
      )}
      {products.isSuccess && !waiting && rows.length === 0 && <ListEmpty filtered={filtered}>{filtered ? messages.emptyFiltered : messages.empty}</ListEmpty>}
      {!waiting && shown.length > 0 && (
        <>
          <div className="product-select-all">
            <label>
              <input
                type="checkbox"
                checked={shown.every((product) => picked.has(product.id))}
                onChange={(event) => {
                  const next = new Set(picked);
                  for (const { id } of shown) {
                    if (event.target.checked) {
                      next.add(id);
                    } else {
                      next.delete(id);
                    }
                  }
                  setPicked(next);
                }}
              />
              {messages.selectPage}
            </label>
            {complete && rows.length > shown.length && selected.length < rows.length && (
              <button
                type="button"
                className="bulk-clear"
                onClick={() => {
                  setPicked(new Set(rows.map(({ id }) => id)));
                }}
              >
                {messages.selectAll(rows.length)}
              </button>
            )}
          </div>
          <ul className="admin-list product-list" ref={list}>
            {shown.map((product) => (
              <ProductRow
                key={product.id}
                product={product}
                categoryName={categoryNames.get(product.categoryId) ?? null}
                opened={opened}
                selected={picked.has(product.id)}
                onSelect={select}
                onPublished={publishedOne}
              />
            ))}
          </ul>
        </>
      )}
      {!waiting && !complete && products.data !== undefined && !products.isFetchNextPageError && (
        <p className="admin-card-meta" role="status">
          {messages.reading}
        </p>
      )}
      {products.isFetchNextPageError && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <button type="button" className="btn btn-secondary" onClick={() => void products.fetchNextPage()}>
            {esAdmin.retry}
          </button>
        </div>
      )}
      {!waiting && pages > 1 && (
        <nav className="list-pages" aria-label={messages.pages}>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page === 1}
            onClick={() => {
              goToPage(page - 1);
            }}
          >
            {messages.previous}
          </button>
          <p>{messages.range(start + 1, start + shown.length, rows.length)}</p>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page === pages}
            onClick={() => {
              goToPage(page + 1);
            }}
          >
            {messages.next}
          </button>
        </nav>
      )}
      {selected.length > 0 && (
        <ProductBulkBar
          selected={selected}
          categories={categories.data ?? []}
          onDone={bulkDone}
          onClear={() => {
            setPicked(new Set());
          }}
        />
      )}
    </>
  );
}
