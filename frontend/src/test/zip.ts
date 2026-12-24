import { crc32, deflateRawSync } from 'node:zlib';

export interface ZipFile {
  path: string;
  content: Uint8Array | string;
  /** Stored as it is instead of deflated. */
  stored?: boolean;
  /** The name's bytes, when they are not UTF-8; the entry then does not say it is. */
  rawName?: Uint8Array;
  /** What the index states, when it lies. */
  size?: number;
  crc?: number;
  flags?: number;
  method?: number;
}

/** A .zip made in memory, able to lie as a hostile one would (UC-48). */
export function zipOf(files: ZipFile[]): Uint8Array<ArrayBuffer> {
  const parts: Buffer[] = [];
  const index: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const content = Buffer.from(file.content);
    const data = file.stored === true ? content : deflateRawSync(content);
    const name = Buffer.from(file.rawName ?? file.path);
    const method = file.method ?? (file.stored === true ? 0 : 8);
    const flags = file.flags ?? (file.rawName === undefined ? 0x800 : 0);
    const crc = file.crc ?? crc32(content);
    const size = file.size ?? content.length;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26);
    parts.push(local, name, data);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(flags, 8);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(size, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    index.push(entry, name);
    offset += 30 + name.length + data.length;
  }
  const directory = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, directory, end]));
}

/** The first bytes of a JPG, then `text`: a photo for whoever only looks at its type. */
export function jpgBytes(text: string): Uint8Array {
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(`${text} `.repeat(20))]);
}
