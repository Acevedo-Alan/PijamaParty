import type { ListedProduct } from '../catalog/catalogApi.ts';
import { displayProductName } from '../catalog/displayText.ts';
import type { DetailImage, DetailVariant, ProductDetail, SizeGuide } from '../catalog/productDetailApi.ts';
import { galleryFor } from '../catalog/variantSelection.ts';
import type { Category } from './categoriesApi.ts';
import type { AdminImage, AdminProduct, AdminVariant, ProductDetails } from './productsApi.ts';

/** What the preview draws from (UC-50): the stored product with the values still being typed over it. */
export interface PreviewSource {
  product: AdminProduct;
  details: ProductDetails;
  /** The price as typed when it is an amount, or the stored one; null without either. */
  priceOf: (variant: AdminVariant) => number | null;
  /** The available units by variant id; a variant that is not there has none. */
  stock: Record<string, number>;
  category: Category | undefined;
  sizeGuide: SizeGuide | null;
}

/** The variants a shopper would see: active and with a price, as the public page lists them (UC-03). */
function sellableVariants({ product, priceOf, stock }: PreviewSource): DetailVariant[] {
  return product.variants.flatMap((variant) => {
    const priceCents = priceOf(variant);
    return !variant.active || priceCents === null
      ? []
      : [
          {
            id: variant.id,
            sku: variant.sku,
            size: variant.size,
            color: variant.color,
            priceCents,
            available: Math.max(0, stock[variant.id] ?? 0),
          },
        ];
  });
}

/** The largest file of a photo: the last of its srcset, which goes from the smallest up (catalogApi.ts, toImage). */
function largestFile({ src, srcSet }: AdminImage['image']): string {
  return srcSet.split(', ').at(-1)?.split(' ')[0] ?? src;
}

/** The product's page as a shopper would see it, in memory: the same shape GET /api/catalog/products/{slug} gives. */
export function toPreviewDetail(source: PreviewSource, noName: string): ProductDetail {
  const { product, details, category, sizeGuide } = source;
  const variants = sellableVariants(source);
  const colors = product.colors.filter((color) => variants.some((variant) => variant.color === color));
  const images = product.images.flatMap<DetailImage>(({ color, sizeTable, image }) =>
    color !== null && !colors.includes(color) ? [] : [{ ...image, color, sizeTable, largeSrc: largestFile(image) }],
  );
  const name = details.name.trim();
  return {
    id: product.id,
    slug: product.slug,
    name: name === '' ? noName : displayProductName(name),
    category: { slug: category?.slug ?? '', name: category?.name ?? '' },
    description: details.description.trim(),
    material: details.material.trim(),
    season: details.season,
    fromPriceCents: variants.length === 0 ? 0 : Math.min(...variants.map((variant) => variant.priceCents)),
    sizes: product.sizes.filter((size) => variants.some((variant) => variant.size === size)),
    colors,
    variants,
    images,
    sizeGuide,
  };
}

/**
 * The same product as its card in the listing (UC-01); null while no variant is for sale, as the listing leaves it
 * out. Whether it is "Nuevo" depends on the date it was created, which the back office does not have here.
 */
export function toPreviewCard(detail: ProductDetail): ListedProduct | null {
  const { slug, name, variants, sizes, colors, fromPriceCents } = detail;
  if (variants.length === 0) {
    return null;
  }
  const inStock = variants.filter((variant) => variant.available > 0);
  const [image = null, secondImage = null] = galleryFor(detail.images, null).filter((photo) => !photo.sizeTable);
  return {
    slug,
    name,
    image,
    secondImage,
    fromPriceCents,
    priceVaries: variants.some((variant) => variant.priceCents !== fromPriceCents),
    soldOut: inStock.length === 0,
    availableUnits: inStock.reduce((units, variant) => units + variant.available, 0),
    colors: colors.filter((color) => inStock.some((variant) => variant.color === color)),
    sizes: sizes.map((size) => ({ size, inStock: inStock.some((variant) => variant.size === size) })),
    isNew: false,
  };
}
