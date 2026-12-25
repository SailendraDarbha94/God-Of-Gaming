import { DataError } from '@gog/data/partner';
import { PartnerError } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { copy, joinedMessage, loadErrorMessage, refreshErrorMessage } from './copy';

describe('joinedMessage', () => {
  it('names every cafe joined, and says when there was none', () => {
    expect(joinedMessage([])).toBe('No new invitations.');
    expect(joinedMessage(['Pixel Den'])).toBe("You've joined Pixel Den.");
    expect(joinedMessage(['Level Up Lounge', 'Pixel Den'])).toBe(
      "You've joined Level Up Lounge and Pixel Den.",
    );
  });
});

describe('the reason a screen could not load or refresh', () => {
  it.each([
    [new DataError('transport', 'fetch failed'), copy.offline, copy.outOfDate],
    [new PartnerError('auth_required'), copy.signInEnded, copy.signInEnded],
    [new PartnerError('unknown'), copy.failed, copy.refreshFailed],
    [new DataError('invalid_response', 'bad shape'), copy.failed, copy.refreshFailed],
  ])('%s', (error, onLoad, onRefresh) => {
    expect(loadErrorMessage(error)).toBe(onLoad);
    expect(refreshErrorMessage(error)).toBe(onRefresh);
  });
});
