/**
 * T-E6-28 (RNF-11): writes a Brotli (level 11) and a gzip (level 9) copy next to every text file of the build but the HTML, so
 * Caddy serves them as they are (`precompressed`, deploy/caddy/Caddyfile) instead of compressing on every request at
 * a lighter level. Brotli at its highest level is about 15% smaller than the zstd Caddy would make on the fly, on the
 * code and the stylesheet every first visit downloads before anything paints. Run by deploy/caddy/Dockerfile after
 * `npm run build`: `node scripts/precompress.ts [folder]` (default dist).
 */
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

/** Not the HTML: Caddy writes the nonce of each response in it (T-E3-43). */
const TEXT = new Set(['.js', '.css', '.svg', '.json', '.xml', '.txt', '.webmanifest', '.map']);
/** Below this a copy saves nothing worth a second file. */
const MIN_BYTES = 256;

function* files(folder: string): Generator<string> {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      yield* files(path);
    } else if (entry.isFile()) {
      yield path;
    }
  }
}

const root = resolve(process.argv[2] ?? 'dist');
let count = 0;
let plain = 0;
let brotli = 0;
for (const file of files(root)) {
  if (!TEXT.has(extname(file)) || statSync(file).size < MIN_BYTES) {
    continue;
  }
  const content = readFileSync(file);
  const br = brotliCompressSync(content, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
      [constants.BROTLI_PARAM_SIZE_HINT]: content.length,
    },
  });
  writeFileSync(`${file}.br`, br);
  writeFileSync(`${file}.gz`, gzipSync(content, { level: 9 }));
  count += 1;
  plain += content.length;
  brotli += br.length;
}
console.log(`precompressed ${String(count)} files: ${String(Math.round(plain / 1024))} kB -> ${String(Math.round(brotli / 1024))} kB (brotli)`);
