/**
 * Products transcribed from package photos by the team (data/team-products.json). They are curated
 * like Sa.Sha's catalogue, but their ingredient lists are matched against the whole dictionary in
 * the database (OBF taxonomy, CosIng), and names we don't know stay unknown — never guessed.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { aliasKey, isValidEan, normalizeEan, type ObfCategory } from '@dermamind/scoring';
import {
  brandId,
  linkInci,
  loadInciDictionary,
  writeIngredients,
} from '../../apps/api/src/catalog/product-writer';
import type { PrismaClient } from '../../apps/api/src/generated/prisma/client';
import { photoStatus, type PhotoStatus } from './photo-status';
import { renderTeamReport } from './team-report';

export interface TeamProduct {
  /** photo pair it was read from ("dro12"), also the key of the idempotent import */
  id: string;
  brand: string;
  name: string;
  category: ObfCategory;
  /** as printed: "50 ml", "4,25 g", "4 ml + 7 ml"; null = not visible */
  size: string | null;
  ean: string | null;
  /** exactly as printed; null = unreadable or no photo of the list */
  inci: string | null;
  /**
   * Names for matching, only when the print can't be used as it is: raw-material blends
   * ("Glycerin/ Myristoyl Pentapeptide-17"), two formulas in one box, "A\B\C" translations.
   * Also undoes the producer's typos ("Furmaric").
   */
  inciNames?: string;
  notes: string[];
}

export interface TeamResult {
  product: TeamProduct;
  /** set = skipped */
  duplicateOf: string | null;
  known: number;
  unknown: string[];
  photo: PhotoStatus;
  /** the product's Open Beauty Facts page when the photo is from there */
  photoPage: string | null;
}

export const TEAM_PREFIX = 'team:';

/** "50 ml" → 50; grams and multi-part sizes have no single volume. */
export function volumeMl(size: string | null): number | null {
  const m = /^(\d+(?:[.,]\d+)?)\s*ml$/i.exec(size?.trim() ?? '');
  return m ? Number(m[1]!.replace(',', '.')) : null;
}

/** Mistakes in the file that must stop the import: a wrong EAN would show someone else's product. */
export function teamProblems(products: readonly TeamProduct[]): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const eans = new Map<string, string>();
  for (const p of products) {
    if (ids.has(p.id)) problems.push(`${p.id}: id użyte dwa razy`);
    ids.add(p.id);
    if (!p.brand.trim() || !p.name.trim()) problems.push(`${p.id}: brak marki lub nazwy`);
    if (!p.ean) continue;
    if (!isValidEan(normalizeEan(p.ean))) problems.push(`${p.id}: nieprawidłowy EAN ${p.ean}`);
    const other = eans.get(p.ean);
    if (other) problems.push(`${p.id}: EAN ${p.ean} ma już ${other}`);
    eans.set(p.ean, p.id);
  }
  return problems;
}

export const brandNameKey = (brand: string, name: string) => aliasKey(`${brand} ${name}`);

export function readTeamFile(root: string): TeamProduct[] {
  return JSON.parse(
    readFileSync(resolve(root, 'data/team-products.json'), 'utf8'),
  ) as TeamProduct[];
}

/** id → the catalogue product it repeats (same EAN, or same brand and name). */
async function findDuplicates(
  prisma: PrismaClient,
  products: readonly TeamProduct[],
): Promise<Map<string, string>> {
  const existing = await prisma.product.findMany({
    where: {
      source: { not: 'user' },
      OR: [{ sourceUrl: null }, { sourceUrl: { not: { startsWith: TEAM_PREFIX } } }],
    },
    select: { name: true, barcode: true, brand: { select: { name: true } } },
  });
  const label = (e: (typeof existing)[number]) => `${e.brand?.name ?? ''} ${e.name}`.trim();
  const byEan = new Map(existing.flatMap((e) => (e.barcode ? [[e.barcode, label(e)]] : [])));
  const byName = new Map(
    existing.map((e) => [brandNameKey(e.brand?.name ?? '', e.name), label(e)]),
  );
  return new Map(
    products.flatMap((p) => {
      const hit =
        (p.ean && byEan.get(normalizeEan(p.ean))) || byName.get(brandNameKey(p.brand, p.name));
      return hit ? [[p.id, hit] as const] : [];
    }),
  );
}

export async function writeTeamProducts(
  prisma: PrismaClient,
  products: readonly TeamProduct[],
): Promise<{ imported: number; duplicates: number }> {
  const problems = teamProblems(products);
  if (problems.length) throw new Error(`team-products.json:\n${problems.join('\n')}`);

  const dict = await loadInciDictionary(prisma);
  const duplicates = await findDuplicates(prisma, products);
  const wanted = products.filter((p) => !duplicates.has(p.id));
  await prisma.$transaction(
    async (tx) => {
      // free the codes first, so moving an EAN between products doesn't hit the unique index
      await tx.product.updateMany({
        where: { sourceUrl: { startsWith: TEAM_PREFIX } },
        data: { barcode: null },
      });
      for (const p of wanted) {
        const linked = linkInci(p.inciNames ?? p.inci, dict);
        const data = {
          name: p.name,
          brandId: await brandId(tx, p.brand),
          category: p.category,
          volumeMl: volumeMl(p.size),
          barcode: p.ean ? normalizeEan(p.ean) : null,
          source: 'curated' as const,
          isPolishMarket: false,
          inciRaw: p.inci,
          inciUnknown: linked.unknown,
          // as for Open Beauty Facts: one unknown name and "free of X" can't be promised
          inciComplete: linked.ingredients.length > 0 && linked.unknown.length === 0,
        };
        const sourceUrl = `${TEAM_PREFIX}${p.id}`;
        const row = await tx.product.upsert({
          where: { sourceUrl },
          create: { sourceUrl, ...data },
          update: data,
        });
        await writeIngredients(tx, row.id, linked);
      }
    },
    { timeout: 120_000 },
  );
  return { imported: wanted.length, duplicates: duplicates.size };
}

/** Writes data/team-products-report.md from what is in the database now. */
export async function saveTeamReport(
  prisma: PrismaClient,
  root: string,
  products: readonly TeamProduct[],
): Promise<void> {
  const rows = new Map(
    (
      await prisma.product.findMany({
        where: { sourceUrl: { startsWith: TEAM_PREFIX } },
        select: {
          sourceUrl: true,
          inciUnknown: true,
          ownImage: true,
          obfImage: true,
          imageUrl: true,
          photoSourceUrl: true,
          _count: { select: { ingredients: true } },
        },
      })
    ).map((r) => [r.sourceUrl!.slice(TEAM_PREFIX.length), r]),
  );
  const duplicates = await findDuplicates(prisma, products);
  const results = products.map((product): TeamResult => {
    const row = rows.get(product.id);
    return {
      product,
      duplicateOf: duplicates.get(product.id) ?? null,
      known: row?._count.ingredients ?? 0,
      unknown: row?.inciUnknown ?? [],
      photo: row ? photoStatus(row) : 'placeholder',
      photoPage: row?.photoSourceUrl ?? null,
    };
  });
  writeFileSync(resolve(root, 'data/team-products-report.md'), renderTeamReport(results));
}
