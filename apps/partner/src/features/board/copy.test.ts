import { describe, expect, it } from 'vitest';

import {
  actionName,
  addedTime,
  blockedMessage,
  boardTitle,
  bookedFrom,
  cancelBlockQuestion,
  cancelledMessage,
  endQuestion,
  formatSpan,
  inUse,
  listedTotal,
  moreTimeNote,
  newBookingMessage,
  nextUp,
  noShowQuestion,
  overdue,
  stationList,
  statusLabel,
} from './copy';
import { at, booking, idOf, NOW, seat } from './test-booking';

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

describe('what the counter reads around a block', () => {
  const PHONE = booking(3, {
    source: 'counter',
    blockKind: 'phone',
    startsAt: at(20),
    seats: ['STD-05', 'STD-06'].map((stationLabel, index) => ({
      stationId: idOf(405 + index),
      stationLabel,
      startsAt: at(20),
      endsAt: at(22),
      releasedAt: null,
    })),
  });

  it('says which stations it got', () => {
    expect(blockedMessage(PHONE, NOW)).toBe(
      'Phone or WhatsApp: STD-05 and STD-06, Sat 8:00 pm to 10:00 pm.',
    );
  });

  it('asks before it ends or cancels one, about one station or several', () => {
    expect(endQuestion(WALK_IN, NOW)).toBe('End it now? PS5-01 is free at once.');
    expect(endQuestion(PHONE, NOW)).toBe('End it now? STD-05 and STD-06 are free at once.');
    expect(cancelBlockQuestion(PHONE)).toBe(
      'Cancel this block? The app can sell STD-05 and STD-06 again.',
    );
  });

  it('names a button by what it acts on: the code, or the block and its stations', () => {
    expect(actionName('Cancel booking', BOOKING)).toBe('Cancel booking: 9000A1');
    expect(actionName('Extend', WALK_IN)).toBe('Extend: Walk-in, PS5-01');
  });

  it('says why a longer walk-in is not on offer', () => {
    expect(bookedFrom(at(20), NOW)).toBe('The next booking on it starts Sat 8:00 pm.');
  });
});

describe('what the counter reads around a visit', () => {
  const AFTER = at(21, 5);

  it('asks before it completes a booking or marks a no-show, and says what that frees', () => {
    expect(endQuestion(BOOKING, NOW)).toBe('Complete it now? PS5-01 is free at once.');
    expect(noShowQuestion(BOOKING, NOW)).toBe(
      'Nobody came? You cannot take this back. PS5-01 is free at once.',
    );
  });

  it('says nothing about the stations of a booking whose time is over', () => {
    expect(endQuestion(BOOKING, AFTER)).toBe('Complete it now?');
    expect(noShowQuestion(BOOKING, AFTER)).toBe('Nobody came? You cannot take this back.');
  });

  it('says why a booking needs attention: a late squad, or a visit nobody noted', () => {
    expect(overdue(BOOKING, NOW)).toBe('Sat 7:00 pm, not checked in');
    expect(overdue(BOOKING, AFTER)).toBe('Sat 7:00 pm. Did they come?');
  });

  it('names the station a squad is on, not the one it left', () => {
    const moved = {
      ...BOOKING,
      seats: [
        seat({ releasedAt: at(19, 5) }),
        seat({ stationId: idOf(403), stationLabel: 'PS5-03' }),
      ],
    };
    expect(stationList(moved)).toBe('PS5-03');
    expect(endQuestion(moved, NOW)).toBe('Complete it now? PS5-03 is free at once.');
  });

  it("says whose time a block is, which has no booking's name on it", () => {
    expect(moreTimeNote(BOOKING)).toBe('More time for 9000A1');
    expect(addedTime(WALK_IN)).toBe('Added: PS5-01 is theirs until 9:00 pm.');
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
