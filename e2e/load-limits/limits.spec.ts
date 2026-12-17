import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { runK6 } from '../load/k6.ts';

/**
 * T-E6-14 on the 2 GB server: the heaviest moment the store can have, all at once. Fifty shoppers browsing, an
 * administrator uploading several photos of about 9 MB and 24 megapixels (the biggest a phone gives: the limit is
 * 10 MB), and the daily backup running (deploy/backup/backup.sh, restic in its 192 MB container). What counts is that
 * nothing is killed for memory and everything finishes; load-limits/run.sh samples every container's memory meanwhile.
 *
 * Environment: BIG_PHOTOS (a folder of JPEG files), BACKUP_ENV, ENV_FILE, COMPOSE_PROJECT_NAME and RESTIC_LOCAL_DIR
 * (what deploy/backup/lib.sh reads), PHASE_LOG (a file where the start and end of each phase are noted).
 */
const REPOSITORY = resolve(import.meta.dirname, '..', '..');
const PHOTOS = process.env.BIG_PHOTOS ?? '';
const PHASES = process.env.PHASE_LOG ?? '';

function phase(name: string): void {
  if (PHASES !== '') {
    appendFileSync(PHASES, `${String(Date.now())} ${name}\n`);
  }
}

interface Upload {
  product: string;
  statuses: number[];
}

test('50 shoppers browse while 6 big photos are uploaded and a backup runs', async ({ browser }) => {
  test.skip(PHOTOS === '', 'BIG_PHOTOS is not set');
  const files = readdirSync(PHOTOS).filter((name) => name.endsWith('.jpg')).sort();
  expect(files.length).toBeGreaterThanOrEqual(6);

  const admin = await AdminApi.open(await adminContext(browser));
  await admin.setShippingCost('SANTA_FE', 500_000);
  // A catalog to browse, and a product for each photo.
  let category: ProductForSale['category'] | undefined;
  const products: ProductForSale[] = [];
  for (let n = 1; n <= 12; n++) {
    const product = await admin.createProductForSale({
      name: `Pijama límites ${String(n)}`, sizes: ['M', 'L'], colors: ['Azul'], priceCents: 1_500_000 + n * 100_000, stock: 50,
      ...(category === undefined ? {} : { category }),
    });
    category = product.category;
    products.push(product);
  }

  // The uploads go from a page of the back office, as its screen sends them: six at once.
  const context = await adminContext(browser);
  const page = await context.newPage();
  await page.goto('/');
  await page.evaluate(() => fetch('/api/admin/auth/me'));

  async function upload(productId: string, base64: string): Promise<number[]> {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 4; attempt++) {
      const status = await page.evaluate(
        async ({ path, data }) => {
          const csrf = document.cookie.split(';').map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith('XSRF-TOKEN='));
          const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
          const form = new FormData();
          form.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'photo.jpg');
          const response = await fetch(path, {
            method: 'POST',
            headers: {
              'Idempotency-Key': crypto.randomUUID(),
              ...(csrf === undefined ? {} : { 'X-XSRF-TOKEN': decodeURIComponent(csrf.slice('XSRF-TOKEN='.length)) }),
            },
            body: form,
          });
          return response.status;
        },
        { path: `/api/admin/catalog/products/${productId}/images`, data: base64 },
      );
      statuses.push(status);
      if (status !== 503) {
        return statuses;
      }
      // 503 with Retry-After is the answer when both conversions are busy and the wait ran out: the screen tries again.
      await page.waitForTimeout(5_000);
    }
    return statuses;
  }

  const photos = files.slice(0, 6).map((name) => readFileSync(join(PHOTOS, name)).toString('base64'));
  const uploads = async (): Promise<Upload[]> => {
    phase('uploads-start');
    const done = await Promise.all(
      photos.map(async (base64, index): Promise<Upload> => ({
        product: products[index]!.slug,
        statuses: await upload(products[index]!.id, base64),
      })),
    );
    phase('uploads-end');
    return done;
  };

  const backup = (): Promise<number> =>
    new Promise((done, fail) => {
      phase('backup-start');
      const child = spawn('bash', ['deploy/backup/backup.sh'], { cwd: REPOSITORY, stdio: 'inherit' });
      child.on('error', fail);
      child.on('close', (code) => {
        phase('backup-end');
        done(code ?? -1);
      });
    });

  phase('combined-start');
  const browsing = runK6('browse.ts', { DURATION: process.env.LOAD_DURATION ?? '2m' }).then(
    () => 'thresholds met',
    (error: unknown) => `thresholds MISSED: ${String(error)}`,
  );
  const afterTen = async <T>(work: () => Promise<T>, seconds: number): Promise<T> => {
    await new Promise((resume) => setTimeout(resume, seconds * 1000));
    return work();
  };
  const [browse, uploaded, backupCode] = await Promise.all([browsing, afterTen(uploads, 10), afterTen(backup, 15)]);
  phase('combined-end');

  console.log(`LIMITS browse: ${browse}`);
  console.log(`LIMITS uploads: ${JSON.stringify(uploaded.map((u) => u.statuses))}`);
  console.log(`LIMITS backup exit code: ${String(backupCode)}`);
  for (const result of uploaded) {
    expect(result.statuses.at(-1), `upload of ${result.product}: ${result.statuses.join(', ')}`).toBe(201);
  }
  expect(backupCode).toBe(0);
  expect(browse).toBe('thresholds met');
  execFileSync('docker', ['version', '--format', '{{.Server.Version}}'], { stdio: 'ignore' });
});
