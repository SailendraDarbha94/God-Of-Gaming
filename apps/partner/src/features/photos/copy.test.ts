import { DataError } from '@gog/data/partner';
import { PartnerError } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { changeErrorMessage, copy, leftOutMessage, uploadErrorMessage } from './copy';

describe('leftOutMessage', () => {
  it.each([
    [[], 0, null],
    [['a.heic'], 0, 'This browser can’t open a.heic.'],
    [['a.heic', 'b.tif'], 0, 'This browser can’t open a.heic and b.tif.'],
    [[], 2, 'A cafe has at most 12 photos, so 2 did not fit.'],
    [
      ['a.heic'],
      1,
      'This browser can’t open a.heic. A cafe has at most 12 photos, so 1 did not fit.',
    ],
  ])('says what happened to %j and %i too many', (unreadable, tooMany, message) => {
    expect(leftOutMessage(unreadable, tooMany)).toBe(message);
  });
});

describe('uploadErrorMessage', () => {
  it('does not claim that nothing was saved when the answer got lost', () => {
    const message = uploadErrorMessage(new DataError('transport', 'fetch failed'));
    expect(message).toBe(copy.lostConnection);
  });

  it('says that the listing is full', () => {
    expect(uploadErrorMessage(new PartnerError('invalid_input'))).toBe(copy.isFull);
  });
});

it('sends nobody to an owner, who may not change photos either', () => {
  for (const messageFor of [uploadErrorMessage, changeErrorMessage]) {
    expect(messageFor(new PartnerError('forbidden'))).toBe('Only the founder can change photos.');
  }
});
