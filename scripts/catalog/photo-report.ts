import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PrismaClient } from '../../apps/api/src/generated/prisma/client';
import { photoFileNames } from './images';
import { cell, PHOTO_STATUS_PL, photoStatus, type PhotoStatus } from './photo-status';
import { TEAM_PREFIX } from './team';

export interface PhotoRow {
  source: 'curated' | 'obf';
  brand: string | null;
  name: string;
  barcode: string | null;
  sourceUrl: string | null;
  ownImage: string | null;
  ownLabelImage: string | null;
  obfImage: string | null;
  imageUrl: string | null;
  photoSourceUrl: string | null;
}

type Counts = Record<PhotoStatus, number>;

function count(rows: readonly PhotoRow[]): Counts {
  const c: Counts = { own: 0, obf: 0, placeholder: 0 };
  for (const r of rows) c[photoStatus(r)]++;
  return c;
}

const link = (r: PhotoRow) =>
  photoStatus(r) === 'obf' && r.photoSourceUrl ? `[${r.barcode}](${r.photoSourceUrl})` : '—';

/** data/obf-photos-report.md: totals + every product of our own catalogue. */
export function renderPhotoReport(rows: readonly PhotoRow[]): string {
  const curated = rows.filter((r) => r.source === 'curated');
  const obf = rows.filter((r) => r.source === 'obf');
  const line = (label: string, c: Counts) =>
    `| ${label} | ${c.own} | ${c.obf} | ${c.placeholder} |`;
  return [
    '# Zdjęcia produktów — skąd są',
    '',
    'Generowane przez `pnpm catalog:attach-images`. Zdjęcia OBF: Open Beauty Facts, licencja CC BY-SA,',
    'dopasowane wyłącznie po kodzie EAN (`pnpm catalog:fetch-obf-photos`).',
    'Produkty zaimportowane z OBF (tysiące wierszy) są w `data/obf-photos-report.csv`.',
    '',
    '| Katalog | Własne | OBF | Placeholder |',
    '| --- | ---: | ---: | ---: |',
    line('Nasz katalog', count(curated)),
    line('Produkty z Open Beauty Facts', count(obf)),
    line('Razem', count(rows)),
    '',
    '## Nasz katalog',
    '',
    '| Marka | Nazwa | Zdjęcie | Strona produktu w OBF |',
    '| --- | --- | --- | --- |',
    ...curated.map(
      (r) =>
        `| ${cell(r.brand ?? '—')} | ${cell(r.name)} | ${PHOTO_STATUS_PL[photoStatus(r)]} | ${link(r)} |`,
    ),
    '',
  ].join('\n');
}

const csv = (s: string) => `"${s.replace(/\s+/g, ' ').trim().replace(/"/g, '""')}"`;

/** data/obf-photos-report.csv: the same columns for the imported products. */
export function renderPhotoCsv(rows: readonly PhotoRow[]): string {
  return [
    'marka,nazwa,ean,zdjecie,strona_obf',
    ...rows
      .filter((r) => r.source === 'obf')
      .map((r) =>
        [
          csv(r.brand ?? ''),
          csv(r.name),
          r.barcode ?? '',
          PHOTO_STATUS_PL[photoStatus(r)],
          photoStatus(r) === 'obf' ? (r.photoSourceUrl ?? '') : '',
        ].join(','),
      ),
    '',
  ].join('\n');
}

/** data/images/PHOTO-SLOTS.md: what is missing and what to call the file. */
export function renderPhotoSlots(rows: readonly PhotoRow[]): string {
  const missing = rows.filter((r) => photoStatus(r) === 'placeholder');
  const curated = missing.filter((r) => r.source === 'curated');
  const obf = missing.filter((r) => r.source === 'obf');
  const pair = (r: PhotoRow) =>
    r.sourceUrl?.startsWith(TEAM_PREFIX) ? r.sourceUrl.slice(TEAM_PREFIX.length) : '—';
  const names = (r: PhotoRow) => {
    const f = photoFileNames(r);
    return `\`${f.front}\` | \`${f.label}\``;
  };
  return [
    '# Brakujące zdjęcia produktów',
    '',
    'Generowane przez `pnpm catalog:attach-images` — są tu tylko produkty, które mają placeholder.',
    'Wrzuć zrobione przez nas zdjęcie do `data/images/` pod podaną nazwą, uruchom',
    '`pnpm catalog:attach-images`, a placeholder zniknie. Zdjęcie składu jest opcjonalne.',
    'Zamiast `.jpg` może być `.png` lub `.webp`. Zasady: `README.md`.',
    '',
    `## Nasz katalog (${curated.length})`,
    '',
    '| Marka | Nazwa | Para zdjęć | Przód | Skład |',
    '| --- | --- | --- | --- | --- |',
    ...curated.map(
      (r) => `| ${cell(r.brand ?? '—')} | ${cell(r.name)} | ${pair(r)} | ${names(r)} |`,
    ),
    '',
    `## Produkty z Open Beauty Facts (${obf.length})`,
    '',
    '| Marka | Nazwa | Przód | Skład |',
    '| --- | --- | --- | --- |',
    ...obf.map((r) => `| ${cell(r.brand ?? '—')} | ${cell(r.name)} | ${names(r)} |`),
    '',
  ].join('\n');
}

export async function savePhotoReports(
  prisma: PrismaClient,
  root: string,
): Promise<Record<string, Counts>> {
  const products = await prisma.product.findMany({
    // the same products people can find in the app, without users' private ones
    where: { source: { not: 'user' }, isPublished: true },
    select: {
      source: true,
      brand: { select: { name: true } },
      name: true,
      barcode: true,
      sourceUrl: true,
      ownImage: true,
      ownLabelImage: true,
      obfImage: true,
      imageUrl: true,
      photoSourceUrl: true,
    },
    orderBy: [{ source: 'asc' }, { brand: { name: 'asc' } }, { name: 'asc' }, { barcode: 'asc' }],
  });
  const rows = products.map((p) => ({ ...p, brand: p.brand?.name ?? null })) as PhotoRow[];
  writeFileSync(resolve(root, 'data/obf-photos-report.md'), renderPhotoReport(rows));
  writeFileSync(resolve(root, 'data/obf-photos-report.csv'), renderPhotoCsv(rows));
  writeFileSync(resolve(root, 'data/images/PHOTO-SLOTS.md'), renderPhotoSlots(rows));
  return {
    'Our catalogue': count(rows.filter((r) => r.source === 'curated')),
    'Open Beauty Facts products': count(rows.filter((r) => r.source === 'obf')),
  };
}
