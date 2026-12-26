import { describe, expect, it } from 'vitest';

import { fromLocalInput, nextHalfHour, toLocalInput } from './local-time';

describe('a date and time field', () => {
  it('is read as the time in Bengaluru, wherever the device is', () => {
    expect(fromLocalInput('2026-12-26T19:30')).toBe('2026-12-26T14:00:00Z');
    expect(fromLocalInput('2026-12-27T00:15')).toBe('2026-12-26T18:45:00Z');
  });

  it('takes the seconds some browsers add, and shows none', () => {
    expect(fromLocalInput('2026-12-26T19:30:00')).toBe('2026-12-26T14:00:00Z');
    expect(toLocalInput('2026-12-26T14:00:42Z')).toBe('2026-12-26T19:30');
  });

  it('is empty until all of it is chosen', () => {
    expect(fromLocalInput('')).toBe('');
    expect(fromLocalInput('2026-12-26')).toBe('');
  });
});

describe('nextHalfHour', () => {
  it('is always later than now, past midnight too', () => {
    expect(nextHalfHour('2026-12-26T13:40:00Z')).toBe('2026-12-26T14:00:00Z');
    expect(nextHalfHour('2026-12-26T14:00:00Z')).toBe('2026-12-26T14:30:00Z');
    expect(nextHalfHour('2026-12-26T18:15:00Z')).toBe('2026-12-26T18:30:00Z');
  });
});
