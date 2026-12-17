/**
 * Products transcribed from package photos by the team (data/team-products.json). They are curated
 * like Sa.Sha's catalogue, but their ingredient lists are matched against the whole dictionary in
 * the database (OBF taxonomy, CosIng), and names we don't know stay unknown — never guessed.
 */
import { aliasKey, isValidEan, normalizeEan, type ObfCategory } from '@dermamind/scoring';
import {
  brandId,
  linkInci,
  loadInciDictionary,
  writeIngredients,
} from '../../apps/api/src/catalog/product-writer';
import type { PrismaClient } from '../../apps/api/src/generated/prisma/client';

export interface TeamProduct {
  /** photo pair it was read from ("dro12"), also the key of the idempotent import */
  id: string;
  brand: string;
  name: string;
  category: ObfCategory;
  /** as printed: "50 ml", "4,25 g", "4 ml + 7 ml"; null = not visible */
  size: string | null;
  ean: string | null;
  /** exactly as printed; null = unreadable */
  inci: string | null;
  /**
   * Names for matching, only when the print can't be used as it is: raw-material blends
   * ("Glycerin/ Myristoyl Pentapeptide-17"), two formulas in one box, "A\B\C" translations.
   * Also undoes the producer's typos ("Furmaric").
   */
  inciNames?: string;
  /** false = the front photo shows a different product */
  frontPhoto?: boolean;
  notes: string[];
}

export interface TeamResult {
  product: TeamProduct;
  /** null = skipped as a duplicate */
  productId: number | null;
  duplicateOf: string | null;
  known: number;
  fuzzy: number;
  unknown: string[];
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

export async function writeTeamProducts(
  prisma: PrismaClient,
  products: readonly TeamProduct[],
): Promise<TeamResult[]> {
  const problems = teamProblems(products);
  if (problems.length) throw new Error(`team-products.json:\n${problems.join('\n')}`);

  const dict = await loadInciDictionary(prisma);
  const existing = await prisma.product.findMany({
    where: {
      source: { not: 'user' },
      OR: [{ sourceUrl: null }, { sourceUrl: { not: { startsWith: TEAM_PREFIX } } }],
    },
    select: { id: true, name: true, barcode: true, brand: { select: { name: true } } },
  });
  const label = (e: (typeof existing)[number]) => `${e.brand?.name ?? ''} ${e.name} (id ${e.id})`;
  const byEan = new Map(existing.flatMap((e) => (e.barcode ? [[e.barcode, label(e)]] : [])));
  const byName = new Map(
    existing.map((e) => [brandNameKey(e.brand?.name ?? '', e.name), label(e)]),
  );

  return prisma.$transaction(
    async (tx) => {
      // free the codes first, so moving an EAN between products doesn't hit the unique index
      await tx.product.updateMany({
        where: { sourceUrl: { startsWith: TEAM_PREFIX } },
        data: { barcode: null },
      });
      const results: TeamResult[] = [];
      for (const p of products) {
        const linked = linkInci(p.inciNames ?? p.inci, dict);
        const result = {
          product: p,
          known: linked.ingredients.length,
          fuzzy: linked.ingredients.filter((i) => i.match === 'fuzzy').length,
          unknown: linked.unknown,
        };
        const duplicateOf =
          (p.ean && byEan.get(normalizeEan(p.ean))) ||
          byName.get(brandNameKey(p.brand, p.name)) ||
          null;
        if (duplicateOf) {
          results.push({ ...result, productId: null, duplicateOf });
          continue;
        }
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
        results.push({ ...result, productId: row.id, duplicateOf: null });
      }
      return results;
    },
    { timeout: 120_000 },
  );
}
