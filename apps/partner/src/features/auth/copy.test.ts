import { DataError } from '@gog/data/partner';
import { describe, expect, it } from 'vitest';

import { copy, signInErrorMessage } from './copy';

describe('signInErrorMessage', () => {
  it('blames the number or the code only when that is what was refused', () => {
    const refused = new DataError('auth', 'refused');
    expect(signInErrorMessage(refused, 'send')).toBe(copy.sendFailed);
    expect(signInErrorMessage(refused, 'verify')).toBe(copy.verifyFailed);
  });

  it.each(['send', 'verify'] as const)('names the connection or the wait on %s', (step) => {
    expect(signInErrorMessage(new DataError('transport', 'fetch failed'), step)).toBe(copy.offline);
    expect(signInErrorMessage(new DataError('rate_limited', '429'), step)).toBe(copy.rateLimited);
  });
});
