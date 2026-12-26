import { describe, expect, it } from 'vitest';

import { checkNewPhotos, moved, uploadSize, type NewPhoto } from './photos';

describe('uploadSize', () => {
  it.each([
    ['a photo on its side', { width: 4032, height: 3024 }, { width: 1600, height: 1200 }],
    ['an upright one', { width: 3024, height: 4032 }, { width: 1200, height: 1600 }],
    ['one that is small already', { width: 800, height: 533 }, { width: 800, height: 533 }],
    ['one as thin as a line', { width: 16_000, height: 2 }, { width: 1600, height: 1 }],
  ])('fits %s', (_, taken, uploaded) => {
    expect(uploadSize(taken)).toEqual(uploaded);
  });
});

describe('moved', () => {
  const photos = ['a', 'b', 'c', 'd'];

  it.each([
    ['up', 2, 1, ['a', 'c', 'b', 'd']],
    ['down', 0, 1, ['b', 'a', 'c', 'd']],
    ['to the front', 3, 0, ['d', 'a', 'b', 'c']],
    ['to the end', 0, 3, ['b', 'c', 'd', 'a']],
  ])('moves one %s', (_, from, to, order) => {
    expect(moved(photos, from, to)).toEqual(order);
  });
});

describe('checkNewPhotos', () => {
  const photo = (alt: string): NewPhoto => ({ file: new Blob(), previewUrl: `blob:${alt}`, alt });

  it('trims what is said about each photo, which may be nothing', () => {
    const result = checkNewPhotos([photo(' Ten PCs in two rows '), photo('')]);
    expect(result.ok && result.value.map(({ alt }) => alt)).toEqual(['Ten PCs in two rows', '']);
  });

  it('says which photo has too much said about it', () => {
    const result = checkNewPhotos([photo('The counter'), photo('x'.repeat(141))]);
    expect(!result.ok && result.error.map(({ path }) => path)).toEqual(['1.alt']);
  });
});
