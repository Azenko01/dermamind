import { describe, expect, it } from 'vitest';
import {
  brandKey,
  brandLineWords,
  curatedMl,
  inciOverlap,
  matchAll,
  matchStatus,
  nameScore,
  obfFrontImage,
  parseMl,
  type CuratedForMatch,
} from './obf-match';

const skin1004 = [
  'SKIN1004 Centella Foam',
  'SKIN1004 Centella Serum',
  'SKIN1004 Hyalu-Cica SPF50',
  'SKIN1004 Hyalu-Cica Toner',
  'SKIN1004 Probio-Cica Serum',
  'SKIN1004 PHA Toner',
];
const line = brandLineWords(skin1004, 'SKIN1004');

describe('nameScore', () => {
  it('matches the line and the type, in Polish or English', () => {
    expect(nameScore('SKIN1004 Centella Serum', 'SKIN1004', ['Centella ampule'], line).score).toBe(
      1,
    );
    expect(
      nameScore(
        'SKIN1004 Hyalu-Cica SPF50',
        'SKIN1004',
        ['Madagascar Centella Hyalu-Cica Water-Fit Sun Serum SPF 50+'],
        line,
      ).score,
    ).toBe(0.75); // "Centella" on the OBF side counts against it
    expect(
      nameScore(
        'Nacomi Moisturizing Cream',
        'Nacomi',
        ['Krem nawilżający'],
        new Set(['moisturizing']),
      ).score,
    ).toBe(1);
  });

  it('never matches another type or another line of the brand', () => {
    const toner = ['Madagascar centella toning toner'];
    expect(nameScore('SKIN1004 Centella Foam', 'SKIN1004', toner, line).score).toBe(0);
    expect(nameScore('SKIN1004 PHA Toner', 'SKIN1004', toner, line).score).toBe(0);
    expect(
      nameScore('SKIN1004 Probio-Cica Serum', 'SKIN1004', ['Hyalu-Cica Blue Serum'], line).score,
    ).toBeLessThan(0.5);
  });
});

describe('sizes and keys', () => {
  it('reads ml from OBF quantity and from the shop URL slug', () => {
    expect(parseMl('30 ml')).toBe(30);
    expect(parseMl('100ml')).toBe(100);
    expect(parseMl('1,5 ml')).toBe(1.5);
    expect(parseMl('125 g')).toBeNull();
    expect(parseMl('1')).toBeNull();
    expect(curatedMl('https://example.pl/krem-do-twarzy-50-ml-000000000000459600.html')).toBe(50);
    expect(curatedMl('https://example.pl/krem.html')).toBeNull();
    expect(brandKey('skin 1004')).toBe(brandKey('SKIN1004'));
  });

  it('compares ingredient lists only when both have a few names', () => {
    expect(
      inciOverlap(['Aqua', 'Glycerin', 'Niacinamide'], ['AQUA', 'GLYCERIN', 'PANTHENOL']),
    ).toBeCloseTo(2 / 3);
    expect(inciOverlap(['Aqua'], ['Aqua', 'Glycerin', 'Niacinamide'])).toBeNull();
  });
});

describe('matchStatus', () => {
  it('is confident only with the same size and a matching composition', () => {
    expect(matchStatus({ nameScore: 1, size: 'same', inci: null })).toBe('matched');
    expect(matchStatus({ nameScore: 1, size: 'same', inci: 0.9 })).toBe('matched');
    expect(matchStatus({ nameScore: 1, size: 'same', inci: 0.3 })).toBe('uncertain');
    expect(matchStatus({ nameScore: 1, size: 'different', inci: 1 })).toBe('uncertain');
    expect(matchStatus({ nameScore: 1, size: 'unknown', inci: 1 })).toBe('uncertain');
    expect(matchStatus({ nameScore: 0.4, size: 'same', inci: 1 })).toBe('none');
  });
});

describe('obfFrontImage', () => {
  it('builds the URL of the selected front photo, Polish first', () => {
    expect(
      obfFrontImage({
        code: '5901234123457',
        images: { front_en: { rev: 3 }, front_pl: { rev: '7' }, '1': {} },
      }),
    ).toBe(
      'https://images.openbeautyfacts.org/images/products/590/123/412/3457/front_pl.7.400.jpg',
    );
    expect(obfFrontImage({ code: '96385074', images: { front_fr: { rev: 2 } } })).toBe(
      'https://images.openbeautyfacts.org/images/products/96385074/front_fr.2.400.jpg',
    );
    expect(obfFrontImage({ code: '5901234123457', images: { '1': {} } })).toBeNull();
  });
});

describe('matchAll', () => {
  const product = (name: string, ml: number): CuratedForMatch => ({
    url: `https://example.pl/x-${ml}-ml-0001.html`,
    brand: 'Acme',
    name,
    inci: [],
  });

  it('matches by brand, name and size, and leaves other brands alone', () => {
    const [r] = matchAll(
      [product('Acme Calm Cream', 50)],
      [
        { code: '5901234123457', brands: 'ACME', product_name: 'Calm cream', quantity: '50 ml' },
        { code: '4006381333931', brands: 'Other', product_name: 'Calm cream', quantity: '50 ml' },
      ],
    );
    expect(r!.status).toBe('matched');
    expect(r!.best!.ean).toBe('5901234123457');
    expect(r!.best!.score).toBe(95);
  });

  it('does not give one EAN to two of our products', () => {
    const results = matchAll(
      [product('Acme Calm Cream', 50), product('Acme Calm Cream SPF30', 50)],
      [
        {
          code: '5901234123457',
          brands: 'Acme',
          product_name: 'Calm cream SPF 30',
          quantity: '50 ml',
        },
      ],
    );
    const spf = results.find((r) => r.product.name.endsWith('SPF30'))!;
    expect(spf.status).toBe('matched');
    expect(results[0]!.status).toBe('uncertain'); // "Calm" matches, but SPF on the OBF side doesn't
  });
});
