import { BookingError } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { bookingErrorMessage, cancelledByCafe, graceNotice, rateChangedNotice } from './copy';

describe('bookingErrorMessage', () => {
  it("names the cafe's notice when a hold is refused for its start", () => {
    const refused = new BookingError('invalid_request');
    expect(bookingErrorMessage(refused, 180)).toBe(
      'Pick a start at least 3 h from now and within 30 days.',
    );
    expect(bookingErrorMessage(refused)).toBe(
      'Pick a start at least 5 min from now and within 30 days.',
    );
  });

  it('keeps every other refusal as it is', () => {
    expect(bookingErrorMessage(new BookingError('cafe_not_bookable'), 180)).toBe(
      'This cafe is not taking app bookings.',
    );
    expect(bookingErrorMessage(new Error('boom'), 180)).toBe(
      'Something went wrong. Please try again.',
    );
  });
});

describe('cancelledByCafe', () => {
  it("gives the cafe's reason", () => {
    expect(cancelledByCafe({ status: 'cancelled', cafeCancelReason: 'The power is out' })).toBe(
      'Cancelled by the cafe: The power is out',
    );
  });

  it('says nothing when the player cancelled, or nobody did', () => {
    expect(cancelledByCafe({ status: 'cancelled', cafeCancelReason: null })).toBeNull();
    expect(cancelledByCafe({ status: 'confirmed', cafeCancelReason: null })).toBeNull();
  });
});

describe('graceNotice', () => {
  // 7:30 pm in Bengaluru.
  const booked = {
    status: 'confirmed',
    startsAt: '2026-12-26T14:00:00Z',
    holdExpiresAt: null,
  } as const;
  const NOTICE =
    'Running late? The cafe keeps your seats until 7:45 pm, 15 min after the start. Then it can give them to someone else.';

  it("states the cafe's grace period, before the booking is confirmed too", () => {
    expect(graceNotice(booked, 15, '2026-12-26T10:00:00Z')).toBe(NOTICE);
    const held = { ...booked, status: 'held', holdExpiresAt: '2026-12-26T10:10:00Z' } as const;
    expect(graceNotice(held, 15, '2026-12-26T10:00:00Z')).toBe(NOTICE);
    expect(graceNotice(held, 15, '2026-12-26T10:10:00Z')).toBeNull();
  });

  it('stays for a squad that is late, until the time is over', () => {
    expect(graceNotice(booked, 15, '2026-12-26T14:14:00Z')).toBe(NOTICE);
    expect(graceNotice(booked, 15, '2026-12-26T14:15:00Z')).toBeNull();
  });

  it('is not for a booking that no longer stands', () => {
    const cancelled = { ...booked, status: 'cancelled' } as const;
    expect(graceNotice(cancelled, 15, '2026-12-26T10:00:00Z')).toBeNull();
  });
});

describe('rateChangedNotice', () => {
  it('says what the hold costs now, and for whom', () => {
    const held = {
      totalPaise: 64_500,
      seatCount: 2,
      playerCount: 5,
      hourlyRatePaise: 15_000,
      groupRatesPaise: [27_000, 37_500, 48_000],
    };
    expect(rateChangedNotice(60_000, held)).toBe(
      'The rate changed while you were choosing: this hold is ₹645 (3 players on 1 station at ₹375/hr, 2 players on 1 station at ₹270/hr), not the ₹600 you saw.',
    );
  });
});
