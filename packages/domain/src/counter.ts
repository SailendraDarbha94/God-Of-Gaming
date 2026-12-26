import { hasLapsed } from './booking';
import { COUNTER_RULES } from './constants';
import type { OpeningHours } from './entities';
import { openingWindowFor } from './hours';
import type { PartnerBooking, PartnerCafe } from './partner';
import type { IsoInstant, LocalDate } from './scalars';
import { addDays, addMinutes, instantToIst, istToInstant } from './time';

/**
 * The counter board's rules (spec 02 §Counter), the same ones the counter functions of spec 03 apply, so
 * the board offers only what the database will accept.
 */

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;

/**
 * The day the cafe opened for `instant`: the previous one while its overnight window is still open, so
 * 1:00 am on Saturday belongs to Friday at a cafe open until 2:00 am.
 */
export function openingDayOf(hours: OpeningHours[], instant: IsoInstant): LocalDate {
  const { day } = instantToIst(instant);
  const previous = addDays(day, -1);
  const lastNight = openingWindowFor(hours, previous);
  return lastNight !== null && Date.parse(lastNight.closesAt) > Date.parse(instant)
    ? previous
    : day;
}

/**
 * What the board reads: from the opening of the day that `now` belongs to, or from midnight when the
 * cafe is closed that day, for as long as `partner_bookings` accepts, which is today and the next seven.
 */
export function boardRange(
  hours: OpeningHours[],
  now: IsoInstant,
): { from: IsoInstant; to: IsoInstant } {
  const day = openingDayOf(hours, now);
  const from = openingWindowFor(hours, day)?.opensAt ?? istToInstant(day, 0);
  return { from, to: addMinutes(from, COUNTER_RULES.boardMaxDays * MINUTES_PER_DAY) };
}

/** A confirmed app booking still to come or under way that nobody at the cafe has marked as seen. */
export function isUnacknowledged(
  booking: Pick<PartnerBooking, 'source' | 'status' | 'acknowledgedAt' | 'endsAt'>,
  now: IsoInstant,
): boolean {
  return (
    booking.source === 'app' &&
    booking.status === 'confirmed' &&
    booking.acknowledgedAt === null &&
    Date.parse(booking.endsAt) > Date.parse(now)
  );
}

export type CounterAction =
  'acknowledge' | 'check_in' | 'no_show' | 'extend' | 'add_time' | 'move' | 'complete' | 'cancel';

/**
 * What the counter can do with a booking or block at `now`, in the order the board shows it. The grace
 * period is the one the booking was made with; the cafe's own is for one that has none.
 *
 * It offers less than the database allows in two places. A block is ended only while it runs, because one
 * still to come is cancelled and one that is over holds nothing. `add_time`, a new block that starts when
 * an app booking ends, is for a squad that is here.
 */
export function counterActions(
  booking: PartnerBooking,
  now: IsoInstant,
  cafe: Pick<PartnerCafe, 'noShowGraceMinutes'>,
): CounterAction[] {
  const { source, status, startsAt, endsAt, checkedInAt } = booking;
  const at = Date.parse(now);
  const start = Date.parse(startsAt);
  const isOver = at >= Date.parse(endsAt);
  const isConfirmed = status === 'confirmed';
  const isLive = isConfirmed || (status === 'held' && !hasLapsed(booking, now));
  const isBlock = isConfirmed && source === 'counter';
  const isHere = isConfirmed && source === 'app' && checkedInAt !== null;
  const isAwaited =
    isConfirmed &&
    source === 'app' &&
    checkedInAt === null &&
    at < Date.parse(addMinutes(endsAt, COUNTER_RULES.resolveWithinHours * MINUTES_PER_HOUR));
  const checkInOpens = Date.parse(addMinutes(startsAt, -COUNTER_RULES.checkInEarlyMinutes));
  const graceEnds = Date.parse(
    addMinutes(startsAt, booking.noShowGraceMinutes ?? cafe.noShowGraceMinutes),
  );
  const lastExtension = Date.parse(addMinutes(endsAt, COUNTER_RULES.extendAfterEndMinutes));
  const lastAddition = Date.parse(addMinutes(endsAt, COUNTER_RULES.blockBackdateMinutes));
  const allowed: [CounterAction, boolean][] = [
    ['acknowledge', isUnacknowledged(booking, now)],
    ['check_in', isAwaited && at >= checkInOpens],
    ['no_show', isAwaited && at >= graceEnds],
    ['extend', isBlock && at <= lastExtension],
    ['add_time', isHere && at <= lastAddition],
    ['move', isConfirmed && !isOver],
    ['complete', isHere || (isBlock && at >= start && !isOver)],
    ['cancel', isLive && checkedInAt === null && !isOver],
  ];
  return allowed.filter(([, isAllowed]) => isAllowed).map(([action]) => action);
}
