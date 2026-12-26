import { describe, expect, it } from 'vitest';

import {
  boardTitle,
  cancelledMessage,
  formatSpan,
  inUse,
  listedTotal,
  newBookingMessage,
  nextUp,
  statusLabel,
} from './copy';
import { at, booking, NOW } from './test-booking';

const BOOKING = booking(1, { seatCount: 2, code: '9000A1' });
const WALK_IN = booking(2, { source: 'counter', blockKind: 'walk_in', totalPaise: 0 });

describe("the board's sentences", () => {
  it('say what a new booking is', () => {
    expect(newBookingMessage(BOOKING, NOW)).toBe(
      'New app booking: PS5 Lounge, Sat 7:00 pm, 2 seats, code 9000A1',
    );
  });

  it('say how many are coming where the price depends on it', () => {
    expect(newBookingMessage({ ...BOOKING, playerCount: 5 }, NOW)).toBe(
      'New app booking: PS5 Lounge, Sat 7:00 pm, 5 players on 2 stations, code 9000A1',
    );
  });

  it('add the date from the seventh day on, when the weekday comes round again', () => {
    const nextSaturday = { ...BOOKING, startsAt: at(7 * 24 + 19) };
    expect(newBookingMessage(nextSaturday, NOW)).toBe(
      'New app booking: PS5 Lounge, Sat, 2 Jan, 7:00 pm, 2 seats, code 9000A1',
    );
  });

  it('say who cancelled', () => {
    expect(cancelledMessage(BOOKING, NOW)).toBe(
      'The player cancelled: PS5 Lounge, Sat 7:00 pm, 2 seats, code 9000A1',
    );
  });

  it('name a booking by its code, a block by its kind and a hold by neither', () => {
    const times = { startsAt: at(20), endsAt: at(21, 30) };
    expect(inUse({ booking: BOOKING, ...times })).toBe('In use until 9:30 pm, 9000A1');
    expect(inUse({ booking: WALK_IN, ...times })).toBe('In use until 9:30 pm, Walk-in');
    expect(nextUp({ booking: { ...BOOKING, status: 'held' }, ...times })).toBe(
      'Next: 8:00 pm, being booked now',
    );
    expect(formatSpan(times)).toBe('8:00 pm to 9:30 pm');
  });

  it('call the total what it is: the listed rate, which the cafe collects', () => {
    expect(listedTotal(BOOKING)).toBe('₹240 at the listed rate');
  });
});

describe('statusLabel', () => {
  it('is a word for every state a booking can be in', () => {
    expect(statusLabel(BOOKING, NOW)).toBe('New');
    const seen = { ...BOOKING, acknowledgedAt: at(19) };
    expect(statusLabel(seen, NOW)).toBe('Confirmed');
    expect(statusLabel({ ...seen, checkedInAt: at(19) }, NOW)).toBe('Checked in');
    expect(statusLabel({ ...seen, status: 'cancelled' }, NOW)).toBe('Cancelled');
    const held = booking(3, { status: 'held', holdExpiresAt: at(19, 11) });
    expect(statusLabel(held, NOW)).toBe('Being booked now');
    expect(statusLabel(held, at(19, 11))).toBe('Never confirmed');
  });

  it('leaves a counter block to its kind, unless it no longer stands', () => {
    expect(statusLabel(WALK_IN, NOW)).toBeNull();
    expect(statusLabel({ ...WALK_IN, status: 'cancelled' }, NOW)).toBe('Cancelled');
  });
});

describe('boardTitle', () => {
  it('counts the new bookings where a counter looks first', () => {
    expect(boardTitle(2, 'Pixel Den')).toBe('(2) New bookings · Pixel Den');
    expect(boardTitle(1, 'Pixel Den')).toBe('(1) New booking · Pixel Den');
    expect(boardTitle(0, 'Pixel Den')).toBe('Board · Pixel Den');
  });
});
