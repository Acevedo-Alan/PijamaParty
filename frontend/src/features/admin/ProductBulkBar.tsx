import { useState } from 'react';
import { useConfirm } from '../../components/ui/useConfirm.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { applyToProducts, isAffected, type BulkAction, type BulkResult } from './bulkProducts.ts';
import type { Category } from './categoriesApi.ts';
import type { ProductSummary } from './productsApi.ts';
import { usePublishQuestion } from './usePublishQuestion.tsx';

const messages = esAdmin.productList.bulk;

interface ProductBulkBarProps {
  selected: ProductSummary[];
  categories: Category[];
  onDone: (action: BulkAction, result: BulkResult) => void;
  onClear: () => void;
}

/** T-E8-40: at the bottom of the screen while products are ticked: publish, hide or move them all to a category. */
export function ProductBulkBar({ selected, categories, onDone, onClear }: ProductBulkBarProps) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [nothing, setNothing] = useState(false);
  const { ask, dialog } = useConfirm();
  const publishing = usePublishQuestion();
  const busy = progress !== null;

  /** What the administrator confirms first: how many change, and what is worth knowing before publishing (UC-06). */
  function confirmed(action: BulkAction, products: ProductSummary[]): Promise<boolean> {
    switch (action.kind) {
      case 'publish':
        return publishing.askMany(selected);
      case 'hide':
        return ask(messages.confirmHide(products.length));
      case 'category':
        return ask(messages.confirmCategory(products.length, categories.find(({ id }) => id === action.categoryId)?.name ?? ''));
    }
  }

  async function run(action: BulkAction) {
    const affected = selected.filter((product) => isAffected(product, action));
    setNothing(affected.length === 0);
    if (affected.length === 0 || !(await confirmed(action, affected))) {
      return;
    }
    setProgress({ done: 0, total: affected.length });
    const result = await applyToProducts(affected, action, (done) => {
      setProgress({ done, total: affected.length });
    });
    setProgress(null);
    onDone(action, result);
  }

  return (
    <section className="bulk-bar" aria-label={messages.label}>
      {dialog}
      {publishing.dialog}
      <p className="bulk-count" role="status">
        {progress !== null
          ? messages.progress(progress.done, progress.total)
          : nothing
            ? messages.nothing
            : messages.selected(selected.length)}
      </p>
      <div className="bulk-actions">
        <button type="button" className="btn" disabled={busy} onClick={() => void run({ kind: 'publish' })}>
          {messages.publish}
        </button>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void run({ kind: 'hide' })}>
          {messages.hide}
        </button>
        <select
          aria-label={messages.category}
          value=""
          disabled={busy}
          onChange={(event) => void run({ kind: 'category', categoryId: event.target.value })}
        >
          <option value="" disabled>
            {messages.category}
          </option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.active ? category.name : esAdmin.productForm.inactiveCategory(category.name)}
            </option>
          ))}
        </select>
        <button type="button" className="bulk-clear" disabled={busy} onClick={onClear}>
          {messages.clear}
        </button>
      </div>
    </section>
  );
}
