/**
 * Matching our curated products to Open Beauty Facts records (same brand + fuzzy name + size).
 * Pure functions — the CLI (match-curated-obf.ts) only reads the dump and writes the files.
 */

/** OBF record fields we read (the dump has many more). */
export interface ObfMatchRecord {
  code?: string;
  brands?: string;
  brands_tags?: string[];
  product_name?: string;
  product_name_pl?: string;
  product_name_en?: string;
  generic_name?: string;
  generic_name_pl?: string;
  quantity?: string;
  ingredients_text?: string;
  images?: Record<string, { rev?: string | number; imgid?: string } | undefined>;
}

export interface CuratedForMatch {
  url: string;
  brand: string;
  /** our English name, brand first ("SKIN1004 Centella Serum") */
  name: string;
  inci: string[];
}

export type SizeMatch = 'same' | 'different' | 'unknown';
export type MatchStatus = 'matched' | 'uncertain' | 'none';

export interface MatchCandidate {
  ean: string;
  obfName: string;
  quantity: string | null;
  nameScore: number;
  /** same product type (cream, toner…) — used to show the closest record for "not found" */
  typeMatch: boolean;
  size: SizeMatch;
  /** share of the shorter ingredient list found in the other one; null if either is missing */
  inci: number | null;
  score: number;
  imageUrl: string | null;
}

/** Brand key: "SKIN 1004" = "skin1004", "Pharmaceris" = "pharmaceris". */
export function brandKey(s: string): string {
  return fold(s).replace(/[^a-z0-9]/g, '');
}

function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase();
}

// Polish/English/OBF spellings of the same word, one canonical token each
const SYNONYMS: Record<string, string> = {
  ampoule: 'serum',
  ampule: 'serum',
  ampulka: 'serum',
  tonik: 'toner',
  tonic: 'toner',
  krem: 'cream',
  creme: 'cream',
  pianka: 'foam',
  zel: 'gel',
  olejek: 'oil',
  emulsja: 'emulsion',
  plyn: 'water',
  micelarny: 'micellar',
  sun: 'spf',
  nawilzajacy: 'moisturizing',
  kojacy: 'soothing',
  oczyszczajacy: 'cleansing',
  tradzik: 'acne',
  salicylowy: 'salicylic',
  peptydy: 'peptides',
  azeloglicyna: 'azeloglycine',
  niacynamid: 'niacinamide',
  niacynamidem: 'niacinamide',
  hialuronowy: 'hyaluronic',
  hialuronowym: 'hyaluronic',
  witamina: 'vitamin',
};
const STOP = new Set([
  'ml',
  'do',
  'z',
  'i',
  'na',
  'dla',
  'the',
  'for',
  'with',
  'and',
  'de',
  'face',
  'twarzy',
]);
/** product type words: a foam is never a toner, whatever the line */
const TYPES = new Set([
  'serum',
  'cream',
  'toner',
  'foam',
  'gel',
  'oil',
  'emulsion',
  'water',
  'mask',
  'lotion',
  'balm',
]);

/** Lower-case, no diacritics, "SPF 50+" → "spf", hyphenated names split, synonyms folded. */
export function nameTokens(s: string): Set<string> {
  const t = fold(s)
    .replace(/spf\s*\d*\+?/g, 'spf ')
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w))
    .map((w) => SYNONYMS[w] ?? w);
  return new Set(t);
}

/** Our name without the brand, split into the line ("hyalu", "cica", "spf") and the type ("toner"). */
export function nameParts(name: string, brand: string): { line: Set<string>; type: Set<string> } {
  const b = nameTokens(brand);
  const core = [...nameTokens(name)].filter((w) => !b.has(w));
  return {
    line: new Set(core.filter((w) => !TYPES.has(w))),
    type: new Set(core.filter((w) => TYPES.has(w))),
  };
}

/** Line words of all our products of one brand — the words that tell its products apart. */
export function brandLineWords(names: string[], brand: string): Set<string> {
  const out = new Set(['spf']);
  for (const n of names) for (const w of nameParts(n, brand).line) out.add(w);
  return out;
}

export interface NameMatch {
  score: number;
  /** our type word is in the OBF name (false also when we have none) */
  typeMatch: boolean;
}

/**
 * Line: overlap of our line words with the brand's line words in the OBF name (Jaccard — an extra
 * "Hyalu-Cica" on the OBF side counts against it). Type: same type ×1, no type in OBF ×0.5, another
 * type ×0. Best over the OBF names (product_name, Polish, English, generic).
 */
export function nameScore(
  curatedName: string,
  brand: string,
  obfNames: string[],
  brandLine: ReadonlySet<string>,
): NameMatch {
  const ours = nameParts(curatedName, brand);
  let best: NameMatch = { score: 0, typeMatch: false };
  for (const n of obfNames) {
    const o = nameTokens(n);
    const obfLine = [...o].filter((w) => brandLine.has(w));
    const union = new Set([...ours.line, ...obfLine]);
    const common = [...ours.line].filter((w) => o.has(w)).length;
    const line = union.size ? common / union.size : 1;
    const typeMatch = [...ours.type].some((w) => o.has(w));
    const otherType = [...o].some((w) => TYPES.has(w));
    const typeF = !ours.type.size || typeMatch ? 1 : otherType ? 0 : 0.5;
    const score = line * typeF;
    if (score > best.score || (score === best.score && typeMatch)) best = { score, typeMatch };
  }
  return best;
}

/** "30 ml", "30ml", "1,5 ml" → number of ml; grams and bare numbers are not sizes we compare. */
export function parseMl(s: string | null | undefined): number | null {
  const m = /(\d+(?:[.,]\d+)?)\s*-?\s*ml\b/i.exec(s ?? '');
  return m ? Number(m[1]!.replace(',', '.')) : null;
}

export function sizeMatch(a: number | null, b: number | null): SizeMatch {
  if (a === null || b === null) return 'unknown';
  return a === b ? 'same' : 'different';
}

function inciKey(s: string): string {
  return fold(s)
    .replace(/\(.*?\)|\[.*?\]|\*/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Ingredient overlap: share of the shorter list present in the longer one. */
export function inciOverlap(a: string[], b: string[]): number | null {
  const x = new Set(a.map(inciKey).filter(Boolean));
  const y = new Set(b.map(inciKey).filter(Boolean));
  if (x.size < 3 || y.size < 3) return null;
  const [small, big] = x.size <= y.size ? [x, y] : [y, x];
  return [...small].filter((k) => big.has(k)).length / small.size;
}

/** 0–100: name carries most weight, size and composition confirm it. */
export function matchScore(name: number, size: SizeMatch, inci: number | null): number {
  const sizePts = size === 'same' ? 20 : size === 'unknown' ? 5 : 0;
  const inciPts = inci === null ? 5 : inci * 10;
  return Math.round(name * 70 + sizePts + inciPts);
}

/**
 * Confident only when the name, the size and (when both lists exist) the composition all agree —
 * a wrong EAN would show another product's score after a scan, which is worse than none.
 */
export function matchStatus(c: Pick<MatchCandidate, 'nameScore' | 'size' | 'inci'>): MatchStatus {
  if (c.nameScore >= 0.75 && c.size === 'same' && (c.inci === null || c.inci >= 0.6)) {
    return 'matched';
  }
  return c.nameScore >= 0.5 ? 'uncertain' : 'none';
}

const IMAGE_HOST = 'https://images.openbeautyfacts.org/images/products';

/** OBF image path: 13+ digit codes are split 3/3/3/rest, shorter ones stay whole. */
function imagePath(code: string): string {
  if (code.length <= 8) return code;
  const c = code.padStart(13, '0');
  return `${c.slice(0, 3)}/${c.slice(3, 6)}/${c.slice(6, 9)}/${c.slice(9)}`;
}

/** URL of the selected front photo (400 px), Polish first, then English, then any language. */
export function obfFrontImage(r: ObfMatchRecord): string | null {
  const images = r.images ?? {};
  const keys = Object.keys(images).filter((k) => k.startsWith('front_'));
  const key = ['front_pl', 'front_en'].find((k) => keys.includes(k)) ?? keys.sort()[0];
  const rev = key ? images[key]?.rev : undefined;
  if (!key || rev === undefined || !r.code) return null;
  return `${IMAGE_HOST}/${imagePath(r.code)}/${key}.${rev}.400.jpg`;
}

export function obfNames(r: ObfMatchRecord): string[] {
  return [
    r.product_name,
    r.product_name_pl,
    r.product_name_en,
    r.generic_name,
    r.generic_name_pl,
  ].filter((n): n is string => !!n?.trim());
}

export function recordBrandKeys(r: ObfMatchRecord): Set<string> {
  return new Set([...(r.brands ?? '').split(','), ...(r.brands_tags ?? [])].map(brandKey));
}

/** Size in ml from the shop URL slug ("…-do-twarzy-30-ml-0000…"). */
export function curatedMl(url: string): number | null {
  const slug = url.split('/').pop() ?? '';
  const m = /-(\d+(?:-\d+)?)-ml-\d+\.html$/.exec(slug);
  return m ? Number(m[1]!.replace('-', '.')) : null;
}

export function scoreCandidate(
  p: CuratedForMatch,
  r: ObfMatchRecord,
  brandLine: ReadonlySet<string>,
): MatchCandidate {
  const names = obfNames(r);
  const { score: ns, typeMatch } = nameScore(p.name, p.brand, names, brandLine);
  const size = sizeMatch(curatedMl(p.url), parseMl(r.quantity));
  const obfInci = r.ingredients_text ? r.ingredients_text.split(/[,;]/) : [];
  const inci = inciOverlap(p.inci, obfInci);
  return {
    ean: r.code ?? '',
    obfName: names[0] ?? '(bez nazwy)',
    quantity: r.quantity?.trim() || null,
    nameScore: ns,
    typeMatch,
    size,
    inci,
    score: matchScore(ns, size, inci),
    imageUrl: obfFrontImage(r),
  };
}

export interface MatchResult {
  product: CuratedForMatch;
  status: MatchStatus;
  best: MatchCandidate | null;
  /** other candidates worth a look (uncertain level) */
  others: MatchCandidate[];
  /** not found: records of the brand with the same product type but another line name */
  closest: MatchCandidate[];
  /** why a confident-looking match was downgraded */
  note?: string;
}

/**
 * Best candidate per product. One EAN can belong to one product only: if it is the best candidate
 * of several products, none of them gets it automatically.
 */
export function matchAll(products: CuratedForMatch[], records: ObfMatchRecord[]): MatchResult[] {
  const results: MatchResult[] = products.map((p) => {
    const key = brandKey(p.brand);
    const brandLine = brandLineWords(
      products.filter((q) => brandKey(q.brand) === key).map((q) => q.name),
      p.brand,
    );
    const all = records
      .filter((r) => r.code && recordBrandKeys(r).has(key))
      .map((r) => scoreCandidate(p, r, brandLine))
      .sort((a, b) => b.score - a.score);
    const cands = all.filter((c) => matchStatus(c) !== 'none');
    const best = cands[0] ?? null;
    return {
      product: p,
      status: best ? matchStatus(best) : 'none',
      best,
      others: cands.slice(1),
      closest: best ? [] : all.filter((c) => c.typeMatch),
    };
  });
  // the EAN stays with the highest score; everyone else (and a tie) only gets "uncertain"
  const top = new Map<string, number[]>();
  for (const r of results) {
    if (!r.best) continue;
    top.set(r.best.ean, [...(top.get(r.best.ean) ?? []), r.best.score]);
  }
  for (const r of results) {
    const scores = r.best ? top.get(r.best.ean)! : [];
    if (scores.length < 2) continue;
    const max = Math.max(...scores);
    const owner = r.best!.score === max && scores.filter((s) => s === max).length === 1;
    if (!owner) {
      r.note = 'ten sam kandydat pasuje do kilku naszych produktów';
      if (r.status === 'matched') r.status = 'uncertain';
    }
  }
  return results;
}
