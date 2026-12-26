import { describe, expect, it } from 'vitest';

import { searchByCode } from './search';
import { booking, idOf } from './test-booking';

const WANTED = booking(9_000_001);
const OTHER = booking(9_000_002);

describe('searchByCode', () => {
  it('waits for four characters', () => {
    expect(searchByCode([WANTED], '')).toBeNull();
    expect(searchByCode([WANTED], ' 001 ')).toBeNull();
    expect(searchByCode([WANTED], '0001')).toEqual([WANTED]);
  });

  it('finds a code in any case and with spaces', () => {
    const lettered = { ...WANTED, code: '90A0F1' };
    expect(searchByCode([lettered, OTHER], '90a 0f1')).toEqual([lettered]);
  });

  it('shows every match, a cancelled one too', () => {
    const twin = booking(1, { id: idOf(1), code: WANTED.code, status: 'cancelled' });
    expect(searchByCode([WANTED, OTHER, twin], WANTED.code)).toEqual([WANTED, twin]);
  });

  it('never matches a counter block, whose code nobody was shown', () => {
    const block = booking(9_000_001, { source: 'counter', blockKind: 'walk_in' });
    expect(searchByCode([block], block.code)).toEqual([]);
  });
});
