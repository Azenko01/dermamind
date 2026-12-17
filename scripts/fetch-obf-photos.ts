/**
 * Finds the front photos of our products on Open Beauty Facts (CC BY-SA), by EAN only.
 *
 *   pnpm catalog:fetch-obf-photos   then   pnpm catalog:attach-images
 *
 * Asks only about codes without a photo. One request at a time, 100 codes each, under the API limit
 * of 10 searches a minute. Addresses go to data/obf-photos.json. For our own (curated) catalogue the
 * photo is also copied to data/images/<EAN>-obf.jpg; the thousands of OBF products keep just the
 * address — OBF asks not to download images in bulk, and they would not fit in the repository.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { isValidEan } from '@dermamind/scoring';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../apps/api/src/generated/prisma/client';
import { loadDatabaseUrl, USER_AGENT } from './catalog/download';
import { imageType } from './catalog/images';
import { photosFromSearch, readObfPhotos, writeObfPhotos } from './catalog/obf-photos';

const root = resolve(__dirname, '..');
const manifest = resolve(root, 'data/obf-photos.json');
const API = 'https://world.openbeautyfacts.org/api/v2/search';
const BATCH = 100;
const SEARCH_DELAY_MS = 7_000;
const IMAGE_DELAY_MS = 1_000;
const ATTEMPTS = 4;

/** One GET with a growing pause after 429 / 5xx / network errors, as the OBF docs ask. */
async function get(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(60_000),
    }).catch((err: unknown) => err as Error);
    if (res instanceof Response) {
      if (res.ok) return res;
      if (res.status !== 429 && res.status < 500) throw new Error(`HTTP ${res.status}: ${url}`);
    }
    const reason = res instanceof Response ? `HTTP ${res.status}` : res.message;
    if (attempt === ATTEMPTS) throw new Error(`${reason} after ${ATTEMPTS} attempts`);
    const wait = 15_000 * 2 ** attempt;
    console.log(`  ${reason}, waiting ${wait / 1000} s`);
    await sleep(wait);
  }
}

async function main(): Promise<void> {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: loadDatabaseUrl(root) }),
  });
  try {
    const photos = readObfPhotos(manifest);
    const rows = await prisma.product.findMany({
      where: { source: { not: 'user' }, barcode: { not: null }, ownImage: null },
      select: { barcode: true, source: true },
      orderBy: [{ source: 'asc' }, { barcode: 'asc' }],
    });
    const eans = rows.map((r) => r.barcode!).filter((e) => !photos[e] && isValidEan(e));
    console.log(`${eans.length} codes to look up`);
    let found = 0;
    for (let i = 0; i < eans.length; i += BATCH) {
      if (i) await sleep(SEARCH_DELAY_MS);
      const batch = eans.slice(i, i + BATCH);
      const query = `code=${batch.join(',')}&fields=code,image_front_url&lc=pl&page_size=${BATCH}`;
      const hits = photosFromSearch(batch, await (await get(`${API}?${query}`)).json());
      Object.assign(photos, hits);
      found += Object.keys(hits).length;
      writeObfPhotos(manifest, photos); // an interrupted run continues from here
      if ((i / BATCH) % 10 === 0) console.log(`… ${i + batch.length} checked, ${found} photos`);
    }

    let copied = 0;
    for (const { barcode } of rows.filter((r) => r.source === 'curated')) {
      const url = photos[barcode!];
      const file = resolve(root, 'data/images', `${barcode}-obf.jpg`);
      if (!url || existsSync(file)) continue;
      // the 400 px size: enough for the product screen, OBF asks not to take the full one needlessly
      const bytes = new Uint8Array(await (await get(url)).arrayBuffer());
      if (imageType(bytes) !== 'jpeg') throw new Error(`Not a JPEG: ${url}`);
      writeFileSync(file, bytes);
      copied++;
      await sleep(IMAGE_DELAY_MS);
    }
    console.log(
      `${found} new photos (${Object.keys(photos).length} in data/obf-photos.json), ` +
        `${copied} copied to data/images/. Now run: pnpm catalog:attach-images`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
