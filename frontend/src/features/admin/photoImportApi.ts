import { api } from '../../api/client.ts';
import type { components } from '../../api/schema.d.ts';
import { ensureSignedIn } from './adminSession.ts';
import type { ZipFolder, ZipPhoto } from './photoZip.ts';

type ProductResponse = components['schemas']['ImportProductResponse'];

export interface ImportProduct {
  id: string;
  name: string;
}

export interface MatchedFolder {
  folder: string;
  product: ImportProduct;
  toUpload: ZipPhoto[];
  alreadyUploaded: ZipPhoto[];
  /** Beyond the 8 photos of the product. */
  beyondLimit: ZipPhoto[];
}

export interface PhotoImportPreview {
  matched: MatchedFolder[];
  /** Folders that name no product. */
  unknown: { folder: string; photos: number }[];
  /** Folders of a product another folder already names. */
  repeated: { folder: string; product: ImportProduct }[];
  productsWithoutPhotos: ImportProduct[];
}

function toProduct(product: ProductResponse | undefined): ImportProduct {
  if (product?.id === undefined || product.name === undefined) {
    throw new Error('Incomplete product of an import');
  }
  return { id: product.id, name: product.name };
}

/** UC-48: asks the server which photos go to which product; nothing is uploaded. */
export async function previewPhotoImport(folders: ZipFolder[]): Promise<PhotoImportPreview> {
  const { data, response } = await api.POST('/api/admin/catalog/photo-imports/preview', {
    body: { folders: folders.map(({ name, photos }) => ({ name, photoKeys: photos.map((photo) => photo.key) })) },
  });
  ensureSignedIn(response);
  if (data === undefined) {
    throw new Error(`Photo import preview failed with status ${String(response.status)}`);
  }
  const preview: PhotoImportPreview = {
    matched: [],
    unknown: [],
    repeated: [],
    productsWithoutPhotos: (data.productsWithoutPhotos ?? []).map(toProduct),
  };
  for (const planned of data.folders ?? []) {
    const folder = folders.find(({ name }) => name === planned.name);
    if (folder === undefined) {
      continue;
    }
    // Kept in the order the server gives them.
    const photos = (keys: string[] | undefined) =>
      (keys ?? []).flatMap((key) => folder.photos.filter((photo) => photo.key === key));
    switch (planned.outcome) {
      case 'MATCHED':
        preview.matched.push({
          folder: folder.name,
          product: toProduct(planned.product),
          toUpload: photos(planned.toUpload),
          alreadyUploaded: photos(planned.alreadyUploaded),
          beyondLimit: photos(planned.beyondLimit),
        });
        break;
      case 'REPEATED_PRODUCT':
        preview.repeated.push({ folder: folder.name, product: toProduct(planned.product) });
        break;
      default:
        preview.unknown.push({ folder: folder.name, photos: folder.photos.length });
    }
  }
  return preview;
}
