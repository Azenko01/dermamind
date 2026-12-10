import { describe, expect, it } from 'vitest';
import { checkShopUrl, parseShopUrls } from './shop-urls';

const hebe = (slug: string) => `https://www.hebe.pl/${slug}-000000000000459599.html`;

describe('parseShopUrls', () => {
  it('reads "N) url" lines and reports the rest', () => {
    const { urls, errors } = parseShopUrls(
      `1) ${hebe('a')}\n\n2)  ${hebe('b')}\r\nhttps://www.hebe.pl/bez-numeru.html\n2) ${hebe('c')}`,
    );
    expect([...urls.keys()]).toEqual([1, 2]);
    expect(urls.get(2)).toBe(hebe('b'));
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain('nieczytelna');
    expect(errors[1]).toContain('drugi raz');
  });
});

describe('checkShopUrl', () => {
  it('accepts a link with our brand, category and the translatable name words', () => {
    const c = checkShopUrl(
      { brand: 'Bielenda', name: 'Bielenda Skin Clinic Niacinamide Serum', category: 'serum' },
      hebe('bielenda-serum-z-niacynamidem-do-twarzy-30-ml'),
    );
    expect(c).toEqual({ ok: true, checkedWords: 1, doubts: [] });
    expect(
      checkShopUrl(
        { brand: 'SKIN1004', name: 'SKIN1004 Centella Foam', category: 'cleanser' },
        hebe('skin1004-oczyszczajaca-pianka-do-twarzy-z-wakrota-azjatycka-20-ml'),
      ).ok,
    ).toBe(true);
  });

  it('flags another brand, category or product', () => {
    const c = checkShopUrl(
      { brand: 'Nacomi', name: 'Nacomi Acne Cream', category: 'cream' },
      hebe('bielenda-serum-z-witamina-c-do-twarzy-30-ml'),
    );
    expect(c.ok).toBe(false);
    expect(c.doubts).toEqual([
      'inna marka w adresie (Nacomi)',
      'brak słowa kategorii „cream” w adresie',
      'brak „acne” w adresie',
    ]);
  });

  it('rejects other shops and says when only brand and category were checked', () => {
    expect(
      checkShopUrl({ brand: 'X', name: 'X', category: 'cream' }, 'https://shop.example/x').doubts,
    ).toEqual(['adres spoza https://www.hebe.pl/']);
    const c = checkShopUrl(
      { brand: 'Pharmaceris', name: 'Pharmaceris PURI-SEBOGEL', category: 'cleanser' },
      hebe('pharmaceris-antybakteryjny-zel-myjacy-do-twarzy-190-ml'),
    );
    expect(c).toEqual({ ok: true, checkedWords: 0, doubts: [] });
  });
});
