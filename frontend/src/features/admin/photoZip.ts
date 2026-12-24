/**
 * UC-48: reads a .zip with one folder per product, in the browser. Only its index (the central directory) and the
 * photo being uploaded are in memory, never the whole file. What the zip states about itself is not trusted: a photo
 * stops being unpacked as soon as it exceeds its stated size, and its size and checksum must match.
 */
export const ZIP_LIMITS = {
  zipBytes: 2 * 1024 ** 3,
  entries: 3000,
  photos: 1000,
  unpackedBytes: 2 * 1024 ** 3,
  photoBytes: 30 * 1024 ** 2,
  /** 3000 entries with long names are far below this. */
  indexBytes: 8 * 1024 ** 2,
} as const;

export type ZipLimits = { [Name in keyof typeof ZIP_LIMITS]: number };

export type FileRefusal =
  | 'UNSAFE_PATH'
  | 'NO_FOLDER'
  | 'ENCRYPTED'
  | 'UNSUPPORTED_COMPRESSION'
  | 'TOO_LARGE'
  | 'NOT_A_PHOTO'
  | 'REPEATED'
  | 'DAMAGED';

export type ZipProblem = 'NOT_A_ZIP' | 'ZIP_TOO_LARGE' | 'TOO_MANY_FILES' | 'TOO_MANY_PHOTOS' | 'UNPACKS_TOO_LARGE' | 'NO_PHOTOS';

export interface RefusedFile {
  path: string;
  reason: FileRefusal;
}

export interface ZipPhoto {
  /** The Idempotency-Key it is uploaded with: the same file always has the same one, so importing it again finds it. */
  key: string;
  path: string;
  fileName: string;
  type: string;
  /** T-E1-33: named with "tabla", so it is uploaded as the size table. */
  sizeTable: boolean;
  /** Unpacks and checks the photo; throws {@link DamagedPhotoError}. */
  read(): Promise<File>;
}

export interface ZipFolder {
  name: string;
  /** In the order of their names, numbers by value; the size tables last. */
  photos: ZipPhoto[];
}

export type ZipReading =
  | { status: 'read'; folders: ZipFolder[]; refused: RefusedFile[] }
  | { status: 'refused'; problem: ZipProblem; refused: RefusedFile[] };

export class DamagedPhotoError extends Error {
  constructor() {
    super('The photo in the zip is damaged');
    this.name = 'DamagedPhotoError';
  }
}

interface Entry {
  path: string;
  flags: number;
  method: number;
  crc: number;
  packed: number;
  size: number;
  offset: number;
}

const END_SIGNATURE = 0x06054b50;
const INDEX_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const END_LENGTH = 22;
const INDEX_LENGTH = 46;
const LOCAL_LENGTH = 30;
const MAX_COMMENT = 0xffff;
const ENCRYPTED_FLAG = 0x1;
const UTF8_FLAG = 0x800;
const STORED = 0;
const DEFLATED = 8;
/** Enough for the first bytes of every accepted format. */
const SNIFF_BYTES = 12;
/** The longest name a file system allows; the server also bounds the folder names it takes. */
const MAX_SEGMENT = 255;
const NAMES = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

/** CP850, the upper half: how Windows writes accents in a zip that does not say it is UTF-8. */
const CP850 =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0';

function decodeName(bytes: Uint8Array, utf8: boolean): string {
  try {
    // macOS writes UTF-8 without saying so, and text of another encoding is almost never valid UTF-8.
    return new TextDecoder('utf-8', { fatal: !utf8 }).decode(bytes);
  } catch {
    return Array.from(bytes, (byte) => (byte < 0x80 ? String.fromCharCode(byte) : (CP850[byte - 0x80] ?? '?'))).join('');
  }
}

async function bytesOf(file: Blob, start: number, end: number): Promise<DataView<ArrayBuffer>> {
  return new DataView(await file.slice(start, end).arrayBuffer());
}

/** Where the index is, from the record at the end of the file; null when it is not a zip this reads (or a zip64). */
async function findIndex(file: Blob): Promise<{ entries: number; offset: number; length: number } | null> {
  const start = Math.max(0, file.size - END_LENGTH - MAX_COMMENT);
  const tail = await bytesOf(file, start, file.size);
  for (let at = tail.byteLength - END_LENGTH; at >= 0; at--) {
    if (tail.getUint32(at, true) === END_SIGNATURE && at + END_LENGTH + tail.getUint16(at + 20, true) === tail.byteLength) {
      const index = { entries: tail.getUint16(at + 10, true), length: tail.getUint32(at + 12, true), offset: tail.getUint32(at + 16, true) };
      return index.offset + index.length <= start + at ? index : null;
    }
  }
  return null;
}

/** The entries of the index; null when it is cut or does not hold the ones it states. */
function parseIndex(index: DataView<ArrayBuffer>, count: number): Entry[] | null {
  const entries: Entry[] = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (at + INDEX_LENGTH > index.byteLength || index.getUint32(at, true) !== INDEX_SIGNATURE) {
      return null;
    }
    const nameLength = index.getUint16(at + 28, true);
    const next = at + INDEX_LENGTH + nameLength + index.getUint16(at + 30, true) + index.getUint16(at + 32, true);
    if (next > index.byteLength) {
      return null;
    }
    const flags = index.getUint16(at + 8, true);
    entries.push({
      path: decodeName(new Uint8Array(index.buffer, at + INDEX_LENGTH, nameLength), (flags & UTF8_FLAG) !== 0)
        .replaceAll('\\', '/')
        .normalize('NFC'),
      flags,
      method: index.getUint16(at + 10, true),
      crc: index.getUint32(at + 16, true),
      packed: index.getUint32(at + 20, true),
      size: index.getUint32(at + 24, true),
      offset: index.getUint32(at + 42, true),
    });
    at = next;
  }
  return entries;
}

/** Files the operating system leaves in a zip, which nobody chose. */
function isSystemFile(segments: string[]): boolean {
  const name = segments.at(-1) ?? '';
  return segments[0] === '__MACOSX' || name.startsWith('._') || /^(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(name);
}

function isUnsafe(path: string, segments: string[]): boolean {
  return (
    path.startsWith('/') ||
    /^[a-z]:/i.test(path) ||
    // eslint-disable-next-line no-control-regex
    /[\u0000-\u001f\u007f]/.test(path) ||
    segments.some((segment) => segment === '' || segment === '.' || segment === '..' || segment.length > MAX_SEGMENT)
  );
}

/** The photo's type by its first bytes, as the server recognizes it (UC-06); its extension is not looked at. */
function photoType(start: Uint8Array): string | null {
  const text = String.fromCharCode(...start);
  if (text.startsWith('\xff\xd8\xff')) {
    return 'image/jpeg';
  }
  if (text.startsWith('\x89PNG\r\n\x1a\n')) {
    return 'image/png';
  }
  return text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP' ? 'image/webp' : null;
}

let crcTable: Uint32Array | undefined;

export function crc32(bytes: Uint8Array): number {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, n) => {
    let value = n;
    for (let bit = 0; bit < 8; bit++) {
      value = (value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    return value;
  });
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * The first {@code wanted} bytes of an entry, or fewer when it ends before. It never keeps more than one chunk past
 * them, whatever the entry unpacks to.
 */
async function unpack(file: Blob, entry: Entry, wanted: number): Promise<Uint8Array<ArrayBuffer>> {
  const local = await bytesOf(file, entry.offset, entry.offset + LOCAL_LENGTH);
  if (local.byteLength < LOCAL_LENGTH || local.getUint32(0, true) !== LOCAL_SIGNATURE) {
    throw new DamagedPhotoError();
  }
  const start = entry.offset + LOCAL_LENGTH + local.getUint16(26, true) + local.getUint16(28, true);
  if (start + entry.packed > file.size) {
    throw new DamagedPhotoError();
  }
  const packed = file.slice(start, start + entry.packed);
  if (entry.method === STORED) {
    return new Uint8Array(await packed.slice(0, wanted).arrayBuffer());
  }
  const reader = packed.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const result = new Uint8Array(wanted);
  let length = 0;
  try {
    while (length < wanted) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      const part = value.subarray(0, wanted - length);
      result.set(part, length);
      length += part.length;
    }
  } catch {
    throw new DamagedPhotoError();
  } finally {
    // Stops the decompression of what was not asked for.
    reader.cancel().catch(() => undefined);
  }
  return result.subarray(0, length);
}

async function readPhoto(file: Blob, entry: Entry, fileName: string, type: string): Promise<File> {
  // One byte more than stated tells an entry that unpacks to more.
  const bytes = await unpack(file, entry, entry.size + 1);
  if (bytes.length !== entry.size || crc32(bytes) !== entry.crc) {
    throw new DamagedPhotoError();
  }
  return new File([bytes], fileName, { type });
}

/** A UUID made of the photo's checksum and size: which file it is, without unpacking it. */
function keyOf({ crc, size }: Entry): string {
  const digits = (value: number) => value.toString(16).padStart(8, '0');
  const length = digits(size);
  return `${digits(crc)}-${length.slice(0, 4)}-${length.slice(4)}-0000-000000000000`;
}

/** UC-48 (T-E1-33): the file names that say a photo is the product's size table, such as `tabla.jpg` or `Tabla talles 2.png`. */
function isSizeTable(fileName: string): boolean {
  return /tabla/i.test(fileName);
}

function refusalOf(entry: Entry, segments: string[], limits: ZipLimits): FileRefusal | null {
  if (isUnsafe(entry.path, segments)) {
    return 'UNSAFE_PATH';
  }
  if (segments.length < 2) {
    return 'NO_FOLDER';
  }
  if ((entry.flags & ENCRYPTED_FLAG) !== 0) {
    return 'ENCRYPTED';
  }
  if (entry.method !== STORED && entry.method !== DEFLATED) {
    return 'UNSUPPORTED_COMPRESSION';
  }
  return entry.size > limits.photoBytes ? 'TOO_LARGE' : null;
}

export async function readPhotoZip(file: Blob, limits: ZipLimits = ZIP_LIMITS): Promise<ZipReading> {
  const refused: RefusedFile[] = [];
  const no = (problem: ZipProblem): ZipReading => ({ status: 'refused', problem, refused });
  if (file.size > limits.zipBytes) {
    return no('ZIP_TOO_LARGE');
  }
  const index = await findIndex(file);
  if (index === null) {
    return no('NOT_A_ZIP');
  }
  if (index.entries > limits.entries || index.length > limits.indexBytes) {
    return no('TOO_MANY_FILES');
  }
  const entries = parseIndex(await bytesOf(file, index.offset, index.offset + index.length), index.entries);
  if (entries === null) {
    return no('NOT_A_ZIP');
  }
  if (entries.reduce((total, entry) => total + entry.size, 0) > limits.unpackedBytes) {
    return no('UNPACKS_TOO_LARGE');
  }

  const folders = new Map<string, ZipFolder>();
  let photos = 0;
  for (const entry of entries) {
    const segments = entry.path.split('/');
    if (entry.path.endsWith('/') || isSystemFile(segments)) {
      continue;
    }
    let reason = refusalOf(entry, segments, limits);
    let type: string | null = null;
    if (reason === null) {
      try {
        type = photoType(await unpack(file, entry, SNIFF_BYTES));
        reason = type === null ? 'NOT_A_PHOTO' : null;
      } catch {
        reason = 'DAMAGED';
      }
    }
    const fileName = segments.at(-1) ?? '';
    const folderName = segments.at(-2) ?? '';
    const key = keyOf(entry);
    const folder = folders.get(folderName) ?? { name: folderName, photos: [] };
    if (reason === null && folder.photos.some((photo) => photo.key === key)) {
      reason = 'REPEATED';
    }
    if (reason !== null || type === null) {
      refused.push({ path: entry.path, reason: reason ?? 'NOT_A_PHOTO' });
      continue;
    }
    if (++photos > limits.photos) {
      return no('TOO_MANY_PHOTOS');
    }
    const photo = type;
    folder.photos.push({ key, path: entry.path, fileName, type, sizeTable: isSizeTable(fileName), read: () => readPhoto(file, entry, fileName, photo) });
    folders.set(folderName, folder);
  }
  if (photos === 0) {
    return no('NO_PHOTOS');
  }
  const sorted = [...folders.values()].sort((a, b) => NAMES.compare(a.name, b.name));
  for (const folder of sorted) {
    // The size tables go last, as the server keeps them.
    folder.photos.sort((a, b) => Number(a.sizeTable) - Number(b.sizeTable) || NAMES.compare(a.fileName, b.fileName));
  }
  return { status: 'read', folders: sorted, refused };
}
