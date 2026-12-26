import { describe, expect, it } from 'vitest';
import { COUNTER_RULES } from './constants';
import { boardRange, counterActions, isUnacknowledged, openingDayOf } from './counter';
import type { OpeningHours } from './entities';
import type { PartnerBooking } from './partner';
import { addMinutes, istToInstant, minutesBetween } from './time';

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

describe('counterActions', () => {
  const STARTS_AT = '2026-11-20T12:00:00.000Z';
  const ENDS_AT = '2026-11-20T13:00:00.000Z';
  const BOOKING: PartnerBooking = {
    id: '00000000-0000-4000-8000-0000009000a1',
    code: '9000A1',
    cafe: { id: '00000000-0000-4000-8000-000000000301', name: 'Pixel Den' },
    tier: { id: '00000000-0000-4000-8000-000000000313', name: 'PS5 Lounge', kind: 'ps5' },
    source: 'app',
    blockKind: null,
    note: null,
    status: 'confirmed',
    startsAt: STARTS_AT,
    endsAt: ENDS_AT,
    seatCount: 1,
    playerCount: null,
    hourlyRatePaise: 15000,
    totalPaise: 15000,
    holdExpiresAt: null,
    createdAt: '2026-11-20T09:00:00.000Z',
    acknowledgedAt: '2026-11-20T09:05:00.000Z',
    checkedInAt: null,
    closedAt: null,
    cancelReason: null,
    noShowGraceMinutes: 15,
    seats: [],
  };
  const BLOCK: PartnerBooking = {
    ...BOOKING,
    source: 'counter',
    blockKind: 'walk_in',
    noShowGraceMinutes: null,
  };
  const second = (at: string, seconds: number) =>
    new Date(Date.parse(at) + seconds * 1000).toISOString();

  it('extends or cancels a block to come, and ends it once it runs', () => {
    expect(counterActions(BLOCK, second(STARTS_AT, -1))).toEqual(['extend', 'cancel']);
    expect(counterActions(BLOCK, STARTS_AT)).toEqual(['extend', 'complete', 'cancel']);
    expect(counterActions(BLOCK, second(ENDS_AT, -1))).toEqual(['extend', 'complete', 'cancel']);
  });

  it('still extends a block for half an hour after its end', () => {
    const last = addMinutes(ENDS_AT, COUNTER_RULES.extendAfterEndMinutes);
    expect(counterActions(BLOCK, ENDS_AT)).toEqual(['extend']);
    expect(counterActions(BLOCK, last)).toEqual(['extend']);
    expect(counterActions(BLOCK, second(last, 1))).toEqual([]);
  });

  it('cancels an app booking until it ends, and never extends or ends it', () => {
    expect(counterActions(BOOKING, second(STARTS_AT, -1))).toEqual(['cancel']);
    expect(counterActions(BOOKING, second(ENDS_AT, -1))).toEqual(['cancel']);
    expect(counterActions(BOOKING, ENDS_AT)).toEqual([]);
  });

  it('marks an app booking as seen once', () => {
    expect(counterActions({ ...BOOKING, acknowledgedAt: null }, STARTS_AT)).toEqual([
      'acknowledge',
      'cancel',
    ]);
  });

  it('cancels a hold only while it is live', () => {
    const held = { ...BOOKING, status: 'held', holdExpiresAt: STARTS_AT } as const;
    expect(counterActions(held, second(STARTS_AT, -1))).toEqual(['cancel']);
    expect(counterActions(held, STARTS_AT)).toEqual([]);
  });

  it.each([
    { checkedInAt: STARTS_AT },
    { status: 'cancelled' },
    { status: 'completed' },
    { status: 'expired' },
    { status: 'no_show' },
  ] as const)('leaves an app booking with %o alone', (change) => {
    expect(counterActions({ ...BOOKING, ...change }, STARTS_AT)).toEqual([]);
  });

  it.each(['cancelled', 'completed'] as const)('leaves a %s block alone', (status) => {
    expect(counterActions({ ...BLOCK, status }, STARTS_AT)).toEqual([]);
  });
});
