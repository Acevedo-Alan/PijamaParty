import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { jpgBytes, zipOf, type ZipFile } from '../../test/zip.ts';
import { DamagedPhotoError, readPhotoZip, ZIP_LIMITS, type ZipFolder, type ZipLimits, type ZipReading } from './photoZip.ts';

function zip(...files: ZipFile[]): Blob {
  return new Blob([zipOf(files)]);
}

function foldersOf(reading: ZipReading): ZipFolder[] {
  if (reading.status !== 'read') {
    throw new Error(`refused: ${reading.problem}`);
  }
  return reading.folders;
}

const luna = { path: 'pijama-luna/1.jpg', content: jpgBytes('luna') };

describe('zip of photos (UC-48)', () => {
  // jsdom's own have no stream().
  beforeAll(() => {
    vi.stubGlobal('Blob', NodeBlob);
    vi.stubGlobal('File', NodeFile);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('given a folder per product, when read, then its photos come by number and unpack to the same bytes', async () => {
    const reading = await readPhotoZip(
      zip(
        { path: 'fotos/', content: '' },
        { path: 'fotos/pijama-luna/10.jpg', content: jpgBytes('ten') },
        { path: 'fotos/pijama-luna/2.png', content: Buffer.from('\x89PNG\r\n\x1a\nrest', 'latin1'), stored: true },
        { path: 'Bata/a.webp', content: 'RIFF....WEBPrest' },
      ),
    );

    const folders = foldersOf(reading);
    expect(folders.map(({ name }) => name)).toEqual(['Bata', 'pijama-luna']);
    expect(folders[1]?.photos.map(({ fileName, type }) => [fileName, type])).toEqual([
      ['2.png', 'image/png'],
      ['10.jpg', 'image/jpeg'],
    ]);
    const file = await folders[1]?.photos[1]?.read();
    expect(new Uint8Array((await file?.arrayBuffer()) ?? new ArrayBuffer(0))).toEqual(new Uint8Array(jpgBytes('ten')));
    expect(file?.name).toBe('10.jpg');
  });

  it('given files named with "tabla", when read, then they are size tables and go last (T-E1-33)', async () => {
    const reading = await readPhotoZip(
      zip(
        { path: 'pijama-luna/1-tabla.jpg', content: jpgBytes('tabla') },
        { path: 'pijama-luna/2.jpg', content: jpgBytes('espalda') },
        { path: 'pijama-luna/Tabla de talles 2.png', content: jpgBytes('otra tabla') },
        { path: 'tabla/9.jpg', content: jpgBytes('foto de otro producto') },
      ),
    );

    const [luna, other] = foldersOf(reading);
    expect(luna?.photos.map(({ fileName, sizeTable }) => [fileName, sizeTable])).toEqual([
      ['2.jpg', false],
      ['1-tabla.jpg', true],
      ['Tabla de talles 2.png', true],
    ]);
    // Only the file's name counts, never the folder's.
    expect(other?.photos.map(({ sizeTable }) => sizeTable)).toEqual([false]);
  });

  it('given the same photo in two zips, when read, then it has the same UUID as key, and another photo another', async () => {
    const [first] = foldersOf(await readPhotoZip(zip(luna)));
    const [again] = foldersOf(await readPhotoZip(zip({ path: 'x/other.jpg', content: jpgBytes('luna'), stored: true })));
    const [other] = foldersOf(await readPhotoZip(zip({ ...luna, content: jpgBytes('sol') })));

    expect(first?.photos[0]?.key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(again?.photos[0]?.key).toBe(first?.photos[0]?.key);
    expect(other?.photos[0]?.key).not.toBe(first?.photos[0]?.key);
  });

  it.each<[string, ZipFile, string]>([
    ['a path that climbs', { path: '../luna/1.jpg', content: jpgBytes('x') }, 'UNSAFE_PATH'],
    ['a path that climbs from inside', { path: 'luna/../../1.jpg', content: jpgBytes('x') }, 'UNSAFE_PATH'],
    ['a path that climbs with backslashes', { path: 'luna\\..\\1.jpg', content: jpgBytes('x') }, 'UNSAFE_PATH'],
    ['an absolute path', { path: '/etc/1.jpg', content: jpgBytes('x') }, 'UNSAFE_PATH'],
    ['a drive', { path: 'C:/luna/1.jpg', content: jpgBytes('x') }, 'UNSAFE_PATH'],
    ['a control character', { path: 'luna/1\u0000.jpg', content: jpgBytes('x') }, 'UNSAFE_PATH'],
    ['a photo outside the folders', { path: '1.jpg', content: jpgBytes('x') }, 'NO_FOLDER'],
    ['a file with a password', { path: 'luna/1.jpg', content: jpgBytes('x'), flags: 0x801 }, 'ENCRYPTED'],
    ['another compression', { path: 'luna/1.jpg', content: jpgBytes('x'), method: 12 }, 'UNSUPPORTED_COMPRESSION'],
    ['a photo over 30 MB', { path: 'luna/1.jpg', content: jpgBytes('x'), size: ZIP_LIMITS.photoBytes + 1 }, 'TOO_LARGE'],
    ['a .jpg that is not one', { path: 'luna/1.jpg', content: '<script>' }, 'NOT_A_PHOTO'],
    ['an empty file', { path: 'luna/1.jpg', content: '' }, 'NOT_A_PHOTO'],
    ['the same photo again', { path: 'pijama-luna/copy.jpg', content: jpgBytes('luna') }, 'REPEATED'],
    ['data that does not unpack', { path: 'luna/1.jpg', content: Buffer.alloc(50, 0xff), stored: true, method: 8 }, 'DAMAGED'],
  ])('given %s, when read, then only that file is refused', async (_case, file, reason) => {
    const reading = await readPhotoZip(zip(luna, file));

    expect(foldersOf(reading)).toHaveLength(1);
    expect(reading.refused.map((refused) => refused.reason)).toEqual([reason]);
  });

  it('given a photo that unpacks to more than it states, when read, then it is damaged and never kept whole', async () => {
    const bomb = { path: 'luna/1.jpg', content: Buffer.concat([jpgBytes('x'), Buffer.alloc(20_000_000)]), size: 1000 };
    const [folder] = foldersOf(await readPhotoZip(zip(bomb)));

    await expect(folder?.photos[0]?.read()).rejects.toThrow(DamagedPhotoError);
  });

  it('given a wrong checksum, when the photo is unpacked, then it is damaged', async () => {
    const [folder] = foldersOf(await readPhotoZip(zip({ ...luna, crc: 7 })));

    await expect(folder?.photos[0]?.read()).rejects.toThrow(DamagedPhotoError);
  });

  it('given system files, when read, then they are skipped without a word', async () => {
    const reading = await readPhotoZip(
      zip(
        luna,
        { path: '__MACOSX/pijama-luna/._1.jpg', content: 'x' },
        { path: 'pijama-luna/.DS_Store', content: 'x' },
        { path: 'pijama-luna/Thumbs.db', content: 'x' },
      ),
    );

    expect(foldersOf(reading)[0]?.photos).toHaveLength(1);
    expect(reading.refused).toEqual([]);
  });

  it('given names written by Windows or macOS, when read, then the accents are right', async () => {
    const windows = Buffer.concat([Buffer.from('Ni'), Buffer.from([0xa4]), Buffer.from('os/1.jpg')]);
    const mac = Buffer.from('Remerón/1.jpg'.normalize('NFD'));
    const folders = foldersOf(
      await readPhotoZip(
        zip(
          { path: '', rawName: windows, content: jpgBytes('a') },
          { path: '', rawName: mac, content: jpgBytes('b') },
        ),
      ),
    );

    expect(folders.map(({ name }) => name)).toEqual(['Niños', 'Remerón'.normalize('NFC')]);
  });

  it('given a file that is not a zip, or a cut one, when read, then it is refused', async () => {
    const cut = zipOf([luna]);
    // The index states another signature.
    cut[cut.length - 22 - 46 - 17] = 0;

    for (const file of [new Blob(['not a zip']), new Blob([]), new Blob([cut])]) {
      expect(await readPhotoZip(file)).toMatchObject({ status: 'refused', problem: 'NOT_A_ZIP' });
    }
  });

  it('given a zip beyond a limit, when read, then nothing of it is taken', async () => {
    const two = zip(luna, { path: 'bata/1.jpg', content: jpgBytes('bata') });
    const problem = async (limits: Partial<ZipLimits>) => {
      const reading = await readPhotoZip(two, { ...ZIP_LIMITS, ...limits });
      return reading.status === 'refused' ? reading.problem : null;
    };

    expect(await problem({ zipBytes: 10 })).toBe('ZIP_TOO_LARGE');
    expect(await problem({ entries: 1 })).toBe('TOO_MANY_FILES');
    expect(await problem({ photos: 1 })).toBe('TOO_MANY_PHOTOS');
    expect(await problem({ unpackedBytes: 100 })).toBe('UNPACKS_TOO_LARGE');
    expect(await problem({})).toBeNull();
  });

  it('given no photo inside a folder, when read, then it says so with what was refused', async () => {
    expect(await readPhotoZip(zip({ path: '1.jpg', content: jpgBytes('x') }))).toEqual({
      status: 'refused',
      problem: 'NO_PHOTOS',
      refused: [{ path: '1.jpg', reason: 'NO_FOLDER' }],
    });
  });
});
