import { useAsked } from '../../components/ui/useAsked.ts';
import { useConfirm } from '../../components/ui/useConfirm.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { NoStockDialog, type NoStockQuestion } from './NoStockDialog.tsx';
import { MAX_PRODUCT_SEARCH } from './productSearch.ts';
import type { ProductSummary } from './productsApi.ts';

const messages = esAdmin.noStock;

type Publishable = Pick<ProductSummary, 'name' | 'inStock' | 'photoCount'>;

/** The Stock screen with that product, or with every sold-out one when there are several. */
function stockOf(lacking: readonly Publishable[]): string {
  const [only] = lacking;
  const filter: Record<string, string> =
    lacking.length === 1 && only !== undefined ? { buscar: only.name.slice(0, MAX_PRODUCT_SEARCH) } : { filtro: 'OUT' };
  return `/admin/stock?${new URLSearchParams(filter).toString()}`;
}

/**
 * What the panel asks before publishing (UC-06, T-E8-54), the same from the list, for several at once and on the
 * product's page. Stock and photos are recommended, never required.
 */
export function usePublishQuestion() {
  const { ask: confirm, dialog: confirming } = useConfirm();
  const { asked, ask } = useAsked<NoStockQuestion>();

  /** One product; asks nothing when it lacks neither stock nor photos. */
  async function askOne(product: Publishable): Promise<boolean> {
    const noPhotos = product.photoCount === 0;
    if (!product.inStock) {
      return ask({
        title: messages.title,
        lines: noPhotos ? [messages.text, messages.noPhotosEither] : [messages.text],
        stockTo: stockOf([product]),
      });
    }
    return !noPhotos || confirm(messages.noPhotos);
  }

  /** The chosen ones, of which only the hidden are published; it always asks. */
  async function askMany(chosen: readonly ProductSummary[]): Promise<boolean> {
    const products = chosen.filter((product) => !product.published);
    const others = {
      noPrice: products.filter((product) => !product.priced).length,
      noPhotos: products.filter((product) => product.priced && product.photoCount === 0).length,
    };
    if (products.every((product) => product.inStock)) {
      return confirm(esAdmin.productList.bulk.confirmPublish(products.length, others));
    }
    const lacking = chosen.filter((product) => !product.inStock);
    const already = chosen.length - products.length;
    return ask({
      title: chosen.length === 1 ? messages.title : messages.titleMany(lacking.length, chosen.length),
      lines: [
        lacking.length === 1 ? messages.text : messages.textMany,
        ...esAdmin.productList.bulk.alsoLacking(others),
        ...(already > 0 ? [messages.already(already)] : []),
      ],
      stockTo: stockOf(lacking),
    });
  }

  const dialog =
    asked === null ? (
      confirming
    ) : (
      <NoStockDialog
        {...asked.question}
        onPublish={() => {
          asked.answer(true);
        }}
        onCancel={() => {
          asked.answer(false);
        }}
      />
    );
  return { askOne, askMany, dialog };
}
