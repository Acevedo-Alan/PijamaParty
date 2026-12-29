import { useMutation, useQueryClient } from '@tanstack/react-query';
import { GripVertical, Image as ImageIcon } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type SubmitEvent } from 'react';
import { Link } from 'react-router';
import { StatusBadge } from '../../components/ui/StatusBadge.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { cn } from '../../components/ui/cn.ts';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { Field, FieldInput, FieldLabel } from '../../components/ui/Field.tsx';
import { Menu, MenuItem, MenuLink, MenuSeparator } from '../../components/ui/Menu.tsx';
import { ListSkeleton } from '../../components/ui/Skeleton.tsx';
import { shownTone } from './statusTone.ts';
import { ListEmpty } from './ListEmpty.tsx';
import { Switch } from '../../components/ui/Switch.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { ScreenTitle } from './ScreenTitle.tsx';
import {
  createCategory,
  deleteCategory,
  renameCategory,
  reorderCategories,
  setCategoryActive,
  type Category,
  type DeleteAnswer,
  type NameAnswer,
} from './categoriesApi.ts';
import { Feedback, type Notice } from './Feedback.tsx';
import { CATEGORIES_KEY, useCategories } from './useCategories.ts';
import { useCategoryGuides, useCategoryProducts, type CategoryProducts } from './useCategoryDetails.ts';
import { useDragOrder } from './useDragOrder.ts';

const messages = esAdmin.categoryList;

/** The message of a name the server refused; null when it was saved. */
function nameProblem(answer: NameAnswer): string | null {
  switch (answer.status) {
    case 'saved':
      return null;
    case 'slugAlreadyUsed':
      return messages.slugUsed(answer.slug);
    case 'invalidName':
      return messages.invalidName;
    case 'notFound':
      return messages.notFound;
  }
}

function deleteProblem(answer: DeleteAnswer): string | null {
  switch (answer.status) {
    case 'deleted':
      return null;
    case 'hasProducts':
      return messages.hasProducts;
    case 'notFound':
      return messages.notFound;
  }
}

/** The list with the category at one place taken to another. */
function moved(categories: readonly Category[], from: number, to: number): Category[] {
  const next = [...categories];
  const [taken] = next.splice(from, 1);
  if (taken !== undefined) {
    next.splice(to, 0, taken);
  }
  return next;
}

/** The change's answer: null when it was saved, or what to tell. */
type Outcome = Promise<string | null>;

/**
 * UC-05 at /admin/categorias (T-E1-12, T-E8-45): every category in the store's order, one compact row each, in one
 * card. A row switches the category on or off, renames it where its name is, and is dragged by its handle; the rest is
 * in its "⋯". Orders and switches show at once and go back, with a message, when the server refuses them.
 */
export function CategoriesPage() {
  const categories = useCategories();
  const products = useCategoryProducts();
  const guides = useCategoryGuides(categories.data);
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const deletingFrom = useRef<HTMLElement | null>(null);
  const list = categories.data ?? [];

  // Every change runs one at a time and reloads the list, which the server orders.
  const change = useMutation({
    mutationFn: (action: () => Outcome) => action(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY }),
  });

  /** Runs a change, showing `expected` meanwhile; what the server had comes back if it fails. */
  async function run(action: () => Outcome, expected?: Category[]): Outcome {
    setNotice(null);
    const before = queryClient.getQueryData<Category[]>(CATEGORIES_KEY);
    if (expected !== undefined) {
      await queryClient.cancelQueries({ queryKey: CATEGORIES_KEY });
      queryClient.setQueryData(CATEGORIES_KEY, expected);
    }
    let problem: string | null;
    try {
      problem = await change.mutateAsync(action);
    } catch {
      problem = esAdmin.actionError;
    }
    if (problem !== null && expected !== undefined) {
      queryClient.setQueryData(CATEGORIES_KEY, before);
    }
    return problem;
  }

  /** The same, told over the list. A name's own problem shows under its field instead. */
  async function runAndTell(action: () => Outcome, expected?: Category[]) {
    const problem = await run(action, expected);
    setNotice(problem === null ? { kind: 'ok', text: esAdmin.saved } : { kind: 'error', text: problem });
  }

  function move(from: number, to: number) {
    const expected = moved(list, from, to);
    void runAndTell(async () => {
      queryClient.setQueryData(CATEGORIES_KEY, await reorderCategories(expected.map((category) => category.id)));
      return null;
    }, expected);
  }

  const listBox = useRef<HTMLOListElement>(null);
  const drag = useDragOrder(listBox, move);

  function closeDialog() {
    setDeleting(null);
    // Back to the "⋯" it came from; after a deletion that row is gone and the browser starts from the page.
    window.requestAnimationFrame(() => deletingFrom.current?.focus());
  }

  return (
    <>
      <title>{`${messages.title} | ${esAdmin.title}`}</title>
      <ScreenTitle screen="categories">{messages.title}</ScreenTitle>
      <NewCategory
        busy={change.isPending}
        onCreate={async (name) => {
          const problem = await run(async () => nameProblem(await createCategory(name)));
          if (problem === null) {
            setNotice({ kind: 'ok', text: esAdmin.saved });
          }
          return problem;
        }}
      />
      <Feedback notice={notice} />
      {categories.isPending && <ListSkeleton />}
      {categories.isError && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <Button onClick={() => void categories.refetch()}>{esAdmin.retry}</Button>
        </div>
      )}
      {categories.data?.length === 0 && <ListEmpty>{messages.empty}</ListEmpty>}
      {list.length > 0 && (
        <ol
          ref={listBox}
          aria-label={messages.title}
          className="m-0 list-none rounded-xl border border-border bg-card p-0 shadow-card"
        >
          {list.map((category, index) => (
            <CategoryRow
              key={category.id}
              category={category}
              first={index === 0}
              last={index === list.length - 1}
              busy={change.isPending}
              products={products.data === undefined ? null : (products.data.get(category.id) ?? { count: 0, coverUrl: null })}
              hasGuide={guides.data?.get(category.id) ?? null}
              offset={drag.offsetOf(index)}
              dragging={drag.dragged === null ? 'none' : drag.dragged === index ? 'this' : 'other'}
              onDragStart={(event) => {
                drag.onPointerDown(event, index);
              }}
              onMove={(step) => {
                move(index, index + step);
              }}
              onRename={async (name) => {
                const problem = await run(async () => nameProblem(await renameCategory(category.id, name)));
                if (problem === null) {
                  setNotice({ kind: 'ok', text: esAdmin.saved });
                }
                return problem;
              }}
              onToggleActive={() => {
                void runAndTell(
                  async () => ((await setCategoryActive(category.id, !category.active)) ? null : messages.notFound),
                  list.map((other) => (other.id === category.id ? { ...other, active: !other.active } : other)),
                );
              }}
              onDelete={(from) => {
                deletingFrom.current = from;
                setDeleting(category);
              }}
            />
          ))}
        </ol>
      )}
      {deleting !== null && (
        <ConfirmDialog
          title={messages.confirmDelete(deleting.name)}
          confirm={messages.delete}
          cancel={esAdmin.cancel}
          danger
          onCancel={closeDialog}
          onConfirm={() => {
            closeDialog();
            void runAndTell(async () => deleteProblem(await deleteCategory(deleting.id)));
          }}
        >
          {messages.confirmDeleteHint}
        </ConfirmDialog>
      )}
    </>
  );
}

/** "Nueva categoría": the field and "Crear" on one line. Created, it empties and keeps the focus for the next one. */
function NewCategory({ busy, onCreate }: { busy: boolean; onCreate: (name: string) => Outcome }) {
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const answer = await onCreate(name);
    setProblem(answer);
    if (answer === null) {
      setName('');
    }
    field.current?.focus();
  }

  return (
    <form className="flex items-start gap-2" onSubmit={(event) => void submit(event)}>
      <Field className="max-w-[360px] flex-1" error={problem === null ? undefined : <span role="alert">{problem}</span>}>
        <FieldLabel className="visually-hidden">{messages.newName}</FieldLabel>
        <FieldInput
          ref={field}
          name="name"
          autoComplete="off"
          placeholder={messages.newName}
          value={name}
          maxLength={80}
          required
          onChange={(event) => {
            setName(event.target.value);
            setProblem(null);
          }}
        />
      </Field>
      <Button type="submit" variant="primary" aria-disabled={busy}>
        {messages.create}
      </Button>
    </form>
  );
}

interface RowProps {
  category: Category;
  first: boolean;
  last: boolean;
  /** A change is on its way: the others wait. */
  busy: boolean;
  /** Null while it is not known, or could not be read. */
  products: CategoryProducts | null;
  hasGuide: boolean | null;
  /** How far it is drawn from its place while a row is dragged. */
  offset: number;
  dragging: 'none' | 'this' | 'other';
  onDragStart: (event: PointerEvent<HTMLElement>) => void;
  onMove: (step: -1 | 1) => void;
  onRename: (name: string) => Outcome;
  onToggleActive: () => void;
  onDelete: (from: HTMLElement | null) => void;
}

function CategoryRow(props: RowProps) {
  const { category, products, hasGuide, busy, dragging, offset } = props;
  const [renaming, setRenaming] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  const name = useRef<HTMLButtonElement>(null);
  const menuButton = () => row.current?.querySelector<HTMLElement>('[aria-haspopup="menu"]') ?? null;
  const productCount = products?.count ?? 0;
  return (
    <li
      ref={row}
      data-dragging={dragging === 'this' ? '' : undefined}
      style={offset === 0 ? undefined : { transform: `translateY(${String(offset)}px)` }}
      className={cn(
        'relative flex items-center gap-3 border-b border-border bg-card py-1.5 pr-1.5 pl-3 first:rounded-t-xl last:rounded-b-xl last:border-b-0 min-[641px]:pl-1.5',
        dragging === 'this' && 'z-10 cursor-grabbing rounded-md shadow-raised',
        dragging === 'other' && 'motion-safe:transition-transform motion-safe:duration-[var(--dur-fast)]',
        // An open menu shows over the rows below it.
        'has-[[role=menu]]:z-20',
      )}
    >
      <span
        aria-hidden="true"
        title={messages.drag}
        onPointerDown={busy ? undefined : props.onDragStart}
        className="hidden size-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted min-[641px]:inline-flex"
      >
        <GripVertical className="size-4" />
      </span>
      <Cover coverUrl={products?.coverUrl ?? null} dimmed={!category.active} />
      <div className="flex min-w-0 flex-1 flex-col min-[641px]:flex-row min-[641px]:items-center min-[641px]:gap-3">
        <div className="min-w-0 min-[641px]:flex-1">
          {renaming ? (
            <RenameField
              name={category.name}
              busy={busy}
              onSave={props.onRename}
              onClose={() => {
                setRenaming(false);
                window.requestAnimationFrame(() => name.current?.focus());
              }}
            />
          ) : (
            <>
              <button
                ref={name}
                type="button"
                title={messages.rename}
                aria-label={messages.renameOf(category.name)}
                className={cn(
                  'block max-w-full cursor-text truncate rounded-sm border-0 bg-transparent p-0 text-left text-[15px] leading-6 font-semibold hover:underline max-[640px]:min-h-11 max-[640px]:-mb-2.5',
                  category.active ? 'text-foreground' : 'text-muted-foreground',
                )}
                onClick={() => {
                  setRenaming(true);
                }}
              >
                {category.name}
              </button>
              <p className="m-0 truncate text-xs text-muted-foreground max-[640px]:hidden">/categoria/{category.slug}</p>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 text-[13px] text-muted-foreground min-[641px]:shrink-0">
          {!category.active && <StatusBadge tone={shownTone(false)}>{messages.hiddenInStore}</StatusBadge>}
          {products !== null &&
            (productCount === 0 ? (
              <span className="min-[641px]:w-24 min-[641px]:text-right">{messages.products(0)}</span>
            ) : (
              <Link
                to={{ pathname: '/admin/productos', search: `?categoria=${category.id}` }}
                aria-label={messages.productsOf(productCount, category.name)}
                className="text-muted-foreground no-underline! hover:underline! min-[641px]:w-24 min-[641px]:justify-end"
              >
                {messages.products(productCount)}
              </Link>
            ))}
          <Link
            to={`/admin/categorias/${category.id}/guia-de-talles`}
            aria-label={messages.sizeGuideOf(category.name, hasGuide)}
            className={cn(
              'no-underline! hover:underline! min-[641px]:w-20 min-[641px]:justify-center',
              hasGuide === true ? 'font-medium text-success' : 'text-muted-foreground',
            )}
          >
            {hasGuide === null ? messages.sizeGuideShort : hasGuide ? messages.withGuide : messages.withoutGuide}
          </Link>
        </div>
      </div>
      <label className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center">
        <Switch
          checked={category.active}
          aria-label={messages.activeOf(category.name)}
          // Not `disabled`: it would lose the focus while its own change is on its way.
          aria-disabled={busy}
          onCheckedChange={() => {
            if (!busy) {
              props.onToggleActive();
            }
          }}
        />
      </label>
      <Menu label={messages.more(category.name)}>
        <MenuItem
          movesFocus
          onSelect={() => {
            setRenaming(true);
          }}
        >
          {messages.rename}
        </MenuItem>
        <MenuLink to={`/admin/categorias/${category.id}/guia-de-talles`}>{messages.sizeGuide}</MenuLink>
        <MenuItem
          disabled={busy || props.first}
          onSelect={() => {
            props.onMove(-1);
          }}
        >
          {messages.moveUp}
        </MenuItem>
        <MenuItem
          disabled={busy || props.last}
          onSelect={() => {
            props.onMove(1);
          }}
        >
          {messages.moveDown}
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          danger
          movesFocus
          disabled={busy}
          disabledReason={productCount > 0 ? messages.keptByProducts(productCount) : undefined}
          onSelect={() => {
            props.onDelete(menuButton());
          }}
        >
          {messages.delete}
        </MenuItem>
      </Menu>
    </li>
  );
}

/** The cover of one of its products, or a neutral square: its name is beside it, so it says nothing. */
function Cover({ coverUrl, dimmed }: { coverUrl: string | null; dimmed: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground',
        dimmed && 'opacity-50 grayscale',
      )}
    >
      {coverUrl === null ? (
        <ImageIcon className="size-5" />
      ) : (
        <img src={coverUrl} alt="" width={44} height={44} loading="lazy" decoding="async" className="size-full object-cover" />
      )}
    </span>
  );
}

interface RenameFieldProps {
  name: string;
  busy: boolean;
  onSave: (name: string) => Outcome;
  onClose: () => void;
}

/** The name as a field, where it was: Enter saves, Escape leaves it as it was. What the server refuses shows under it. */
function RenameField({ name, busy, onSave, onClose }: RenameFieldProps) {
  const [draft, setDraft] = useState(name);
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    if (draft.trim() === name) {
      onClose();
      return;
    }
    const answer = await onSave(draft);
    if (answer === null) {
      onClose();
    } else {
      setProblem(answer);
      field.current?.focus();
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  }

  return (
    <form className="flex flex-wrap items-start gap-2 py-1" onSubmit={(event) => void submit(event)} onKeyDown={onKeyDown}>
      <Field className="min-w-40 flex-1" error={problem === null ? undefined : <span role="alert">{problem}</span>}>
        <FieldLabel className="visually-hidden">{messages.renameLabel(name)}</FieldLabel>
        <FieldInput
          ref={field}
          name="name"
          autoComplete="off"
          value={draft}
          maxLength={80}
          required
          onChange={(event) => {
            setDraft(event.target.value);
            setProblem(null);
          }}
        />
      </Field>
      <span className="flex gap-2">
        <Button type="submit" variant="primary" aria-disabled={busy}>
          {esAdmin.save}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          {esAdmin.cancel}
        </Button>
      </span>
    </form>
  );
}
