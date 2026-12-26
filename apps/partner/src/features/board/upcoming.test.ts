import { BOOKING_RULES, COUNTER_RULES } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { at, booking, HOURS, NOW } from './test-booking';
import { isUpcomingAppBooking, rangesAhead } from './upcoming';

describe('rangesAhead', () => {
  it('goes on from the board, without a gap, past the last day the app sells', () => {
    const ranges = rangesAhead(HOURS, NOW);
    expect(ranges.at(0)?.from).toBe(at(10));
    ranges.slice(1).forEach(({ from }, index) => {
      expect(from).toBe(ranges[index]?.to);
    });
    const lastStart = at(19 + BOOKING_RULES.maxLeadDays * 24, 10);
    expect(Date.parse(ranges.at(-1)?.to ?? '')).toBeGreaterThan(Date.parse(lastStart));
  });

  it('asks for no more at a time than the database answers', () => {
    for (const { from, to } of rangesAhead(HOURS, NOW)) {
      expect(Date.parse(to) - Date.parse(from)).toBeLessThanOrEqual(
        COUNTER_RULES.boardMaxDays * 24 * 60 * 60_000,
      );
    }
  });
});

describe('isUpcomingAppBooking', () => {
  it('counts what is confirmed or being booked, until it is over', () => {
    const held = booking(1, { status: 'held', holdExpiresAt: at(19, 15) });
    expect(isUpcomingAppBooking(booking(2), NOW)).toBe(true);
    expect(isUpcomingAppBooking(booking(2), at(21))).toBe(false);
    expect(isUpcomingAppBooking(held, NOW)).toBe(true);
    expect(isUpcomingAppBooking(held, at(19, 15))).toBe(false);
  });

  it('leaves out blocks, which are for the cafe to move, and what was called off', () => {
    const block = booking(1, { source: 'counter', blockKind: 'maintenance' });
    expect(isUpcomingAppBooking(block, NOW)).toBe(false);
    expect(isUpcomingAppBooking(booking(2, { status: 'cancelled' }), NOW)).toBe(false);
  });
});
