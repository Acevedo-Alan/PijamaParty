import { useState } from 'react';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { centsToPesosInput, parsePesos } from './adminInput.ts';
import type { Notice } from './Feedback.tsx';
import {
  updateProduct,
  updateVariant,
  type AdminProduct,
  type AdminVariant,
  type DetailsField,
  type ProductDetails,
  type VariantAnswer,
} from './productsApi.ts';
import { useStoreProduct } from './useAdminProduct.ts';
import { inDisplayOrder } from './variantOrder.ts';

const messages = esAdmin.productForm;

/** The price field's text of a variant with nothing typed over it. */
function storedText({ priceCents }: AdminVariant): string {
  return priceCents === null ? '' : centsToPesosInput(priceCents);
}

function variantNotice(answer: VariantAnswer): Notice {
  switch (answer.status) {
    case 'saved':
      return { kind: 'ok', text: esAdmin.saved };
    case 'lastActivePricedVariant':
      return { kind: 'error', text: esAdmin.variants.lastActivePriced };
    case 'invalidPrice':
      return { kind: 'error', text: esAdmin.variants.priceOutOfRange };
    case 'notFound':
      return { kind: 'error', text: esAdmin.variants.notFound };
  }
}

/**
 * What is typed on a product's page and not saved yet (UC-06, T-E8-38): the details and the price of each variant, on
 * top of the product as the server has it. "Guardar cambios" saves all of it; the preview (UC-50) reads it. Only what
 * was typed is kept, so a product read again never looks edited.
 */
export function useProductEditor(product: AdminProduct) {
  const store = useStoreProduct();
  const [edits, setEdits] = useState<Partial<ProductDetails>>({});
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [invalid, setInvalid] = useState<DetailsField[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [variantNotices, setVariantNotices] = useState<Record<string, Notice | null>>({});
  const [saving, setSaving] = useState(false);
  const [pricesInFlight, setPricesInFlight] = useState(0);

  const { categoryId, name, description, material, season, audience } = product;
  const stored: ProductDetails = { categoryId, name, description, material, season, audience };
  const details: ProductDetails = { ...stored, ...edits };
  const detailsUnsaved = (Object.keys(stored) as (keyof ProductDetails)[]).some((key) => details[key] !== stored[key]);

  const priceText = (variant: AdminVariant) => prices[variant.id] ?? storedText(variant);

  function priceUnsaved(variant: AdminVariant): boolean {
    const typed = priceText(variant).trim();
    if (typed === storedText(variant)) {
      return false;
    }
    const cents = parsePesos(typed);
    return cents === null || cents !== variant.priceCents;
  }

  function noteVariant(id: string, next: Notice | null) {
    setVariantNotices((last) => ({ ...last, [id]: next }));
  }

  /** Whether the change was saved; its row says how it went. */
  async function changeVariant(variant: AdminVariant, change: { priceCents: number } | { active: boolean }) {
    noteVariant(variant.id, null);
    try {
      const answer = await updateVariant(variant.id, change);
      if (answer.status === 'saved') {
        store(answer.product);
      }
      noteVariant(variant.id, variantNotice(answer));
      return answer.status === 'saved';
    } catch {
      noteVariant(variant.id, { kind: 'error', text: esAdmin.actionError });
      return false;
    }
  }

  async function savePrice(variant: AdminVariant): Promise<boolean> {
    const typed = priceText(variant);
    const priceCents = parsePesos(typed);
    if (priceCents === null) {
      noteVariant(variant.id, { kind: 'error', text: esAdmin.variants.priceInvalid });
      return false;
    }
    setPricesInFlight((count) => count + 1);
    const saved = await changeVariant(variant, { priceCents });
    setPricesInFlight((count) => count - 1);
    if (saved) {
      // What was typed meanwhile stays.
      setPrices((last) =>
        last[variant.id] === typed ? Object.fromEntries(Object.entries(last).filter(([id]) => id !== variant.id)) : last,
      );
    }
    return saved;
  }

  async function saveDetails(): Promise<Notice | null> {
    const answer = await updateProduct(product.id, details);
    setInvalid(answer.status === 'invalid' ? answer.fields : []);
    switch (answer.status) {
      case 'saved':
        store(answer.product);
        // The server trims the texts: what was sent is the stored one now, and what was typed meanwhile stays.
        setEdits((last) =>
          Object.fromEntries(
            Object.entries(last).filter(([key, value]) => value !== details[key as keyof ProductDetails]),
          ),
        );
        return null;
      case 'slugAlreadyUsed':
        return { kind: 'error', text: messages.slugUsed(answer.slug) };
      case 'invalid':
        return { kind: 'error', text: messages.invalid };
      case 'notFound':
        return { kind: 'error', text: esAdmin.productEdit.notFound };
    }
  }

  /** Saves everything typed: the details, then each price. What fails stays as typed, and says why. */
  async function save() {
    if (saving) {
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const refused = detailsUnsaved ? await saveDetails() : null;
      let pricesSaved = true;
      for (const variant of inDisplayOrder(product).filter(priceUnsaved)) {
        pricesSaved = (await savePrice(variant)) && pricesSaved;
      }
      setNotice(
        refused ??
          (pricesSaved
            ? { kind: 'ok', text: esAdmin.saved }
            : { kind: 'error', text: esAdmin.productEdit.pricesPending }),
      );
    } catch {
      setNotice({ kind: 'error', text: esAdmin.actionError });
    } finally {
      setSaving(false);
    }
  }

  return {
    product,
    details,
    invalid,
    notice,
    saving,
    /** Something typed is on its way to the server, with "Guardar cambios" or from a price's own row. */
    inFlight: saving || pricesInFlight > 0,
    unsaved: detailsUnsaved || product.variants.some(priceUnsaved),
    changeDetails: (next: Partial<ProductDetails>) => {
      setNotice(null);
      setEdits((last) => ({ ...last, ...next }));
    },
    priceText,
    priceUnsaved,
    /** The price typed, or the stored one while what is typed is not an amount. */
    priceOf: (variant: AdminVariant) => parsePesos(priceText(variant)) ?? variant.priceCents,
    typePrice: (variant: AdminVariant, text: string) => {
      setNotice(null);
      setPrices((last) => ({ ...last, [variant.id]: text }));
    },
    variantNotice: (variant: AdminVariant) => variantNotices[variant.id] ?? null,
    savePrice,
    setActive: (variant: AdminVariant, active: boolean) => changeVariant(variant, { active }),
    save,
  };
}

export type ProductEditor = ReturnType<typeof useProductEditor>;
