/**
 * Finds our curated products in Open Beauty Facts to borrow their EAN and front photo.
 *
 *   pnpm catalog:match-obf     (then `pnpm import:catalog` to write the codes and photos)
 *
 * Reads the local dump data/raw/openbeautyfacts-products.jsonl.gz (the one `catalog:import-obf`
 * downloaded — nothing is fetched here), all records of our brands, also the ones the OBF import
 * skipped for a missing ingredient list: their EAN and photo are still right.
 *
 * Writes data/curated-obf-matches.md (matched / uncertain / not found) and puts confident matches
 * into data/barcodes.json (ean, source, imageUrl). Uncertain ones are applied only after a person
 * lists them in data/curated-obf-confirmed.json: [{ "name": "...", "ean": "..." }].
 * An EAN typed by hand in barcodes.json is never overwritten.
 */
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import type { BarcodeEntry, FullInciEntry } from './catalog/build';
import {
  brandKey,
  matchAll,
  recordBrandKeys,
  type CuratedForMatch,
  type MatchCandidate,
  type MatchResult,
  type ObfMatchRecord,
} from './catalog/obf-match';

const root = resolve(__dirname, '..');
const data = (f: string) => resolve(root, 'data', f);
const dumpPath = data('raw/openbeautyfacts-products.jsonl.gz');
/** marks entries this script wrote, so a re-run can take them back */
const AUTO_SOURCE = 'Open Beauty Facts';

interface Confirmed {
  name: string;
  ean: string;
}

async function readRecords(brands: Set<string>): Promise<ObfMatchRecord[]> {
  const out: ObfMatchRecord[] = [];
  const lines = createInterface({ input: createReadStream(dumpPath).pipe(createGunzip()) });
  for await (const line of lines) {
    let r: ObfMatchRecord;
    try {
      r = JSON.parse(line) as ObfMatchRecord;
    } catch {
      continue;
    }
    if ([...recordBrandKeys(r)].some((k) => brands.has(k))) out.push(r);
  }
  return out;
}

const pct = (n: number | null) => (n === null ? '—' : `${Math.round(n * 100)}%`);
const sizeLabel = { same: 'zgodna', different: 'inna', unknown: 'brak danych' } as const;

function candidateRow(c: MatchCandidate): string {
  return [
    c.score,
    `\`${c.ean}\``,
    c.obfName.replace(/\|/g, '/'),
    c.quantity ?? '—',
    pct(c.nameScore),
    sizeLabel[c.size],
    pct(c.inci),
    c.imageUrl ? 'tak' : 'nie',
  ].join(' | ');
}

function renderReport(
  results: MatchResult[],
  recordCount: number,
  applied: Map<string, MatchCandidate>,
): string {
  const head =
    '| Nasz produkt | Wynik | EAN OBF | Nazwa w OBF | Pojemność OBF | Nazwa | Rozmiar | Skład | Zdjęcie |';
  const sep = '| --- | ---: | --- | --- | --- | ---: | --- | ---: | --- |';
  const row = (r: MatchResult, c: MatchCandidate) => `| ${r.product.name} | ${candidateRow(c)} |`;
  const matched = results.filter((r) => applied.has(r.product.url));
  const uncertain = results.filter((r) => !applied.has(r.product.url) && r.best);
  const notFound = results.filter((r) => !r.best);
  const lines = [
    '# Dopasowanie katalogu do Open Beauty Facts',
    '',
    `Wygenerowano: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · skrypt \`pnpm catalog:match-obf\``,
    '',
    `Źródło: lokalny zrzut Open Beauty Facts (\`data/raw/\`), rekordy naszych marek: ${recordCount}.`,
    'Zdjęcia OBF: licencja CC BY-SA — w aplikacji podpis „Zdjęcie: Open Beauty Facts”.',
    'Nic nie jest pobierane ze sklepów.',
    '',
    '**Wynik 0–100:** nazwa (bez marki) 70 pkt · pojemność 20 (zgodna) / 5 (brak danych) / 0 (inna) ·',
    'zgodność składu INCI 10 (brak listy w OBF = 5). **Pewne** = nazwa ≥ 75%, ta sama pojemność i —',
    'jeśli OBF ma skład — co najmniej 60% wspólnych składników. Inna pojemność to zwykle inny EAN,',
    'więc taki wynik nigdy nie jest pewny.',
    '',
    `## Dopasowane (${matched.length}) — zapisane w \`data/barcodes.json\``,
    '',
  ];
  if (matched.length) {
    lines.push(head, sep, ...matched.map((r) => row(r, applied.get(r.product.url)!)));
  } else {
    lines.push('Brak — żaden kandydat nie spełnił wszystkich warunków.');
  }
  lines.push(
    '',
    `## Niepewne (${uncertain.length}) — do potwierdzenia`,
    '',
    'Żeby zastosować: dopisz `{ "name": "<nasz produkt>", "ean": "<EAN>" }` do',
    '`data/curated-obf-confirmed.json`, potem `pnpm catalog:match-obf` i `pnpm import:catalog`.',
    '',
  );
  if (uncertain.length) {
    lines.push(head, sep);
    for (const r of uncertain) {
      lines.push(row(r, r.best!), ...r.others.map((c) => row(r, c)));
    }
    const notes = uncertain.filter((r) => r.note);
    if (notes.length) {
      lines.push('', ...notes.map((r) => `- ${r.product.name}: ${r.note}.`));
    }
  } else {
    lines.push('Brak.');
  }
  lines.push(
    '',
    `## Nie znaleziono (${notFound.length})`,
    '',
    'Brak rekordu tej marki z podobną nazwą (zgodność nazwy < 50%). Kod i zdjęcie trzeba dodać ręcznie',
    '(własne zdjęcie: `data/images/`, D-80).',
    '',
    ...notFound.map((r) => {
      const near = r.closest.map((c) => `\`${c.ean}\` ${c.obfName} (${c.quantity ?? '?'})`);
      return `- ${r.product.name}${near.length ? ` — ten sam typ, inna linia: ${near.join('; ')}` : ''}`;
    }),
    '',
  );
  return lines.join('\n');
}

async function main() {
  if (!existsSync(dumpPath)) {
    throw new Error('No OBF dump in data/raw/ — run `pnpm catalog:import-obf --refresh` first');
  }
  const barcodes = JSON.parse(readFileSync(data('barcodes.json'), 'utf8')) as (BarcodeEntry & {
    imageUrl?: string;
  })[];
  const inci = JSON.parse(readFileSync(data('inci_full.json'), 'utf8')) as FullInciEntry[];
  const inciByUrl = new Map(inci.map((e) => [e.url, e.inci.join(', ').split(/,\s*/)]));
  const confirmedPath = data('curated-obf-confirmed.json');
  const confirmed = existsSync(confirmedPath)
    ? (JSON.parse(readFileSync(confirmedPath, 'utf8')) as Confirmed[])
    : [];

  const products: CuratedForMatch[] = barcodes.map((b) => ({
    url: b.url,
    brand: b.brand ?? '',
    name: b.name ?? '',
    inci: inciByUrl.get(b.url) ?? [],
  }));
  const records = await readRecords(new Set(products.map((p) => brandKey(p.brand))));
  const results = matchAll(products, records);

  // what goes into barcodes.json: confident matches + the ones a person confirmed
  const applied = new Map<string, MatchCandidate>();
  const byPerson = new Set<string>();
  for (const r of results) {
    const ok = confirmed.find((c) => c.name === r.product.name);
    const cand = ok
      ? [r.best, ...r.others].find((c) => c?.ean === ok.ean)
      : r.status === 'matched'
        ? r.best
        : null;
    if (ok && !cand) console.warn(`Confirmed EAN ${ok.ean} is not a candidate of ${ok.name}`);
    if (cand) applied.set(r.product.url, cand);
    if (cand && ok) byPerson.add(r.product.url);
  }

  for (const b of barcodes) {
    const handTyped = b.ean?.trim() && !b.source?.startsWith(AUTO_SOURCE);
    if (handTyped) {
      applied.delete(b.url);
      continue;
    }
    const c = applied.get(b.url);
    b.ean = c?.ean ?? '';
    const how = byPerson.has(b.url) ? 'potwierdzone ręcznie' : 'dopasowanie automatyczne';
    b.source = c ? `${AUTO_SOURCE} (${how}, ${c.score}/100)` : '';
    if (c?.imageUrl) b.imageUrl = c.imageUrl;
    else delete b.imageUrl;
  }

  writeFileSync(data('barcodes.json'), JSON.stringify(barcodes, null, 2) + '\n');
  writeFileSync(data('curated-obf-matches.md'), renderReport(results, records.length, applied));
  const uncertain = results.filter((r) => r.best && !applied.has(r.product.url)).length;
  console.log(
    `OBF records of our brands: ${records.length}. Matched: ${applied.size}, uncertain: ${uncertain}, ` +
      `not found: ${results.filter((r) => !r.best).length}. See data/curated-obf-matches.md`,
  );
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
