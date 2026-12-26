import {
  addMinutes,
  BOOKING_RULES,
  boardRange,
  COUNTER_RULES,
  type IsoInstant,
  type OpeningHours,
  type PartnerBooking,
} from '@gog/domain';

import { isTakingUp } from './floor';

const { boardMaxDays } = COUNTER_RULES;
const MINUTES_PER_DAY = 24 * 60;

/** How many reads of the board it takes to see as far ahead as the app sells, and today. */
const READS = Math.ceil((BOOKING_RULES.maxLeadDays + 1) / boardMaxDays);

/** The board's range and those after it, up to the last day the app takes bookings for. */
export function rangesAhead(
  hours: OpeningHours[],
  now: IsoInstant,
): { from: IsoInstant; to: IsoInstant }[] {
  const { from } = boardRange(hours, now);
  return Array.from({ length: READS }, (_, read) => ({
    from: addMinutes(from, read * boardMaxDays * MINUTES_PER_DAY),
    to: addMinutes(from, (read + 1) * boardMaxDays * MINUTES_PER_DAY),
  }));
}

/** An app booking that still counts on its stations: what a closure or a repair has to wait for. */
export function isUpcomingAppBooking(booking: PartnerBooking, now: IsoInstant): boolean {
  return (
    booking.source === 'app' &&
    isTakingUp(booking, now) &&
    Date.parse(booking.endsAt) > Date.parse(now)
  );
}
