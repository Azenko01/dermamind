import { pct } from './recognition';
import { cell, PHOTO_STATUS_PL } from './photo-status';
import type { TeamResult } from './team';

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

export function renderTeamReport(results: readonly TeamResult[]): string {
  const added = results.filter((r) => !r.duplicateOf);
  const duplicates = results.filter((r) => r.duplicateOf);
  const count = (f: (r: TeamResult) => boolean) => added.filter(f).length;
  const known = added.reduce((n, r) => n + r.known, 0);
  const all = added.reduce((n, r) => n + r.known + r.unknown.length, 0);
  return [
    '# Produkty przepisane z opakowań przez zespół',
    '',
    'Generowane przez `pnpm import:catalog` i `pnpm catalog:attach-images` z `data/team-products.json`.',
    'INCI % = ile nazw ze składu mamy w słowniku (z tolerancją literówek); nierozpoznanych nie zgadujemy.',
    'Blok „może zawierać” (+/-) nie jest liczony.',
    'Zdjęcia dro* od zespołu nie są używane, dopóki nie potwierdzimy ich pochodzenia (D-83):',
    'produkt ma zdjęcie z Open Beauty Facts (OBF, CC BY-SA) albo placeholder.',
    '',
    '## Liczby',
    '',
    '| Co | Ile |',
    '| --- | ---: |',
    `| Dodane produkty | ${added.length} |`,
    `| — ze zdjęciem własnym | ${count((r) => r.photo === 'own')} |`,
    `| — ze zdjęciem z OBF | ${count((r) => r.photo === 'obf')} |`,
    `| — z placeholderem | ${count((r) => r.photo === 'placeholder')} |`,
    `| — ze składem INCI | ${count((r) => !!r.product.inci)} |`,
    `| — ze składem rozpoznanym w 100% | ${count((r) => r.known > 0 && !r.unknown.length)} |`,
    `| — z kodem EAN | ${count((r) => !!r.product.ean)} |`,
    `| Rozpoznane nazwy składników | ${known} z ${all} (${pct(known, all)}) |`,
    `| Pominięte duplikaty | ${duplicates.length} |`,
    '',
    '## Produkty',
    '',
    '| # | Marka | Nazwa | Pojemność | Kategoria | Zdjęcie | INCI | EAN |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...added.map((r) => {
      const p = r.product;
      const photo = PHOTO_STATUS_PL[r.photo];
      return `| ${[
        p.id,
        cell(p.brand),
        cell(p.name),
        p.size ?? '—',
        CATEGORY_PL[p.category] ?? p.category,
        r.photo === 'obf' && r.photoPage ? `[${photo}](${r.photoPage})` : photo,
        p.inci ? `✓ ${pct(r.known, r.known + r.unknown.length)}` : '✗ potrzebne zdjęcie składu',
        p.ean ? `✓ ${p.ean}` : '✗',
      ].join(' | ')} |`;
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
