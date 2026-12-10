/**
 * Shop links ("Kup w Hebe") from data/hebe_urls.txt: "N) https://www.hebe.pl/…", N = position of
 * the product in Sa.Sha's database (the import order). Only the link is stored — nothing is fetched
 * from the shop. Each link is checked against our brand and name; doubts go to the import report.
 */

export const SHOP_URL_PREFIX = 'https://www.hebe.pl/';

/** "12) https://…" → id 12. Lines without a number are reported, not guessed. */
export function parseShopUrls(text: string): { urls: Map<number, string>; errors: string[] } {
  const urls = new Map<number, string>();
  const errors: string[] = [];
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(\d+)\)\s*(\S+)$/.exec(line);
    if (!m) {
      errors.push(`Linia ${i + 1}: nieczytelna („${line.slice(0, 60)}”)`);
      continue;
    }
    const id = Number(m[1]);
    if (urls.has(id)) errors.push(`Linia ${i + 1}: numer ${id} drugi raz`);
    else urls.set(id, m[2]!);
  }
  return { urls, errors };
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').toLowerCase();

/** Polish words a Hebe slug uses for each of Sa.Sha's categories. */
const CATEGORY_WORDS: Record<string, string[]> = {
  cleanser: ['zel', 'pianka', 'emulsja', 'olejek', 'myj', 'myci', 'oczyszcz'],
  cream: ['krem'],
  spf: ['spf'],
  serum: ['serum', 'peptydy', 'kwas', 'azeloglicyna'],
  toner: ['tonik', 'toner'],
  micellar_water: ['micelarn'],
  oil: ['olejek'],
};

/** Words of our English names → what the Polish slug must contain (any of). Unknown words skip. */
const NAME_WORDS: Record<string, string[]> = {
  hyaluronic: ['hialuron'],
  niacinamide: ['niacynamid'],
  vitamin: ['witamin'],
  salicylic: ['salicyl'],
  peptides: ['peptyd'],
  azeloglycine: ['azeloglicyn'],
  pha: ['pha'],
  probio: ['probiotyk', 'wzmacniaj', 'odzywcz'],
  micellar: ['micelarn'],
  antibacterial: ['antybakteryjn'],
  acne: ['tradzik'],
  oily: ['tlust'],
  dry: ['such'],
  sensitive: ['wrazliw'],
  moisturizing: ['nawilzaj'],
  soothing: ['koj'],
  centella: ['wakrot'],
  hyalu: ['hialuron'],
  poremizing: ['por', 'tlust'],
  cleansing: ['myj', 'myci', 'oczyszcz'],
  foam: ['pianka'],
  oil: ['olejek'],
  gel: ['zel'],
  emulsion: ['emulsj'],
  spf50: ['spf50'],
  spf30: ['spf30'],
};

export interface ShopUrlCheck {
  ok: boolean;
  /** how many name words we could check (0 = only brand and category, e.g. "PURI-SEBOGEL") */
  checkedWords: number;
  /** why the link may belong to another product (Polish, for the report) */
  doubts: string[];
}

/** Brand at the start of the slug, category word and the name words we can translate. */
export function checkShopUrl(
  p: { brand: string; name: string; category: string },
  url: string,
): ShopUrlCheck {
  const doubts: string[] = [];
  if (!url.startsWith(SHOP_URL_PREFIX)) {
    return { ok: false, checkedWords: 0, doubts: ['adres spoza https://www.hebe.pl/'] };
  }
  const slug = fold(url.slice(SHOP_URL_PREFIX.length));
  const brand = fold(p.brand).replace(/[^a-z0-9]/g, '');
  if (!slug.replace(/-/g, '').startsWith(brand)) doubts.push(`inna marka w adresie (${p.brand})`);
  const cat = CATEGORY_WORDS[p.category];
  if (cat && !cat.some((w) => slug.includes(w))) {
    doubts.push(`brak słowa kategorii „${p.category}” w adresie`);
  }
  const words = fold(p.name)
    .replace(/spf\s*(\d+)/g, 'spf$1')
    .split(/[^a-z0-9]+/);
  let checkedWords = 0;
  for (const w of new Set(words)) {
    const want = NAME_WORDS[w];
    if (!want) continue;
    checkedWords++;
    if (!want.some((x) => slug.includes(x))) doubts.push(`brak „${w}” w adresie`);
  }
  return { ok: doubts.length === 0, checkedWords, doubts };
}
