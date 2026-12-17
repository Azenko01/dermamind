/**
 * Product photos in data/images/ — pure helpers for `pnpm catalog:attach-images`.
 *
 * File name = what the photo is of (data/images/README.md):
 *   5901234123457.jpg           EAN-13 (or EAN-8) of a catalogue product
 *   nivea-blackberry-shine.jpg  brand + name of one of our products, when there is no barcode
 *   id-42.jpg                   product id — only valid for one database, kept for old files
 * "-sklad" after it = the ingredient list on the package ("Zdjęcie składu"), "-obf" = a copy of the
 * Open Beauty Facts photo, "-v2" = a new version.
 */
import { isValidEan } from '@dermamind/scoring';

/** Same rule the API uses to serve a file (apps/api/src/product-images). */
export const IMAGE_FILE = /^[A-Za-z0-9_-]{1,120}\.(jpe?g|png|webp)$/i;

export type ImageTarget =
  | { kind: 'ean'; ean: string }
  | { kind: 'id'; id: number }
  /** the whole name first, then without the suffixes */
  | { kind: 'slug'; slugs: string[] };

/** front = our product photo, label = our photo of the ingredient list, obf = imported front */
export type ImageSlot = 'front' | 'label' | 'obf';

const CODE = /^(?:(\d{13}|\d{8})|(?:id-)?(\d{1,7}))(?:[-_](.*))?$/i;
const SLUG_SUFFIX = /(?:-(sklad|obf))?(?:-v\d+)?$/i;

export function imageTarget(file: string): ImageTarget | null {
  if (!IMAGE_FILE.test(file)) return null;
  const stem = file.replace(/\.[^.]+$/, '');
  const [, ean, id] = CODE.exec(stem) ?? [];
  if (ean) return isValidEan(ean) ? { kind: 'ean', ean } : null;
  if (id) return { kind: 'id', id: Number(id) };
  const slug = stem.toLowerCase();
  if (!/[a-z]/.test(slug)) return null;
  return { kind: 'slug', slugs: [...new Set([slug, slug.replace(SLUG_SUFFIX, '')])] };
}

export function imageSlot(file: string): ImageSlot {
  const stem = file.replace(/\.[^.]+$/, '');
  const code = CODE.exec(stem);
  const suffix = code
    ? /^(sklad|obf)(?:[-_]|$)/i.exec(code[3] ?? '')?.[1]
    : SLUG_SUFFIX.exec(stem)?.[1];
  return suffix ? (suffix.toLowerCase() === 'obf' ? 'obf' : 'label') : 'front';
}

/** Stable file name for a product without an EAN: the same in every database. */
export function productSlug(brand: string | null, name: string): string {
  return `${brand ?? ''} ${name}`
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[łŁ]/g, 'l')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** What to call the photos of a product: EAN if it has one, else the slug. */
export function photoFileNames(p: { barcode: string | null; brand: string | null; name: string }) {
  const key = p.barcode ?? productSlug(p.brand, p.name);
  return { front: `${key}.jpg`, label: `${key}-sklad.jpg`, obf: `${key}-obf.jpg` };
}

/** The real format from the first bytes — the extension alone can lie. */
export function imageType(head: Uint8Array): 'jpeg' | 'png' | 'webp' | null {
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpeg';
  if ([0x89, 0x50, 0x4e, 0x47].every((b, i) => head[i] === b)) return 'png';
  const ascii = (from: number, to: number) => String.fromCharCode(...head.slice(from, to));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  return null;
}

export function extensionMatches(file: string, type: 'jpeg' | 'png' | 'webp'): boolean {
  const ext = file.split('.').pop()!.toLowerCase();
  return type === 'jpeg' ? ext === 'jpg' || ext === 'jpeg' : ext === type;
}
