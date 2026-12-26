import {
  addMinutes,
  boardRange,
  COUNTER_RULES,
  counterActions,
  type IsoInstant,
  type OpeningHours,
  type PartnerBooking,
  type PartnerCafe,
} from '@gog/domain';

/**
 * The app bookings that staff have to say something about: nobody has checked the squad in, and its grace
 * period is over, or the whole booking is. The longest overdue comes first.
 */
export function needingAttention(
  bookings: readonly PartnerBooking[],
  now: IsoInstant,
  cafe: Pick<PartnerCafe, 'noShowGraceMinutes'>,
): PartnerBooking[] {
  const once = new Map(bookings.map((booking) => [booking.id, booking]));
  return [...once.values()]
    .filter((booking) => counterActions(booking, now, cafe).includes('no_show'))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

/**
 * Where the bookings are that ended before the board's day began and can still be checked in or marked a
 * no-show.
 */
export function earlierRange(
  hours: OpeningHours[],
  now: IsoInstant,
): { from: IsoInstant; to: IsoInstant } {
  return {
    from: addMinutes(now, -COUNTER_RULES.resolveWithinHours * 60),
    to: boardRange(hours, now).from,
  };
}
