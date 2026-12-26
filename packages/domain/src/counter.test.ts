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

  const CAFE = { noShowGraceMinutes: 15 };
  const HERE: PartnerBooking = { ...BOOKING, checkedInAt: STARTS_AT };

  it('extends, moves or cancels a block to come, and ends it once it runs', () => {
    const running = ['extend', 'move', 'complete', 'cancel'];
    expect(counterActions(BLOCK, second(STARTS_AT, -1), CAFE)).toEqual([
      'extend',
      'move',
      'cancel',
    ]);
    expect(counterActions(BLOCK, STARTS_AT, CAFE)).toEqual(running);
    expect(counterActions(BLOCK, second(ENDS_AT, -1), CAFE)).toEqual(running);
  });

  it('still extends a block for half an hour after its end', () => {
    const last = addMinutes(ENDS_AT, COUNTER_RULES.extendAfterEndMinutes);
    expect(counterActions(BLOCK, ENDS_AT, CAFE)).toEqual(['extend']);
    expect(counterActions(BLOCK, last, CAFE)).toEqual(['extend']);
    expect(counterActions(BLOCK, second(last, 1), CAFE)).toEqual([]);
  });

  it('checks an app booking in from half an hour before its start', () => {
    const opens = addMinutes(STARTS_AT, -COUNTER_RULES.checkInEarlyMinutes);
    expect(counterActions(BOOKING, second(opens, -1), CAFE)).toEqual(['move', 'cancel']);
    expect(counterActions(BOOKING, opens, CAFE)).toEqual(['check_in', 'move', 'cancel']);
  });

  it('calls it a no-show only once its grace period is over', () => {
    const late = addMinutes(STARTS_AT, 15);
    expect(counterActions(BOOKING, second(late, -1), CAFE)).toEqual(['check_in', 'move', 'cancel']);
    expect(counterActions(BOOKING, late, CAFE)).toEqual(['check_in', 'no_show', 'move', 'cancel']);
  });

  it('goes by the grace period of the booking, and by that of the cafe where it has none', () => {
    const patient = { ...BOOKING, noShowGraceMinutes: 30 };
    const older = { ...BOOKING, noShowGraceMinutes: null };
    const strict = { noShowGraceMinutes: 5 };
    expect(counterActions(patient, addMinutes(STARTS_AT, 29), strict)).not.toContain('no_show');
    expect(counterActions(patient, addMinutes(STARTS_AT, 30), strict)).toContain('no_show');
    expect(counterActions(older, addMinutes(STARTS_AT, 4), strict)).not.toContain('no_show');
    expect(counterActions(older, addMinutes(STARTS_AT, 5), strict)).toContain('no_show');
  });

  it('asks whether the squad came for a day after the end', () => {
    const closes = addMinutes(ENDS_AT, COUNTER_RULES.resolveWithinHours * 60);
    expect(counterActions(BOOKING, ENDS_AT, CAFE)).toEqual(['check_in', 'no_show']);
    expect(counterActions(BOOKING, second(closes, -1), CAFE)).toEqual(['check_in', 'no_show']);
    expect(counterActions(BOOKING, closes, CAFE)).toEqual([]);
  });

  it('adds time for, moves and completes a squad that is here, and no longer cancels it', () => {
    const last = addMinutes(ENDS_AT, COUNTER_RULES.blockBackdateMinutes);
    expect(counterActions(HERE, second(STARTS_AT, -1), CAFE)).toEqual([
      'add_time',
      'move',
      'complete',
    ]);
    expect(counterActions(HERE, second(ENDS_AT, -1), CAFE)).toEqual([
      'add_time',
      'move',
      'complete',
    ]);
    expect(counterActions(HERE, last, CAFE)).toEqual(['add_time', 'complete']);
    expect(counterActions(HERE, second(last, 1), CAFE)).toEqual(['complete']);
  });

  it('marks an app booking as seen once', () => {
    const soon = second(STARTS_AT, -7200);
    expect(counterActions({ ...BOOKING, acknowledgedAt: null }, soon, CAFE)).toEqual([
      'acknowledge',
      'move',
      'cancel',
    ]);
    expect(counterActions(BOOKING, soon, CAFE)).toEqual(['move', 'cancel']);
  });

  it('cancels a hold only while it is live, and does nothing else with one', () => {
    const held = { ...BOOKING, status: 'held', holdExpiresAt: STARTS_AT } as const;
    expect(counterActions(held, second(STARTS_AT, -1), CAFE)).toEqual(['cancel']);
    expect(counterActions(held, STARTS_AT, CAFE)).toEqual([]);
  });

  it.each(['cancelled', 'completed', 'expired', 'no_show'] as const)(
    'leaves a booking or block that is %s alone',
    (status) => {
      const late = addMinutes(STARTS_AT, 20);
      expect(counterActions({ ...BOOKING, status }, late, CAFE)).toEqual([]);
      expect(counterActions({ ...HERE, status }, late, CAFE)).toEqual([]);
      expect(counterActions({ ...BLOCK, status }, late, CAFE)).toEqual([]);
    },
  );
});
