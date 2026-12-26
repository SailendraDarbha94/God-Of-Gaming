import { BookingError } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { bookingErrorMessage, rateChangedNotice } from './copy';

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
