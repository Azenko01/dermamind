import { pct } from './recognition';
import type { TeamResult } from './team';

/** Which photos of a product are attached (products.own_image / own_label_image). */
export type TeamPhotos = ReadonlyMap<number, { front: boolean; label: boolean }>;

const CATEGORY_PL: Record<string, string> = {
  cleanser: 'oczyszczanie',
  serum: 'serum',
  moisturizer: 'krem',
  sunscreen: 'SPF',
  makeup: 'makijaż',
  body_care: 'ciało / usta',
  hair_care: 'włosy',
  other: 'inne',
};

const cell = (s: string) => s.replace(/\|/g, '\\|');

export function renderTeamReport(results: readonly TeamResult[], photos: TeamPhotos): string {
  const added = results.filter((r) => r.productId !== null);
  const duplicates = results.filter((r) => r.duplicateOf);
  const has = (r: TeamResult, side: 'front' | 'label') =>
    photos.get(r.productId ?? -1)?.[side] ?? false;
  const count = (f: (r: TeamResult) => boolean) => added.filter(f).length;
  const known = added.reduce((n, r) => n + r.known, 0);
  const all = added.reduce((n, r) => n + r.known + r.unknown.length, 0);
  return [
    '# Produkty przepisane z opakowań przez zespół',
    '',
    'Generowane przez `pnpm import:catalog` z `data/team-products.json`.',
    'INCI % = ile nazw ze składu mamy w słowniku (z tolerancją literówek); nierozpoznanych nie zgadujemy.',
    'Blok „może zawierać” (+/-) nie jest liczony. Zdjęcie = plik podłączony w bazie, w której powstał raport.',
    'Po `pnpm catalog:attach-images` uruchom import ponownie, żeby odświeżyć kolumny ze zdjęciami.',
    '',
    '## Liczby',
    '',
    '| Co | Ile |',
    '| --- | ---: |',
    `| Dodane produkty | ${added.length} |`,
    `| — ze zdjęciem frontu | ${count((r) => has(r, 'front'))} |`,
    `| — ze zdjęciem składu | ${count((r) => has(r, 'label'))} |`,
    `| — ze składem INCI | ${count((r) => !!r.product.inci)} |`,
    `| — ze składem rozpoznanym w 100% | ${count((r) => r.known > 0 && !r.unknown.length)} |`,
    `| — z kodem EAN | ${count((r) => !!r.product.ean)} |`,
    `| Rozpoznane nazwy składników | ${known} z ${all} (${pct(known, all)}) |`,
    `| Pominięte duplikaty | ${duplicates.length} |`,
    '',
    '## Produkty',
    '',
    '| # | Marka | Nazwa | Pojemność | Kategoria | Zdjęcie | Skład (zdjęcie) | INCI | EAN |',
    '| --- | --- | --- | --- | --- | :---: | :---: | --- | --- |',
    ...added.map((r) => {
      const p = r.product;
      const inci = p.inci ? `✓ ${pct(r.known, r.known + r.unknown.length)}` : '✗';
      return `| ${p.id} | ${cell(p.brand)} | ${cell(p.name)} | ${p.size ?? '—'} | ${
        CATEGORY_PL[p.category] ?? p.category
      } | ${has(r, 'front') ? '✓' : '✗'} | ${has(r, 'label') ? '✓' : '✗'} | ${inci} | ${
        p.ean ? `✓ ${p.ean}` : '✗'
      } |`;
    }),
    '',
    '## Duplikaty (pominięte)',
    '',
    ...(duplicates.length
      ? duplicates.map(
          (r) => `- ${r.product.id}: ${r.product.brand} ${r.product.name} = ${r.duplicateOf}`,
        )
      : ['Brak — żadnego EAN ani pary marka + nazwa nie było wcześniej w katalogu.']),
    '',
    '## Nieczytelne i do sprawdzenia',
    '',
    ...added
      .filter((r) => r.product.notes.length)
      .map(
        (r) =>
          `- **${r.product.id}** ${r.product.brand} ${r.product.name}: ${r.product.notes.join('; ')}`,
      ),
    '',
    '## Nierozpoznane nazwy',
    '',
    ...(added.some((r) => r.unknown.length)
      ? added
          .filter((r) => r.unknown.length)
          .map(
            (r) =>
              `- **${r.product.id}** ${r.product.brand} ${r.product.name}: ${r.unknown.join(', ')}`,
          )
      : ['Brak.']),
    '',
  ].join('\n');
}
