import { packageKind } from './packageKind';

describe('packageKind', () => {
  it('goes by the name first, then the category, then falls back to a bottle', () => {
    expect(packageKind({ category: 'makeup', name: 'Puder mineralny' })).toBe('compact');
    expect(packageKind({ category: 'makeup', name: 'Podkład 4w1' })).toBe('tube');
    expect(packageKind({ category: 'moisturizer', name: 'Krem na noc' })).toBe('jar');
    expect(packageKind({ category: 'cleanser', name: 'Emulsja' })).toBe('tube');
    expect(packageKind({ category: 'serum', name: 'A-Game 5' })).toBe('bottle');
    expect(packageKind({ category: 'other', name: 'Coś' })).toBe('bottle');
  });
});
