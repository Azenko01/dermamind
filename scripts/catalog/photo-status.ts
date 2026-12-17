export type PhotoStatus = 'own' | 'obf' | 'placeholder';

/** What the app shows for the product; same order as productImageUrl() in the API. */
export function photoStatus(p: {
  ownImage: string | null;
  obfImage: string | null;
  imageUrl: string | null;
}): PhotoStatus {
  if (p.ownImage) return 'own';
  return p.obfImage || p.imageUrl ? 'obf' : 'placeholder';
}

export const PHOTO_STATUS_PL: Record<PhotoStatus, string> = {
  own: 'własne',
  obf: 'OBF',
  placeholder: 'placeholder',
};

/** Product names from Open Beauty Facts contain anything: keep them inside one table cell. */
export const cell = (s: string) =>
  s.replace(/\s+/g, ' ').replace(/</g, '&lt;').replace(/\|/g, '\\|').trim();
