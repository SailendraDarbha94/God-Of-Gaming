import { BookingError } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { bookingErrorMessage } from './copy';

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
