import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  extensionMatches,
  imageSlot,
  imageTarget,
  imageType,
  photoFileNames,
  productSlug,
} from './images';
import type { TeamProduct } from './team';

describe('imageTarget', () => {
  it('reads an EAN or a product id from the file name', () => {
    expect(imageTarget('5901234123457.jpg')).toEqual({ kind: 'ean', ean: '5901234123457' });
    expect(imageTarget('96385074.png')).toEqual({ kind: 'ean', ean: '96385074' });
    expect(imageTarget('id-42.webp')).toEqual({ kind: 'id', id: 42 });
    expect(imageTarget('42.jpeg')).toEqual({ kind: 'id', id: 42 });
    // a suffix marks a new version of the photo
    expect(imageTarget('5901234123457-v2.jpg')).toEqual({ kind: 'ean', ean: '5901234123457' });
    expect(imageTarget('id-42_v3.png')).toEqual({ kind: 'id', id: 42 });
  });

  it('rejects names it cannot place or the API would not serve', () => {
    expect(imageTarget('5901234123458.jpg')).toBeNull(); // wrong check digit, too long for an id
    expect(imageTarget('_.jpg')).toBeNull();
    expect(imageTarget('42.gif')).toBeNull();
    expect(imageTarget('../42.jpg')).toBeNull();
    expect(imageTarget('id 42.jpg')).toBeNull();
  });
});

describe('imageSlot', () => {
  it('tells our front photo, the ingredient list and the Open Beauty Facts copy apart', () => {
    expect(imageSlot('5901234123457-sklad.jpg')).toBe('label');
    expect(imageSlot('id-42_sklad-v2.jpg')).toBe('label');
    expect(imageSlot('nivea-blackberry-shine-sklad-v2.jpg')).toBe('label');
    expect(imageSlot('5901234123457-obf.jpg')).toBe('obf');
    expect(imageSlot('5901234123457.jpg')).toBe('front');
    expect(imageSlot('id-42-v2.jpg')).toBe('front');
    expect(imageSlot('nivea-blackberry-shine.jpg')).toBe('front');
    expect(imageTarget('id-42-sklad.jpg')).toEqual({ kind: 'id', id: 42 });
  });
});

describe('productSlug', () => {
  it('gives a product without an EAN a name that is the same in every database', () => {
    expect(productSlug("L'Oréal Paris", 'Żel 3-w-1 (łagodny)')).toBe(
      'loreal-paris-zel-3-w-1-lagodny',
    );
    expect(imageTarget('loreal-paris-zel-sklad-v2.jpg')).toEqual({
      kind: 'slug',
      slugs: ['loreal-paris-zel-sklad-v2', 'loreal-paris-zel'],
    });
  });

  it('every file name we ask for finds its way back to the product', () => {
    const products = JSON.parse(
      readFileSync(resolve(__dirname, '../../data/team-products.json'), 'utf8'),
    ) as TeamProduct[];
    const slugs = products.map((p) => productSlug(p.brand, p.name));
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const [i, p] of products.entries()) {
      const f = photoFileNames({ barcode: p.ean, brand: p.brand, name: p.name });
      for (const [file, slot] of [
        [f.front, 'front'],
        [f.label, 'label'],
      ] as const) {
        const target = imageTarget(file);
        expect(imageSlot(file)).toBe(slot);
        if (p.ean) expect(target).toEqual({ kind: 'ean', ean: p.ean });
        else expect(target?.kind === 'slug' && target.slugs).toContain(slugs[i]);
      }
    }
  });
});

describe('imageType', () => {
  it('recognises JPEG, PNG and WebP by their first bytes', () => {
    expect(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBe('png');
    expect(imageType(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('webp');
    expect(imageType(new TextEncoder().encode('GIF89a'))).toBeNull();
    expect(extensionMatches('a.JPG', 'jpeg')).toBe(true);
    expect(extensionMatches('a.png', 'jpeg')).toBe(false);
  });
});
