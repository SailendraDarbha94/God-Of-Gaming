import { bookingCode, PartnerBooking, type Booking, type Uuid } from '@gog/domain';

/** The columns of `bookings` that only the cafe sees. */
export type CounterColumns = Pick<
  PartnerBooking,
  | 'blockKind'
  | 'note'
  | 'acknowledgedAt'
  | 'checkedInAt'
  | 'closedAt'
  | 'cancelReason'
  | 'noShowGraceMinutes'
>;

export interface StoredBooking {
  /** The player; null on a counter block. */
  userId: Uuid | null;
  /** The player's number as digits. A database reads it from `auth.users`. */
  phone: string | null;
  booking: Booking;
  counter: CounterColumns;
}

/** The counter's columns as a new row has them, before anyone at the desk has touched it. */
export const NEW_COUNTER_COLUMNS: CounterColumns = {
  blockKind: null,
  note: null,
  acknowledgedAt: null,
  checkedInAt: null,
  closedAt: null,
  cancelReason: null,
  noShowGraceMinutes: null,
};

/** A row of `partner_booking_details`. */
export function toPartnerBooking({ booking, counter }: StoredBooking): PartnerBooking {
  const { startsAt, endsAt } = booking;
  // `parse` drops what the cafe does not see and copies, so a caller cannot alter the world.
  return PartnerBooking.parse({
    ...booking,
    ...counter,
    code: bookingCode(booking.id),
    seats: booking.seats.map((seat) => ({ ...seat, startsAt, endsAt })),
  });
}
