import {
  BOOKING_RULES,
  BookingError,
  addMinutes,
  effectiveStatus,
  formatDuration,
  formatIstTime,
  formatPaise,
  type Booking,
  type BookingErrorCode,
  type BookingStatus,
  type IsoInstant,
  type Minutes,
  type Paise,
  type Squad,
  type StationRates,
} from '@gog/domain';

import { formatSquadRate } from '../../lib/format';

/** User-facing copy for each business failure of the booking flow (spec 06 §Errors). */
export const BOOKING_ERROR_COPY: Readonly<Record<BookingErrorCode, string>> = {
  auth_required: 'Sign in to hold seats.',
  invalid_request: startRuleMessage(BOOKING_RULES.minLeadMinutes),
  outside_hours: 'The cafe is closed for part of that time. Pick another slot.',
  not_enough_seats: 'Not enough stations are free at that time. Try fewer, or another slot.',
  // seat_conflict is retried once by the data layer; this shows only when the retry failed too.
  seat_conflict: 'Those seats were just taken, pick another time.',
  cafe_not_bookable: 'This cafe is not taking app bookings.',
  not_found: 'We could not find that booking.',
  invalid_state: 'This booking can no longer be changed.',
  limit_reached: `You already have ${BOOKING_RULES.maxLiveHolds} holds or ${BOOKING_RULES.maxUpcomingBookings} upcoming bookings. Confirm or cancel one to hold more.`,
  no_rate_for_players:
    'The cafe has changed how it prices these stations. Go back and choose your squad again.',
  unknown: 'Something went wrong. Please try again.',
};

/** When a start can be, at a cafe that asks for `minLeadMinutes` of notice (`effectiveLeadMinutes`). */
export function startRuleMessage(minLeadMinutes: Minutes): string {
  return `Pick a start at least ${formatDuration(minLeadMinutes)} from now and within ${BOOKING_RULES.maxLeadDays} days.`;
}

/** `minLeadMinutes` where a hold was refused: the cafe's notice, which the refusal may be about. */
export function bookingErrorMessage(error: unknown, minLeadMinutes?: Minutes): string {
  if (!(error instanceof BookingError)) {
    return BOOKING_ERROR_COPY.unknown;
  }
  return error.code === 'invalid_request' && minLeadMinutes !== undefined
    ? startRuleMessage(minLeadMinutes)
    : BOOKING_ERROR_COPY[error.code];
}

export const BOOKING_STATUS_LABELS: Readonly<Record<BookingStatus, string>> = {
  held: 'On hold',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  expired: 'Hold expired',
  completed: 'Completed',
  no_show: 'No-show',
};

/** Before the code a player shows at the desk, which the cafe's board searches by (ADR 0017). */
export const BOOKING_CODE_LABEL = 'Code';

/** What the cancel action is called, on the list card and on the detail screen alike. */
export const BOOKING_CANCEL_LABELS: Readonly<Record<'held' | 'confirmed', string>> = {
  held: 'Release seats',
  confirmed: 'Cancel booking',
};

/** The prompt before a confirmed session is cancelled; releasing a hold asks nothing. */
export const CANCEL_CONFIRMATION = {
  title: 'Cancel this booking?',
  message: 'Your seats go back on sale.',
  keep: 'Keep it',
} as const;

/** Why the cafe cancelled, in the words of its staff; `null` for every other booking. */
export function cancelledByCafe({
  status,
  cafeCancelReason,
}: Pick<Booking, 'status' | 'cafeCancelReason'>): string | null {
  return status === 'cancelled' && cafeCancelReason !== null
    ? `Cancelled by the cafe: ${cafeCancelReason}`
    : null;
}

/**
 * How long a late squad has, for a booking that still stands, until that time is over. From then on the
 * cafe may mark the squad as a no-show, which frees the seats (ADR 0016).
 */
export function graceNotice(
  booking: Pick<Booking, 'status' | 'startsAt' | 'holdExpiresAt'>,
  graceMinutes: Minutes,
  now: IsoInstant,
): string | null {
  const status = effectiveStatus(booking, now);
  const until = addMinutes(booking.startsAt, graceMinutes);
  if ((status !== 'held' && status !== 'confirmed') || Date.parse(until) <= Date.parse(now)) {
    return null;
  }
  return `Running late? The cafe keeps your seats until ${formatIstTime(until)}, ${formatDuration(graceMinutes)} after the start. Then it can give them to someone else.`;
}

/** Shown on the hold screen when the rate changed between the review step and the hold. */
export function rateChangedNotice(
  quotedPaise: Paise,
  booking: Pick<Booking, 'totalPaise'> & Squad & StationRates,
): string {
  return `The rate changed while you were choosing: this hold is ${formatPaise(booking.totalPaise)} (${formatSquadRate(booking, booking)}), not the ${formatPaise(quotedPaise)} you saw.`;
}
