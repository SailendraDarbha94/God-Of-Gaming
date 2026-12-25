import { describe, expect, it } from 'vitest';

import { checkNewCafe, EMPTY_CAFE, slugOf } from './new-cafe';

const DRAFT = {
  ...EMPTY_CAFE,
  name: 'Respawn Room',
  areaId: '00000000-0000-4000-8000-000000000101',
  areaName: 'HSR Layout',
  addressLine: '27th Main Road, opposite the park',
  lat: '12.9116',
  lng: '77.6474',
};

describe('a new cafe', () => {
  it('takes its web address from the name and the area until one is typed', () => {
    expect(slugOf(EMPTY_CAFE)).toBe('');
    expect(slugOf({ ...EMPTY_CAFE, areaName: 'HSR Layout' })).toBe('');
    expect(slugOf(DRAFT)).toBe('respawn-room-hsr-layout');
    expect(slugOf({ ...DRAFT, slug: 'respawn' })).toBe('respawn');
    expect(slugOf({ ...DRAFT, slug: '' })).toBe('');
  });

  it('sends what the listing rules allow', () => {
    expect(checkNewCafe(DRAFT)).toEqual({
      ok: true,
      value: {
        slug: 'respawn-room-hsr-layout',
        name: 'Respawn Room',
        areaId: DRAFT.areaId,
        addressLine: DRAFT.addressLine,
        lat: 12.9116,
        lng: 77.6474,
      },
    });
  });

  it('names every field that is still empty', () => {
    const result = checkNewCafe(EMPTY_CAFE);
    expect(result.ok ? [] : result.error.map((issue) => issue.path)).toEqual([
      'name',
      'areaId',
      'addressLine',
      'lat',
      'lng',
      'slug',
    ]);
  });
});
