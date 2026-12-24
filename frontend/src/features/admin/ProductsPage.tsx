import { useInfiniteQuery } from '@tanstack/react-query';
import { useRef, useState, type SubmitEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { Button } from '../../components/ui/Button.tsx';
import { Field, FieldInput, FieldLabel, FieldSelect } from '../../components/ui/Field.tsx';
import { FilterBar, FilterBarActions, FilterBarMore } from '../../components/ui/FilterBar.tsx';
import { ListSkeleton } from '../../components/ui/Skeleton.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { ScreenTitle } from './ScreenTitle.tsx';
import { gapsOf } from './productReadiness.ts';
import {
  fetchProductSummaries,
  PRODUCT_READINESS,
  PRODUCT_STATES,
  PRODUCT_STOCKS,
  type ProductListFilter,
  type ProductSummary,
} from './productsApi.ts';
import { listReturn } from './listReturn.ts';
import { isUuid, MAX_PRODUCT_SEARCH as MAX_SEARCH, validProductSearch as validSearch } from './productSearch.ts';
import { useCategories } from './useCategories.ts';

const messages = esAdmin.productList;
const SEARCH_PARAM = 'buscar';
const CATEGORY_PARAM = 'categoria';
const STATE_PARAM = 'estado';
const STOCK_PARAM = 'stock';
const READINESS_PARAM = 'falta';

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
 * What a product lacks (T-E1-30): the first gap and how many more, or that it is ready to publish. A published one
 * without gaps already says so.
 */
function ReadinessBadge({ product }: { product: ProductSummary }) {
  const [first, ...rest] = gapsOf(product);
  if (first !== undefined) {
    return <span className="admin-badge missing">{esAdmin.productSteps.gap(first, rest.length)}</span>;
  }
  return product.published ? null : <span className="admin-badge ready">{messages.ready}</span>;
}

/**
 * UC-06 at /admin/productos: every product, published or not, newest first, 50 at a time, filtered by a search (name or
 * SKU), a category, a state, a stock level (T-E8-08) and what is left to prepare (T-E1-30), all kept in the address.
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
  const products = useInfiniteQuery({
    queryKey: ['admin', 'products', 'list', filter.q, filter.categoryId, filter.state, filter.stock, filter.readiness],
    queryFn: ({ pageParam, signal }) => fetchProductSummaries(filter, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, page) => (last.hasMore ? page + 1 : undefined),
  });
  const categoryNames = new Map(categories.data?.map((category) => [category.id, category.name]));
  // Until the categories arrive, or for one that no longer exists, the select shows its own placeholder option
  // instead of "Todas", so it never claims the list is unfiltered.
  const unknownCategory = filter.categoryId !== null && !categoryNames.has(filter.categoryId);
  const items = products.data?.pages.flatMap((page) => page.items) ?? [];

  function change(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (value === '') {
      next.delete(name);
    } else {
      next.set(name, value);
    }
    setParams(next, { replace: true });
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
      <title>{`${messages.title} | ${esAdmin.title}`}</title>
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
          className="min-[640px]:min-w-64 min-[640px]:flex-1"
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
        <FilterBarMore label={esAdmin.moreFilters([filter.categoryId, filter.state, filter.stock, filter.readiness].filter((value) => value !== null).length)}>
          <Field>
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
            <FieldLabel>{messages.state}</FieldLabel>
            <FieldSelect
              value={filter.state ?? ''}
              onChange={(event) => {
                change(STATE_PARAM, event.target.value);
              }}
            >
              <option value="">{messages.allStates}</option>
              {PRODUCT_STATES.map((value) => (
                <option key={value} value={value}>
                  {messages.states[value]}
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
            <FieldLabel>{messages.readiness}</FieldLabel>
            <FieldSelect
              value={filter.readiness ?? ''}
              onChange={(event) => {
                change(READINESS_PARAM, event.target.value);
              }}
            >
              <option value="">{messages.allReadiness}</option>
              {PRODUCT_READINESS.map((value) => (
                <option key={value} value={value}>
                  {messages.readinessOptions[value]}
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
      {products.isPending && <ListSkeleton />}
      {products.isError && items.length === 0 && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <button type="button" className="btn" onClick={() => void products.refetch()}>
            {esAdmin.retry}
          </button>
        </div>
      )}
      {products.isSuccess && items.length === 0 && <p>{filtered ? messages.emptyFiltered : messages.empty}</p>}
      {items.length > 0 && (
        <ul className="admin-list product-rows">
          {items.map((product) => (
            <li key={product.id} className="admin-card">
              <div className="admin-card-head">
                <Link to={`/admin/productos/${product.id}`} state={opened} className="admin-card-title">
                  {product.name}
                </Link>
                <p className="admin-card-meta">
                  {categoryNames.get(product.categoryId) ?? messages.noCategory} ·{' '}
                  {messages.variants(product.variantCount)}
                </p>
                <div className="product-badges">
                  <span className={product.published ? 'admin-badge published' : 'admin-badge'}>
                    {product.published ? messages.published : messages.hidden}
                  </span>
                  <ReadinessBadge product={product} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {products.isFetchNextPageError && <p role="alert">{esAdmin.loadError}</p>}
      {products.hasNextPage && (
        <button
          type="button"
          className="btn btn-secondary show-more-btn"
          disabled={products.isFetchingNextPage}
          onClick={() => void products.fetchNextPage()}
        >
          {products.isFetchingNextPage ? esAdmin.loading : esAdmin.showMore}
        </button>
      )}
    </>
  );
}
