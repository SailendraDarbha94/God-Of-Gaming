import { describe, expect, it } from 'vitest';
import { boardRange, isUnacknowledged, openingDayOf } from './counter';
import type { OpeningHours } from './entities';
import { istToInstant, minutesBetween } from './time';

/** Friday (5) 10:00–23:00, Saturday (6) 11:00–02:00, closed on Sunday (0). */
const HOURS: OpeningHours[] = [
  { weekday: 5, opensAt: '10:00', closesAt: '23:00', isOvernight: false },
  { weekday: 6, opensAt: '11:00', closesAt: '02:00', isOvernight: true },
];
const FRIDAY = '2026-11-20';
const SATURDAY = '2026-11-21';
const SUNDAY = '2026-11-22';

describe('openingDayOf', () => {
  it('is the calendar day while the cafe is open, and before it opens', () => {
    expect(openingDayOf(HOURS, istToInstant(SATURDAY, 20 * 60))).toBe(SATURDAY);
    expect(openingDayOf(HOURS, istToInstant(SATURDAY, 9 * 60))).toBe(SATURDAY);
  });

  it('stays the day before until an overnight window closes', () => {
    expect(openingDayOf(HOURS, istToInstant(SUNDAY, 2 * 60 - 1))).toBe(SATURDAY);
    expect(openingDayOf(HOURS, istToInstant(SUNDAY, 2 * 60))).toBe(SUNDAY);
    expect(openingDayOf(HOURS, istToInstant(SATURDAY, 30))).toBe(SATURDAY);
  });
});

describe('boardRange', () => {
  it('starts when the cafe opens today and covers today and the next seven days', () => {
    const range = boardRange(HOURS, istToInstant(FRIDAY, 18 * 60));
    expect(range).toEqual({
      from: istToInstant(FRIDAY, 10 * 60),
      to: istToInstant('2026-11-28', 10 * 60),
    });
    // The most `partner_bookings` accepts.
    expect(minutesBetween(range.from, range.to)).toBe(8 * 24 * 60);
  });

  it('keeps last night on the board until it closes', () => {
    expect(boardRange(HOURS, istToInstant(SUNDAY, 60)).from).toBe(istToInstant(SATURDAY, 11 * 60));
  });

  it('starts at midnight on a day the cafe is closed', () => {
    expect(boardRange(HOURS, istToInstant(SUNDAY, 15 * 60)).from).toBe(istToInstant(SUNDAY, 0));
    expect(boardRange([], istToInstant(FRIDAY, 1)).from).toBe(istToInstant(FRIDAY, 0));
  });
});

describe('isUnacknowledged', () => {
  const booking = {
    source: 'app',
    status: 'confirmed',
    acknowledgedAt: null,
    endsAt: '2026-11-20T15:30:00Z',
  } as const;

  it('is a confirmed app booking nobody has marked as seen, until it ends', () => {
    expect(isUnacknowledged(booking, '2026-11-20T15:29:59Z')).toBe(true);
    expect(isUnacknowledged(booking, '2026-11-20T15:30:00Z')).toBe(false);
  });

  it.each([
    { source: 'counter' },
    { status: 'held' },
    { status: 'cancelled' },
    { acknowledgedAt: '2026-11-20T09:00:00Z' },
  ] as const)('is not one with %o', (change) => {
    expect(isUnacknowledged({ ...booking, ...change }, '2026-11-20T10:00:00Z')).toBe(false);
  });
});
