import { api } from '../../api/client.ts';
import { toImage, type ListingImage } from './catalogApi.ts';

/** GET /api/home/adults-photo: the photo chosen for the "Adultos" card (UC-32), or null when it keeps the store's own. */
export async function fetchAdultsPhoto(signal?: AbortSignal): Promise<ListingImage | null> {
  const { data, response } = await api.GET('/api/home/adults-photo', { signal: signal ?? null });
  if (response.status === 204) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Photo of the adults failed with status ${String(response.status)}`);
  }
  return toImage(data);
}

export const adultsPhotoKey = ['adultsPhoto'] as const;
