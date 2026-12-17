import type { ProductItem } from './api';

export type PackageKind = 'bottle' | 'tube' | 'jar' | 'compact';

/** Words in the product name that say more about the package than the category does. */
const BY_NAME: [RegExp, PackageKind][] = [
  [/puder|palet|cieni|bronzer|rozświetlacz|\bróż\b|powder|palette|blush|compact/i, 'compact'],
  [/spray|mist|mgiełk|ampoule|ampułk|serum|płyn|tonik|szampon|lakier|odżywka|henna/i, 'bottle'],
  [
    /podkład|korektor|\b(bb|cc)\b|baza|primer|żel|pianka|tusz|mascara|foundation|concealer/i,
    'tube',
  ],
  [/balsam do ust|pomadka|sztyft|do ust|lipstick|lip balm/i, 'tube'],
  [/masło|maska|maseczka|butter/i, 'jar'],
];

const BY_CATEGORY: Partial<Record<ProductItem['category'], PackageKind>> = {
  moisturizer: 'jar',
  eye_cream: 'jar',
  mask: 'jar',
  cleanser: 'tube',
  sunscreen: 'tube',
  spot_treatment: 'tube',
  oral_care: 'tube',
};

/** Shape of the placeholder for a product without a photo; a bottle when nothing else fits. */
export function packageKind(item: {
  category: ProductItem['category'];
  name?: string | null;
}): PackageKind {
  const named = BY_NAME.find(([re]) => re.test(item.name ?? ''));
  return named?.[1] ?? BY_CATEGORY[item.category] ?? 'bottle';
}
