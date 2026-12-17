/**
 * Catalogue import (PLAN.md 3.5). Idempotent — safe to run again after filling data/inci_full.json.
 *
 *   pnpm import:catalog            (uses DATABASE_URL from apps/api/.env)
 *
 * Sources: data/final_db.sql (Sa.Sha: products, brands, prices, key ingredients, effects) and
 * data/inci_full.json (full ingredient lists), data/barcodes.json (EANs) and data/hebe_urls.txt
 * ("Kup w Hebe" links, "N) url" in Sa.Sha's order), data/team-products.json (products the team
 * read from packages).
 * Writes data/import-report.md and data/team-products-report.md, refreshes data/inci_missing.md.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../apps/api/src/generated/prisma/client';
import { buildCatalog, type BarcodeEntry, type FullInciEntry } from './catalog/build';
import { readSashaDb } from './catalog/sasha';
import { parseShopUrls } from './catalog/shop-urls';
import { renderMissing, renderReport } from './catalog/report';
import { writeTeamProducts, type TeamProduct } from './catalog/team';
import { saveTeamReport } from './catalog/team-photos';
import { writeCatalog } from './catalog/write';

const root = resolve(__dirname, '..');
const data = (f: string) => resolve(root, 'data', f);

async function main(): Promise<void> {
  const envFile = resolve(root, 'apps/api/.env');
  if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile);
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

  const sasha = readSashaDb(data('final_db.sql'));
  const fullInci = existsSync(data('inci_full.json'))
    ? (JSON.parse(readFileSync(data('inci_full.json'), 'utf8')) as FullInciEntry[])
    : [];

  const barcodes = existsSync(data('barcodes.json'))
    ? (JSON.parse(readFileSync(data('barcodes.json'), 'utf8')) as BarcodeEntry[])
    : [];

  // "Kup w Hebe" links — read from the file only, the shop is never contacted
  const shop = existsSync(data('hebe_urls.txt'))
    ? parseShopUrls(readFileSync(data('hebe_urls.txt'), 'utf8'))
    : { urls: new Map<number, string>(), errors: [] };

  const catalog = buildCatalog(sasha, fullInci, barcodes, shop.urls);
  catalog.warnings.push(...shop.errors.map((e) => `hebe_urls.txt: ${e}`));

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    const counts = await writeCatalog(prisma, catalog);
    writeFileSync(data('import-report.md'), renderReport(catalog, counts));
    writeFileSync(data('inci_missing.md'), renderMissing(catalog));
    const team = await writeTeamProducts(
      prisma,
      JSON.parse(readFileSync(data('team-products.json'), 'utf8')) as TeamProduct[],
    );
    await saveTeamReport(prisma, root, team);
    console.log(
      `Team products: ${team.filter((t) => t.productId !== null).length} imported, ` +
        `${team.filter((t) => t.duplicateOf).length} duplicates skipped. ` +
        `Report: data/team-products-report.md`,
    );
    console.log(
      `Imported ${counts.products} products, ${counts.ingredients} ingredients, ` +
        `${counts.effects} effects. ${catalog.products.filter((p) => !p.inciComplete).length} ` +
        `products with incomplete INCI. Report: data/import-report.md`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
