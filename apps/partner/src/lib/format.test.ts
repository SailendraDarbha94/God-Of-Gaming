import { describe, expect, it } from 'vitest';

import { formatPeriod } from './format';

describe('formatPeriod', () => {
  it('names the second day only where there is one', () => {
    const startsAt = '2026-12-26T04:30:00Z';
    expect(formatPeriod({ startsAt, endsAt: '2026-12-26T12:30:00Z' })).toBe(
      'Sat, 26 Dec, 10:00 am to 6:00 pm',
    );
    expect(formatPeriod({ startsAt, endsAt: '2026-12-26T20:30:00Z' })).toBe(
      'Sat, 26 Dec, 10:00 am to Sun, 27 Dec, 2:00 am',
    );
  });
});
