import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Badge } from '../../components/ui/Badge.tsx';
import { StatusBadge } from '../../components/ui/StatusBadge.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { ListSkeleton } from '../../components/ui/Skeleton.tsx';
import { shownTone } from './statusTone.ts';
import { ListEmpty } from './ListEmpty.tsx';
import { useConfirm } from '../../components/ui/useConfirm.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { ScreenTitle } from './ScreenTitle.tsx';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { CouponForm } from './CouponForm.tsx';
import {
  createCoupon,
  deleteCoupon,
  setCouponActive,
  updateCoupon,
  type Coupon,
  type DeleteAnswer,
} from './couponsApi.ts';
import { Feedback, type Notice } from './Feedback.tsx';
import { useCategories } from './useCategories.ts';
import { COUPONS_KEY, useCoupons } from './useCoupons.ts';
import { useProductSummaries } from './useProductSummaries.ts';

const messages = esAdmin.couponList;

/** An ISO day ("2026-12-01") as the shop writes dates ("01/12/2026"), without time zones in between. */
function formatDay(isoDay: string): string {
  const [year = '', month = '', day = ''] = isoDay.split('-');
  return `${day}/${month}/${year}`;
}

function discountText(coupon: Coupon): string {
  return coupon.type === 'PERCENTAGE'
    ? messages.percentOff(coupon.discountValue)
    : messages.amountOff(formatMoney(coupon.discountValue));
}

function validityText({ validFrom, validUntil }: Coupon): string {
  if (validFrom !== null && validUntil !== null) {
    return messages.validBetween(formatDay(validFrom), formatDay(validUntil));
  }
  if (validFrom !== null) {
    return messages.validFrom(formatDay(validFrom));
  }
  if (validUntil !== null) {
    return messages.validUntil(formatDay(validUntil));
  }
  return messages.noExpiry;
}

function hasScope({ scope }: Coupon): boolean {
  return scope.categoryIds.length + scope.productIds.length > 0;
}

/** The catalog's names by id; null while they are not read. */
type ScopeNames = { categories: ReadonlyMap<string, string>; products: ReadonlyMap<string, string> } | null;

/**
 * UC-23: what an automatic coupon discounts, categories first, by the catalog's names; a target the catalog no longer
 * has is "Eliminado".
 */
function scopeText(coupon: Coupon, names: ScopeNames): string {
  const { categoryIds, productIds } = coupon.scope;
  if (!hasScope(coupon)) {
    return messages.wholeCart;
  }
  if (names === null) {
    return messages.scopeCount(categoryIds.length + productIds.length);
  }
  const targets = [
    ...categoryIds.map((id) => names.categories.get(id) ?? messages.removed),
    ...productIds.map((id) => names.products.get(id) ?? messages.removed),
  ];
  return messages.scope(targets.join(', '));
}

function deleteProblem(answer: DeleteAnswer): string | null {
  switch (answer.status) {
    case 'deleted':
      return null;
    case 'hasUses':
      return messages.hasUses;
    case 'notFound':
      return messages.notFound;
  }
}

interface RowProps {
  coupon: Coupon;
  scopeNames: ScopeNames;
  busy: boolean;
  onSaved: () => void;
  onToggleActive: () => void;
  onDelete: () => void;
}

function CouponRow({ coupon, scopeNames, busy, onSaved, onToggleActive, onDelete }: RowProps) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <li className="admin-card">
        <p className="admin-card-title">{messages.editing(coupon.code)}</p>
        <CouponForm
          initial={coupon}
          submitLabel={esAdmin.save}
          onSubmit={(data) => updateCoupon(coupon.id, data)}
          onSaved={() => {
            setEditing(false);
            onSaved();
          }}
          onCancel={() => {
            setEditing(false);
          }}
        />
      </li>
    );
  }

  return (
    <li className="admin-card" data-off={coupon.active ? undefined : ''}>
      <div className="admin-card-head">
        <p className="admin-card-title">{coupon.code}</p>
        <p className="admin-card-meta">{discountText(coupon)}</p>
        {coupon.automatic && <Badge tone="accent">{messages.automatic}</Badge>}
        {!coupon.active && <StatusBadge tone={shownTone(false)}>{messages.inactive}</StatusBadge>}
      </div>
      {coupon.automatic && <p className="admin-card-meta">{scopeText(coupon, scopeNames)}</p>}
      <p className="admin-card-meta">{validityText(coupon)}</p>
      {coupon.minimumPurchaseCents !== null && (
        <p className="admin-card-meta">{messages.minimum(formatMoney(coupon.minimumPurchaseCents))}</p>
      )}
      <p className="admin-card-meta">{messages.uses(coupon.uses, coupon.maxUses)}</p>
      <div className="admin-actions">
        <Button
          disabled={busy}
          onClick={() => {
            setEditing(true);
          }}
        >
          {messages.edit}
        </Button>
        <Button disabled={busy} onClick={onToggleActive}>
          {coupon.active ? messages.deactivate : messages.activate}
        </Button>
        <Button variant="danger" disabled={busy} onClick={onDelete}>
          {messages.delete}
        </Button>
      </div>
    </li>
  );
}

/**
 * UC-11 at /admin/cupones: create, edit, activate, deactivate and delete coupons, and see how many times each one was
 * used. A used coupon cannot be deleted; the message offers to deactivate it. Automatic coupons (UC-23) are marked and
 * show their scope by the catalog's names.
 */
export function CouponsPage() {
  const coupons = useCoupons();
  const scoped = coupons.data?.some(hasScope) === true;
  const categories = useCategories(scoped);
  const products = useProductSummaries(scoped);
  const scopeNames: ScopeNames =
    categories.data === undefined || products.data === undefined
      ? null
      : {
          categories: new Map(categories.data.map((category) => [category.id, category.name])),
          products: new Map(products.data.map((product) => [product.id, product.name])),
        };
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<Notice | null>(null);
  const { ask, dialog } = useConfirm();
  const newTitleId = useId();

  function reload() {
    return queryClient.invalidateQueries({ queryKey: COUPONS_KEY });
  }

  // Every change of the list runs one at a time and reloads it, which the server orders.
  const change = useMutation({
    mutationFn: (action: () => Promise<string | null>) => action(),
    onSuccess: (problem) => {
      setNotice(problem === null ? { kind: 'ok', text: esAdmin.saved } : { kind: 'error', text: problem });
    },
    onError: () => {
      setNotice({ kind: 'error', text: esAdmin.actionError });
    },
    onSettled: reload,
  });

  function run(action: () => Promise<string | null>) {
    setNotice(null);
    change.mutate(action);
  }

  async function remove({ id, code }: Coupon) {
    if (await ask({ title: messages.confirmDelete(code), text: esAdmin.noUndo, confirm: messages.delete, cancel: esAdmin.cancel, danger: true })) {
      run(async () => deleteProblem(await deleteCoupon(id)));
    }
  }

  return (
    <>
      {dialog}
      <title>{`${messages.title} · ${esAdmin.title}`}</title>
      <ScreenTitle screen="coupons">{messages.title}</ScreenTitle>
      <section className="admin-section" aria-labelledby={newTitleId}>
        <h2 id={newTitleId}>{messages.newCoupon}</h2>
        <CouponForm
          initial={null}
          submitLabel={messages.create}
          onSubmit={createCoupon}
          onSaved={() => void reload()}
        />
      </section>
      <Feedback notice={notice} />
      {coupons.isPending && <ListSkeleton />}
      {coupons.isError && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <Button onClick={() => void coupons.refetch()}>
            {esAdmin.retry}
          </Button>
        </div>
      )}
      {coupons.data?.length === 0 && <ListEmpty>{messages.empty}</ListEmpty>}
      {coupons.data !== undefined && coupons.data.length > 0 && (
        <ul className="admin-list">
          {coupons.data.map((coupon) => (
            <CouponRow
              key={coupon.id}
              coupon={coupon}
              scopeNames={scopeNames}
              busy={change.isPending}
              onSaved={() => {
                setNotice({ kind: 'ok', text: esAdmin.saved });
                void reload();
              }}
              onToggleActive={() => {
                run(async () => ((await setCouponActive(coupon.id, !coupon.active)) ? null : messages.notFound));
              }}
              onDelete={() => {
                void remove(coupon);
              }}
            />
          ))}
        </ul>
      )}
    </>
  );
}
