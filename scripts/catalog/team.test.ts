import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { splitInci } from '@dermamind/scoring';
import { describe, expect, it } from 'vitest';
import { DICTIONARY } from './dictionary';
import { brandNameKey, teamProblems, volumeMl, type TeamProduct } from './team';
import { renderTeamReport } from './team-report';

const product = (over: Partial<TeamProduct> = {}): TeamProduct => ({
  id: 'x1',
  brand: 'Marka',
  name: 'Krem',
  category: 'moisturizer',
  size: '50 ml',
  ean: '5901234123457',
  inci: 'Aqua, Mystery',
  notes: [],
  ...over,
});

describe('team products', () => {
  it('reads a volume only from a plain ml size', () => {
    expect(volumeMl('6,8 ml')).toBe(6.8);
    expect(volumeMl('4,25 g')).toBeNull();
    expect(volumeMl('4 ml + 7 ml')).toBeNull();
    expect(volumeMl(null)).toBeNull();
  });

  it('stops on a wrong check digit and on repeated ids or EANs', () => {
    expect(teamProblems([product()])).toEqual([]);
    expect(teamProblems([product({ ean: '5901234123458' })])).toHaveLength(1);
    expect(teamProblems([product(), product()])).toHaveLength(2);
  });

  it('compares brand + name without case and punctuation', () => {
    expect(brandNameKey("L'Oréal", 'Fit-Me 104')).toBe(brandNameKey('LOREAL', 'fit me 104'));
  });

  it('the data file is valid and every list splits into names', () => {
    const file = resolve(__dirname, '../../data/team-products.json');
    const products = JSON.parse(readFileSync(file, 'utf8')) as TeamProduct[];
    expect(teamProblems(products)).toEqual([]);
    for (const p of products.filter((x) => x.inci))
      expect(splitInci(p.inciNames ?? p.inci!).length).toBeGreaterThan(5);
    // no list = a flagged gap, never a guess
    const missing = products.filter((x) => !x.inci);
    expect(missing.map((p) => p.id)).toEqual(['dro6-1']);
    expect(missing[0]!.notes.join()).toContain('POTRZEBNE ZDJĘCIE SKŁADU');
  });

  it('BHA on a label is the antioxidant, not salicylic acid', () => {
    const entry = DICTIONARY.find((d) => d.inci === 'BHA');
    expect(entry?.functions).toEqual(['antioxidant']);
    expect(DICTIONARY.filter((d) => d.aliases?.includes('BHA'))).toEqual([]);
  });

  it('report shows the photo status, INCI % and EAN, and lists duplicates', () => {
    const base = {
      known: 1,
      unknown: ['MYSTERY'],
      duplicateOf: null,
      photo: 'placeholder' as const,
      photoPage: null,
    };
    const page = 'https://world.openbeautyfacts.org/product/5901234123457';
    const md = renderTeamReport([
      { ...base, product: product(), photo: 'obf', photoPage: page },
      { ...base, product: product({ id: 'x2' }), duplicateOf: 'Marka Krem' },
      { ...base, product: product({ id: 'x3', ean: null, inci: null }), known: 0, unknown: [] },
    ]);
    expect(md).toContain(
      `| x1 | Marka | Krem | 50 ml | krem | [OBF](${page}) | ✓ 50.0% | ✓ 5901234123457 |`,
    );
    expect(md).toContain('- x2: Marka Krem = Marka Krem');
    expect(md).toContain('| placeholder | ✗ potrzebne zdjęcie składu | ✗ |');
  });
});
