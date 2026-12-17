/**
 * data/obf-photos.json: EAN → address of the selected front photo on Open Beauty Facts. Found once
 * by `pnpm catalog:fetch-obf-photos`, applied to any database by `pnpm catalog:attach-images`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isValidEan, normalizeEan } from '@dermamind/scoring';
import {
  OBF_PHOTO_LICENSE,
  OBF_PHOTO_SOURCE,
  OBF_PRODUCT_PAGE,
} from '../../apps/api/src/catalog/product-writer';
import type { PrismaClient } from '../../apps/api/src/generated/prisma/client';
import { OBF_IMAGE_PREFIX } from './build';

export type ObfPhotos = Record<string, string>;

export function readObfPhotos(path: string): ObfPhotos {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as ObfPhotos) : {};
}

export function writeObfPhotos(path: string, photos: ObfPhotos): void {
  const sorted = Object.fromEntries(Object.entries(photos).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(path, `${JSON.stringify(sorted, null, 1)}\n`);
}

/**
 * Front photos from one API answer. Matched by EAN only: a record whose code we did not ask for is
 * ignored, and so is an address outside the Open Beauty Facts image server.
 */
export function photosFromSearch(asked: readonly string[], body: unknown): ObfPhotos {
  const wanted = new Set(asked);
  const products = (body as { products?: { code?: unknown; image_front_url?: unknown }[] })
    ?.products;
  if (!Array.isArray(products)) throw new Error('Unexpected Open Beauty Facts answer');
  const photos: ObfPhotos = {};
  for (const p of products) {
    const ean = typeof p.code === 'string' ? normalizeEan(p.code) : '';
    const url = p.image_front_url;
    if (!wanted.has(ean) || !isValidEan(ean)) continue;
    if (typeof url === 'string' && url.startsWith(OBF_IMAGE_PREFIX)) photos[ean] = url;
  }
  return photos;
}

/** Writes address + credit to every catalogue row with one of the codes; users' rows stay. */
export async function applyObfPhotos(prisma: PrismaClient, photos: ObfPhotos): Promise<number> {
  const eans = Object.keys(photos);
  return prisma.$executeRaw`
    UPDATE products p SET image_url = v.url, photo_source = ${OBF_PHOTO_SOURCE},
      photo_license = ${OBF_PHOTO_LICENSE}, photo_source_url = ${OBF_PRODUCT_PAGE} || v.ean
    FROM unnest(${eans}::text[], ${Object.values(photos)}::text[]) AS v(ean, url)
    WHERE p.barcode = v.ean AND p.source <> 'user'
      AND (p.image_url IS DISTINCT FROM v.url OR p.photo_source_url IS NULL)`;
}
