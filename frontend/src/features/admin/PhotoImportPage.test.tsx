import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { signedIn, stubApi } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { DamagedPhotoError, readPhotoZip, type ZipPhoto, type ZipReading } from './photoZip.ts';
import { uploadTransport, type UploadReply } from './uploadTransport.ts';

// The zip reader has its own tests (photoZip.test.ts), on Node's own Blob and DecompressionStream.
vi.mock(import('./photoZip.ts'), async (original) => ({ ...(await original()), readPhotoZip: vi.fn() }));

const messages = esAdmin.photoImport;
const PREVIEW = 'POST /api/admin/catalog/photo-imports/preview';
const created: UploadReply = { status: 201, body: {} };

function photo(name: string, read?: ZipPhoto['read']): ZipPhoto {
  return {
    key: `key-${name}`,
    path: `pijama-luna/${name}`,
    fileName: name,
    type: 'image/jpeg',
    sizeTable: name.includes('tabla'),
    read: read ?? (() => Promise.resolve(new File([name], name, { type: 'image/jpeg' }))),
  };
}

const names = ['1.jpg', '2.jpg', '3.jpg', '4.jpg'];

function givenZip(photos: ZipPhoto[], more: Partial<Extract<ZipReading, { status: 'read' }>> = {}) {
  vi.mocked(readPhotoZip).mockResolvedValue({
    status: 'read',
    folders: [
      { name: 'pijama-luna', photos },
      { name: 'Otro', photos: [photo('9.jpg')] },
      { name: 'Pijama Luna', photos: [photo('8.jpg')] },
    ],
    refused: [{ path: 'pijama-luna/nota.txt', reason: 'NOT_A_PHOTO' }],
    ...more,
  });
}

function givenPlan(toUpload: string[], more: { alreadyUploaded?: string[]; beyondLimit?: string[] } = {}) {
  const product = { id: 'p-1', name: 'Pijama Luna' };
  const none = { toUpload: [], alreadyUploaded: [], beyondLimit: [] };
  return stubApi({
    'GET /api/admin/auth/me': signedIn,
    [PREVIEW]: answer(200, {
      folders: [
        { name: 'pijama-luna', outcome: 'MATCHED', product, ...none, toUpload: toUpload.map((name) => `key-${name}`), ...more },
        { name: 'Otro', outcome: 'UNKNOWN_PRODUCT', ...none },
        { name: 'Pijama Luna', outcome: 'REPEATED_PRODUCT', product, ...none },
      ],
      productsWithoutPhotos: [{ id: 'p-2', name: 'Bata' }],
    }),
  });
}

async function pickZip() {
  renderRoute('/admin/productos/importar-fotos');
  await userEvent.upload(await screen.findByLabelText(messages.file), new File(['zip'], 'fotos.zip', { type: 'application/zip' }));
}

describe('photo import (UC-48)', () => {
  beforeEach(() => {
    vi.mocked(readPhotoZip).mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given a zip, when picked, then the preview shows what goes where and nothing is uploaded yet', async () => {
    givenZip(names.map((name) => photo(name)));
    const api = givenPlan(['1.jpg', '2.jpg'], { alreadyUploaded: ['key-3.jpg'], beyondLimit: ['key-4.jpg'] });
    const send = vi.spyOn(uploadTransport, 'send');
    await pickZip();

    expect(await screen.findByText(messages.summary(2))).toBeInTheDocument();
    expect(screen.getByText(`${messages.toUpload(2)}: 1.jpg, 2.jpg`)).toBeInTheDocument();
    expect(screen.getByText(messages.alreadyUploaded(1))).toBeInTheDocument();
    expect(screen.getByText(`${messages.beyondLimit}: 4.jpg`)).toBeInTheDocument();
    expect(screen.getByText(messages.unknown(2))).toBeInTheDocument();
    expect(screen.getByText('Otro').closest('li')).toHaveTextContent(messages.unknownFolder(1));
    expect(screen.getByText(messages.refused(1))).toBeInTheDocument();
    expect(screen.getByText('pijama-luna/nota.txt').closest('li')).toHaveTextContent(messages.refusals.NOT_A_PHOTO);
    expect(screen.getByText(messages.withoutPhotos(1))).toBeInTheDocument();
    expect(screen.getByText('Bata')).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
    expect(api.callsTo(PREVIEW)[0]?.options.body).toMatchObject({
      folders: [{ name: 'pijama-luna', photoKeys: names.map((name) => `key-${name}`) }, { name: 'Otro' }, { name: 'Pijama Luna' }],
    });
  });

  it('given a size table, when previewed and imported, then the preview names it and it goes up marked (T-E1-33)', async () => {
    givenZip([photo('1.jpg'), photo('tabla.jpg')]);
    givenPlan(['1.jpg', 'tabla.jpg']);
    const send = vi.spyOn(uploadTransport, 'send').mockResolvedValue(created);
    await pickZip();

    expect(await screen.findByText(messages.sizeTableCount(1))).toBeInTheDocument();
    expect(screen.getByText(`${messages.sizeTables}: tabla.jpg`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: messages.confirm(2) }));

    await waitFor(() => {
      expect(send.mock.calls.map(([request]) => request.url)).toEqual([
        '/api/admin/catalog/products/p-1/images',
        '/api/admin/catalog/products/p-1/images?sizeTable=true',
      ]);
    });
  });

  it('given a photo the server refuses and a damaged one, when importing, then the others are uploaded', async () => {
    givenZip([
      photo('1.jpg'),
      photo('2.jpg'),
      photo('3.jpg', () => Promise.reject(new DamagedPhotoError())),
      photo('4.jpg'),
    ]);
    givenPlan(names);
    const send = vi
      .spyOn(uploadTransport, 'send')
      .mockResolvedValueOnce(created)
      .mockResolvedValueOnce({ status: 422, body: { problem: 'UNREADABLE' } })
      .mockResolvedValue({ status: 200, body: {} });
    await pickZip();
    await userEvent.click(await screen.findByRole('button', { name: messages.confirm(4) }));

    expect(await screen.findByText(messages.progress.unfinished(0, 2))).toBeInTheDocument();
    expect(screen.getByText(messages.count(2, 4))).toBeInTheDocument();
    expect(screen.getByText('Pijama Luna, 2.jpg').closest('li')).toHaveTextContent(esAdmin.photos.problems.UNREADABLE);
    expect(screen.getByText('Pijama Luna, 3.jpg').closest('li')).toHaveTextContent(messages.refusals.DAMAGED);
    expect(send.mock.calls.map(([request]) => [request.url, request.idempotencyKey])).toEqual(
      ['1.jpg', '2.jpg', '4.jpg'].map((name) => ['/api/admin/catalog/products/p-1/images', `key-${name}`]),
    );
    expect(screen.queryByRole('button', { name: messages.progress.retry(1) })).not.toBeInTheDocument();
  });

  it('given the connection down, when importing, then it pauses after 3 photos and goes on with the same keys', async () => {
    givenZip(names.map((name) => photo(name)));
    givenPlan(names);
    const send = vi.spyOn(uploadTransport, 'send').mockRejectedValue(new TypeError('Failed to fetch'));
    await pickZip();
    await userEvent.click(await screen.findByRole('button', { name: messages.confirm(4) }));

    const retry = await screen.findByRole('button', { name: messages.progress.retry(4) });
    expect(send).toHaveBeenCalledTimes(3);
    send.mockResolvedValue(created);
    await userEvent.click(retry);

    expect(await screen.findByText(messages.progress.done)).toBeInTheDocument();
    expect(send.mock.calls.slice(3).map(([request]) => request.idempotencyKey)).toEqual(names.map((name) => `key-${name}`));
  });

  it('given a busy server, when importing, then the photo is sent again by itself', async () => {
    const later = globalThis.setTimeout;
    // Only the 3 s before asking a busy server again are skipped.
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number) =>
      later(run, ms === 3000 ? 0 : ms)) as typeof setTimeout);
    givenZip([photo('1.jpg')]);
    givenPlan(['1.jpg']);
    const send = vi.spyOn(uploadTransport, 'send').mockResolvedValueOnce({ status: 503, body: {} }).mockResolvedValue(created);
    await pickZip();
    await userEvent.click(await screen.findByRole('button', { name: messages.confirm(1) }));

    expect(await screen.findByText(messages.progress.done)).toBeInTheDocument();
    expect(send).toHaveBeenCalledTimes(2);
  });

  /** Skips the waits before sending again and says how long they were. */
  function skipWaits(): number[] {
    const later = globalThis.setTimeout;
    const waits: number[] = [];
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms?: number) => {
      const isWait = ms !== undefined && [2000, 3000, 4000, 8000].includes(ms);
      if (isWait) {
        waits.push(ms);
      }
      return later(run, isWait ? 0 : ms);
    }) as typeof setTimeout);
    return waits;
  }

  it.each([500, 502, 504])('given a server that fails once with %i, when importing, then the same photo is sent again by itself', async (status) => {
    const waits = skipWaits();
    givenZip([photo('1.jpg')]);
    givenPlan(['1.jpg']);
    const send = vi.spyOn(uploadTransport, 'send').mockResolvedValueOnce({ status, body: {} }).mockResolvedValue(created);
    await pickZip();
    await userEvent.click(await screen.findByRole('button', { name: messages.confirm(1) }));

    expect(await screen.findByText(messages.progress.done)).toBeInTheDocument();
    expect(send.mock.calls.map(([request]) => request.idempotencyKey)).toEqual(['key-1.jpg', 'key-1.jpg']);
    expect(waits).toContain(2000);
  });

  it('given a server that keeps failing, when importing, then it is asked 4 times, each wait twice as long, and the photo can be sent again by hand', async () => {
    const waits = skipWaits();
    givenZip([photo('1.jpg')]);
    givenPlan(['1.jpg']);
    const send = vi.spyOn(uploadTransport, 'send').mockResolvedValue({ status: 500, body: {} });
    await pickZip();
    await userEvent.click(await screen.findByRole('button', { name: messages.confirm(1) }));

    expect(await screen.findByText(new RegExp(esAdmin.importQueue.serverFailed))).toBeInTheDocument();
    expect(send).toHaveBeenCalledTimes(4);
    expect(waits.filter((ms) => ms !== 3000)).toEqual([2000, 4000, 8000]);
  });

  it.each([422, 501])('given a %i, when importing, then the photo is not sent again by itself', async (status) => {
    givenZip([photo('1.jpg')]);
    givenPlan(['1.jpg']);
    const send = vi.spyOn(uploadTransport, 'send').mockResolvedValue({ status, body: { problem: 'UNREADABLE' } });
    await pickZip();
    await userEvent.click(await screen.findByRole('button', { name: messages.confirm(1) }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: messages.progress.stop })).not.toBeInTheDocument();
    });
    expect(send).toHaveBeenCalledOnce();
  });

  it('given an import running, when stopped, then the photo in flight ends and the rest wait', async () => {
    givenZip(names.map((name) => photo(name)));
    givenPlan(names);
    let finish: (reply: UploadReply) => void = () => undefined;
    const send = vi.spyOn(uploadTransport, 'send').mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await pickZip();
    await userEvent.click(await screen.findByRole('button', { name: messages.confirm(4) }));
    await userEvent.click(await screen.findByRole('button', { name: messages.progress.stop }));
    await waitFor(() => {
      expect(send).toHaveBeenCalledOnce();
    });
    finish(created);

    expect(await screen.findByText(messages.progress.unfinished(3, 0))).toBeInTheDocument();
    expect(send).toHaveBeenCalledOnce();
  });

  it('given a file that is not a zip, when dropped, then it says so and asks the server nothing', async () => {
    vi.mocked(readPhotoZip).mockResolvedValue({ status: 'refused', problem: 'NOT_A_ZIP', refused: [] });
    const api = givenPlan([]);
    renderRoute('/admin/productos/importar-fotos');
    const zone = (await screen.findByLabelText(messages.file)).closest<HTMLElement>('.drop-zone') ?? document.body;
    fireEvent.drop(zone, { dataTransfer: { types: ['Files'], files: [new File(['x'], 'x.zip')] } });

    expect(await screen.findByRole('alert')).toHaveTextContent(messages.problems.NOT_A_ZIP);
    expect(api.callsTo(PREVIEW)).toHaveLength(0);
  });
});
