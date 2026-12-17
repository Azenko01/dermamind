import { describe, expect, it } from 'vitest';
import { photosFromSearch } from './obf-photos';
import { renderPhotoReport, renderPhotoSlots, type PhotoRow } from './photo-report';

const url =
  'https://images.openbeautyfacts.org/images/products/590/123/412/3457/front_pl.7.400.jpg';

describe('photosFromSearch', () => {
  it('takes front photos only for the codes we asked about', () => {
    const body = {
      products: [
        { code: '5901234123457', image_front_url: url },
        { code: '4006381333931', image_front_url: url }, // not asked for
        { code: '96385074' }, // no front photo
      ],
    };
    expect(photosFromSearch(['5901234123457', '96385074'], body)).toEqual({ '5901234123457': url });
  });

  it('ignores other hosts and stops on an unexpected answer', () => {
    const body = {
      products: [{ code: '5901234123457', image_front_url: 'https://shop.pl/a.jpg' }],
    };
    expect(photosFromSearch(['5901234123457'], body)).toEqual({});
    expect(() => photosFromSearch([], { error: 'x' })).toThrow();
  });
});

const row = (over: Partial<PhotoRow>): PhotoRow => ({
  source: 'curated',
  brand: 'Nivea',
  name: 'Krem',
  barcode: null,
  sourceUrl: 'team:dro9',
  ownImage: null,
  ownLabelImage: null,
  obfImage: null,
  imageUrl: null,
  photoSourceUrl: null,
  ...over,
});

describe('photo reports', () => {
  const page = 'https://world.openbeautyfacts.org/product/5901234123457';
  const obf = row({ name: 'Z OBF', barcode: '5901234123457', imageUrl: url, photoSourceUrl: page });
  // our own photo wins even when an OBF one exists
  const own = { ...obf, name: 'Własne', ownImage: '5901234123457.jpg' };
  const rows = [row({}), obf, own];

  it('lists the status of every product with a link for OBF photos', () => {
    const md = renderPhotoReport(rows);
    expect(md).toContain('| Nasz katalog | 1 | 1 | 1 |');
    expect(md).toContain(`| Nivea | Z OBF | OBF | [5901234123457](${page}) |`);
    expect(md).toContain('| Nivea | Własne | własne | — |');
  });

  it('asks only for photos of products with a placeholder', () => {
    const md = renderPhotoSlots(rows);
    expect(md).toContain('| Nivea | Krem | dro9 | `nivea-krem.jpg` | `nivea-krem-sklad.jpg` |');
    expect(md).not.toContain('Z OBF');
    expect(md).not.toContain('Własne');
  });
});
